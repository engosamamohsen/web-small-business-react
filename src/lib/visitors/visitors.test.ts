import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { cleanUtm, isPrivatePath, orderSource, readSource, rememberSource, SOURCE_DAYS, tabSource } from "./source";
import { pageVisitorStats, reportedPage, reportedPath, startVisitorStats, storeMeasured, trackStore, visitorStatsFrom } from "./stats";

const STORE = "https://rokas.cashierthru.com";

function memory(): Storage {
    const m = new Map<string, string>();
    return { getItem: (k: string) => m.get(k) ?? null, setItem: (k: string, v: string) => void m.set(k, v), removeItem: (k: string) => void m.delete(k) } as unknown as Storage;
}

describe("where a visitor came from", () => {
    it("reads utm tags as the server cleans them", () => {
        expect(readSource(`${STORE}/?utm_source=QR_Menu&utm_medium=print`, "")).toEqual({ utm_source: "qr_menu", utm_medium: "print" });
        expect(cleanUtm("a".repeat(500))).toHaveLength(100);
        expect(cleanUtm("إعلان")).toBeUndefined();
    });

    // The same lists are in Laravel's WebsiteVisitorsTest
    it("drops phone numbers and emails from every field", () => {
        for (const bad of ["01012345678", "+20 101 234 5678", "010-1234-5678", "sms_01012345678", "010.1234/5678", "(02) 2345 678", "%2B201012345678", "%2530%25310%2531234567",
            "omar@example.com", "omar%40example.com", "omar%2540example.com", "omar%40example.com%", "omar＠example.com", "omargmail.com", "omar_yahoo.com", "x".repeat(200) + "01012345678"]) {
            expect(cleanUtm(bad), bad).toBeUndefined();
            const q = encodeURIComponent(bad);
            expect(readSource(`${STORE}/?utm_source=sms&utm_medium=${q}&utm_campaign=${q}`, ""), bad).toEqual({ utm_source: "sms" });
            expect(readSource(`${STORE}/?utm_source=${q}&utm_campaign=eid`, ""), bad).toBeNull();
        }
        for (const good of ["qr_menu", "eid_2026", "summer-12-2026", "gmail.com", "mail.yahoo.com", "sale50", "black.friday"]) expect(cleanUtm(good), good).toBe(good);
        expect(readSource(`${STORE}/`, "https://01012345678.example.com/")).toBeNull();
    });

    it("keeps only the referrer's origin", () => {
        expect(readSource(`${STORE}/`, "https://l.instagram.com/?u=secret")).toEqual({ referrer: "https://l.instagram.com/" });
        expect(readSource(`${STORE}/`, "android-app://com.google.android.googlequicksearchbox/")).toEqual({ referrer: "https://www.google.com/" });
    });

    it("ignores the store itself, our sites, sign-in and payment pages", () => {
        for (const from of [`${STORE}/product/8`, "https://admin-rokas.cashierthru.com/", "https://accounts.google.com/", "https://www.easykash.net/", "not a url", ""]) {
            expect(readSource(`${STORE}/`, from), from).toBeNull();
        }
        // Back from "Continue with Facebook"
        expect(readSource(`${STORE}/auth/social?x=1`, "https://www.facebook.com/")).toBeNull();
        expect(readSource(`${STORE}/order/5?status=PAID`, "https://pay.example.com/")).toBeNull();
    });

    it("knows ad clicks without utm tags; utm tags win", () => {
        expect(readSource(`${STORE}/?gclid=abc`, "https://www.google.com/")).toMatchObject({ utm_source: "google", utm_medium: "cpc" });
        expect(readSource(`${STORE}/?ttclid=abc`, "")).toMatchObject({ utm_source: "tiktok" });
        expect(readSource(`${STORE}/?gclid=abc&utm_source=eid`, "")).toEqual({ utm_source: "eid" });
    });
});

describe("in the browser", () => {
    const visit = (href: string, referrer = "") => {
        vi.stubGlobal("location", new URL(href));
        vi.stubGlobal("document", { referrer, readyState: "loading", addEventListener() {}, get cookie() { return jar.value; }, set cookie(v: string) { jar.last = v; jar.value = /Max-Age=0;/.test(v) ? "" : v.split(";")[0]; } });
    };
    let win: any;
    let jar = { value: "", last: "" };
    beforeEach(() => {
        jar = { value: "", last: "" };
        vi.stubGlobal("sessionStorage", memory());
        win = { addEventListener() {}, __CT_STORE__: { orderSource: true } };
        vi.stubGlobal("window", win);
    });
    afterEach(() => vi.unstubAllGlobals());

    const day = 86_400_000;

    it("remembers the last known source for 7 days, then it is deleted", () => {
        visit(`${STORE}/?utm_source=qr_menu`);
        rememberSource(0);
        expect(jar.last).toContain(`Max-Age=${7 * 86_400};`); // the browser deletes it by itself
        expect(jar.last).toContain("; Secure");
        visit(`${STORE}/shop/cart`, `${STORE}/`);
        rememberSource(day);
        expect(orderSource(SOURCE_DAYS * day - 1)).toEqual({ utm_source: "qr_menu" });
        visit(`${STORE}/`, "https://www.google.com/");
        rememberSource(2 * day);
        expect(orderSource(3 * day)).toEqual({ referrer: "https://www.google.com/" });
        expect(tabSource(3 * day)).toEqual({ referrer: "https://www.google.com/" });

        for (const check of [orderSource, tabSource]) {
            visit(`${STORE}/`, "https://www.google.com/");
            rememberSource(0);
            expect(check(SOURCE_DAYS * day)).toEqual({});
            expect(jar.value).toBe("");
        }
        visit(`${STORE}/`, "https://www.google.com/");
        rememberSource(0);
        visit(`${STORE}/`);
        rememberSource(SOURCE_DAYS * day);
        expect(jar.value).toBe("");
    });

    it("another tab's source is not this visit's", () => {
        visit(`${STORE}/?utm_source=qr_menu`);
        rememberSource(0);
        vi.stubGlobal("sessionStorage", memory());
        expect(tabSource(1)).toEqual({});
        expect(orderSource(1)).toEqual({ utm_source: "qr_menu" });
    });

    it("a store that is off saves and sends nothing, and drops what was saved", () => {
        visit(`${STORE}/?utm_source=qr_menu`);
        for (const off of [false, undefined]) {
            win.__CT_STORE__ = { orderSource: off };
            rememberSource(0);
            expect([jar.value, jar.last, orderSource(1), tabSource(1)]).toEqual(["", "", {}, {}]);
        }
        win.__CT_STORE__ = { orderSource: true };
        rememberSource(0);
        win.__CT_STORE__ = {}; // settings could not be read: kept, not sent
        rememberSource(1);
        expect([jar.value !== "", orderSource(1)]).toEqual([true, {}]);
        win.__CT_STORE__ = { orderSource: false };
        rememberSource(1);
        expect(jar.value).toBe("");
    });

    it("never fails when storage is blocked or damaged", () => {
        visit(`${STORE}/?utm_source=x`);
        const save = (v: unknown) => (document.cookie = `ct_order_source=${typeof v === "string" ? v : encodeURIComponent(JSON.stringify(v))}`);
        for (const bad of ["%7Bbad", "%", { at: 0 }, 5]) {
            save(bad);
            expect(orderSource(1)).toEqual({});
            expect(jar.value).toBe("");
        }
        save({ at: 0, source: { utm_source: 5, utm_medium: "m".repeat(400), utm_campaign: "01012345678", referrer: "x" } });
        expect(orderSource(1)).toEqual({ utm_medium: "m".repeat(100) });
        vi.stubGlobal("document", { referrer: "", get cookie() { throw new Error("blocked"); }, set cookie(_v) { throw new Error("blocked"); } });
        expect(() => rememberSource()).not.toThrow();
        expect(orderSource()).toEqual({});
    });

    it("sends nothing when off, and only to our property when on", () => {
        visit(`${STORE}/product/8/name?phone=0100`);
        startVisitorStats();
        trackStore("add_to_cart", 8);
        expect(win.ctVisitors).toBeUndefined();

        win.__CT_STORE__ = { visitors: { id: "G-TEST1234", store: "abc" } };
        startVisitorStats();
        trackStore("add_to_cart", 8);
        trackStore("add_to_cart", "01012345678");
        const sent = win.ctVisitors.map((a: IArguments) => Array.from(a));
        expect(sent[1].slice(0, 2)).toEqual(["config", "G-TEST1234"]);
        expect(sent[1][2]).toMatchObject({ store: "abc", cookie_domain: "none", allow_google_signals: false, page_location: `${STORE}/product/8` });
        expect(sent.slice(2)).toEqual([
            ["event", "view_item", { send_to: "G-TEST1234", item_ref: "8" }],
            ["event", "add_to_cart", { send_to: "G-TEST1234", item_ref: "8" }],
            ["event", "add_to_cart", { send_to: "G-TEST1234" }],
        ]);
        expect(win.dataLayer).toBeUndefined();
    });
});

describe("when the visitor numbers are on", () => {
    const visitorStats = { id: "G-TEST1234", store: "abc" };

    it("checks the server's value", () => {
        expect(visitorStatsFrom(visitorStats)).toEqual(visitorStats);
        for (const bad of [null, undefined, {}, { id: "x", store: "a" }, { id: "G-TEST1234", store: "a b" }, { id: "G-TEST1234" }]) expect(visitorStatsFrom(bad)).toBeNull();
    });

    it("stays off on checkout, private and unknown pages, previews, test views, QA and suspended stores", () => {
        for (const path of ["/booking/abc", "/order/5", "/user/orders", "/auth/login", "/track/1", "/store-unavailable", "/shop/checkout", "/shop/checkout/"]) {
            expect(isPrivatePath(path)).toBe(true);
            expect(pageVisitorStats({ visitorStats, plan: "premium" }, path), path).toBeNull();
        }
        for (const path of ["/01012345678", "/product/01012345678", "/product/1012345678", "/omar@example.com", "/404", "/shop/cart/x", "/bookings"]) expect(pageVisitorStats({ visitorStats, plan: "premium" }, path), path).toBeNull();
        for (const path of ["/", "/book", "/product/8/order", "/services", "/reviews"]) {
            expect(isPrivatePath(path)).toBe(false);
            expect(pageVisitorStats({ visitorStats }, path), path).toEqual(visitorStats);
        }
        // The cart page is the checkout, except in full e-commerce stores
        expect(pageVisitorStats({ visitorStats, plan: "basic" }, "/shop/cart")).toBeNull();
        expect(pageVisitorStats({ visitorStats, plan: "premium" }, "/shop/cart")).toEqual(visitorStats);
        for (const l of [{ themePreview: true }, { trackingDebug: true }, { indexing: "qa" }, { indexing: "suspended" }]) {
            expect(pageVisitorStats({ visitorStats, ...l }, "/")).toBeNull();
            expect(storeMeasured({ visitorStats, ...l })).toBe(false);
        }
        expect([storeMeasured({ visitorStats }), storeMeasured({ visitorStats: null }), storeMeasured({})]).toEqual([true, false, undefined]);
    });

    it("reports only the kind of page", () => {
        for (const [path, sent] of [["/product/8/01012345678", "/product/8"], ["/services/5-omar@example.com", "/services"], ["/shop/cart/", "/shop/cart"], ["/book/", "/book"], ["/", "/"]]) expect(reportedPath(path)).toBe(sent);
    });

    it("reports the address without its query, plus the clean source", () => {
        expect(reportedPage(STORE, "/shop/cart", { referrer: "https://www.google.com/" })).toEqual({ page_location: `${STORE}/shop/cart`, page_referrer: "https://www.google.com/" });
        expect(reportedPage(STORE, "/", { utm_source: "qr_menu" }).page_location).toBe(`${STORE}/?utm_source=qr_menu&utm_medium=link`);
    });
});
