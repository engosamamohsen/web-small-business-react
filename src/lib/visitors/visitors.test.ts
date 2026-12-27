import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { cleanUtm, isPrivatePath, orderSource, readSource, rememberSource, setVisitorsAllowed, SOURCE_DAYS, tabSource, visitorsAllowed } from "./source";
import { linkEvent, pageKind, pageVisitorStats, startVisitorStats, storeMeasured, trackStore, visitorStatsFrom } from "./stats";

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

});

describe("what visitors do", () => {
    afterEach(() => vi.unstubAllGlobals());

    it("names a tapped link without sending it", () => {
        for (const [href, event] of [
            ["tel:01012345678", "phone_click"], ["https://wa.me/201012345678?text=x", "whatsapp_click"], ["https://api.whatsapp.com/send?phone=2", "whatsapp_click"],
            ["https://www.google.com/maps/search/?api=1&query=29.96,31.25", "map_click"], ["https://maps.app.goo.gl/abc", "map_click"], ["https://www.google.com.eg/maps/place/x", "map_click"],
            ["https://www.facebook.com/rokas", "social_click"], ["https://instagram.com/rokas", "social_click"], ["https://www.tiktok.com/@rokas", "social_click"],
            ["/product/8", null], ["https://www.google.com/search?q=x", null], ["https://fakefacebook.com/", null], ["mailto:omar@example.com", null], ["", null],
        ] as const) expect(linkEvent(href), href).toBe(event);
    });

    const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-4[0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/;

    /** A browser with a real cookie jar; what it sends is collected in `sent`. */
    const open = (href: string, { jar = new Map<string, string>(), on = true, cookies = true, referrer = "", nav = {} as Record<string, unknown> } = {}) => {
        vi.useFakeTimers();
        const url = { current: new URL(href) };
        const set: string[] = [];
        const sent: any[] = [];
        const listeners: Record<string, ((e: any) => void)[]> = {};
        const listen = (name: string, f: (e: any) => void) => void (listeners[name] ??= []).push(f);
        vi.stubGlobal("location", { get search() { return url.current.search; }, get pathname() { return url.current.pathname; }, get href() { return url.current.href; }, hostname: url.current.hostname, protocol: "https:", origin: STORE });
        vi.stubGlobal("history", { pushState(_: unknown, __: string, to: string) { url.current = new URL(to, STORE); } });
        vi.stubGlobal("sessionStorage", memory());
        vi.stubGlobal("document", {
            referrer, visibilityState: "visible", addEventListener: listen,
            get cookie() { return [...jar].map(([k, v]) => `${k}=${v}`).join("; "); },
            set cookie(v: string) {
                set.push(v);
                const [, name, value] = v.match(/^([^=]+)=([^;]*)/)!;
                if (!cookies) return;
                if (/Max-Age=0;/.test(v)) jar.delete(name);
                else jar.set(name, value);
            },
        });
        vi.stubGlobal("navigator", { sendBeacon: (to: string, blob: Blob) => (sent.push([to, blob]), true), ...nav });
        vi.stubGlobal("window", { addEventListener: listen, __CT_STORE__: { orderSource: on, ...(on ? { visitors: { on: true } } : {}) } });
        rememberSource();
        startVisitorStats();
        const batches = async () => {
            vi.advanceTimersByTime(3000);
            return Promise.all(sent.map(async ([to, blob]) => (expect(to).toBe("/ct-visit"), JSON.parse(await blob.text()))));
        };
        return {
            jar, set, sent, listeners, batches,
            go: (to: string) => { url.current = new URL(to, STORE); },
            events: async () => (await batches()).flatMap((b) => b.events).filter((e: any) => e.event !== "page_view").map((e: any) => [e.event, e.item]),
            all: async () => JSON.stringify(await batches()),
        };
    };
    afterEach(() => {
        if (vi.isFakeTimers()) vi.advanceTimersByTime(3000); // nothing left for the next test
        vi.useRealTimers();
    });

    it("sends one small batch to this website only, with the kind of page and never the address", async () => {
        const page = open(`${STORE}/product/8/shai-karak?phone=0100&utm_source=instagram&utm_campaign=eid`);
        trackStore("add_to_cart", 8);
        trackStore("add_to_cart", "01012345678");
        expect(page.sent).toEqual([]); // waits for more
        const [batch, ...more] = await page.batches();
        expect(more).toEqual([]);
        expect(batch.events.map(({ id, ...e }: any) => (expect(id).toMatch(UUID), e))).toEqual([
            { event: "page_view", page: "product" }, { event: "view_item", page: "product", item: 8 },
            { event: "add_to_cart", page: "product", item: 8 }, { event: "add_to_cart", page: "product" },
        ]);
        expect({ ...batch, events: 0, visitor: 0, visit: 0 }).toEqual({ visitor: 0, visit: 0, utm_source: "instagram", utm_campaign: "eid", events: 0 });
        expect(new Set(batch.events.map((e: any) => e.id)).size).toBe(4);
        expect(JSON.stringify(batch)).not.toMatch(/karak|0100|rokas|cashierthru/);
        expect((window as any).dataLayer).toBeUndefined();
        expect((window as any).ctVisitors).toBeUndefined();
    });

    it("sends what waits when the page is left, and never more than 20 at once", async () => {
        const page = open(`${STORE}/`);
        page.listeners.pagehide[0]({});
        expect(page.sent).toHaveLength(1);
        page.listeners.pagehide[0]({});
        expect(page.sent).toHaveLength(1);
        for (let i = 0; i < 45; i++) trackStore("add_to_cart", 5);
        expect((await page.batches()).map((b) => b.events.length)).toEqual([1, 20, 20, 5]);
    });

    it("keeps a visitor 13 months and a visit 30 minutes, for this website only", async () => {
        const first = open(`${STORE}/`);
        const [a] = await first.batches();
        expect([a.visitor, a.visit]).toEqual([expect.stringMatching(UUID), expect.stringMatching(UUID)]);
        expect(first.set.find((c) => c.startsWith("ctv_id="))).toContain("; Max-Age=34128000; Path=/; SameSite=Lax; Secure");
        expect(first.set.find((c) => c.startsWith("ctv_visit="))).toContain("; Max-Age=1800;");
        expect(first.set.join()).not.toMatch(/domain=/i);
        // Another page, then the visit's cookie ran out
        const [b] = await open(`${STORE}/book`, { jar: first.jar }).batches();
        expect([b.visitor, b.visit]).toEqual([a.visitor, a.visit]);
        first.jar.delete("ctv_visit");
        const [c] = await open(`${STORE}/book`, { jar: first.jar }).batches();
        expect([c.visitor === a.visitor, c.visit === a.visit]).toEqual([true, false]);
        first.jar.set("ctv_id", "omar@example.com");
        expect((await open(`${STORE}/`, { jar: first.jar }).batches())[0].visitor).toMatch(UUID);
    });

    it("saves and sends nothing when the store is off, on a private page, or without cookies", async () => {
        const off = open(`${STORE}/?utm_source=x`, { on: false });
        trackStore("add_to_cart", 8);
        expect([await off.batches(), off.set]).toEqual([[], []]);
        const checkout = open(`${STORE}/shop/checkout`);
        trackStore("add_to_cart", 8);
        expect([await checkout.batches(), [...checkout.jar]]).toEqual([[], []]);
        expect(await open(`${STORE}/`, { cookies: false }).batches()).toEqual([]);
    });

    it("stops for a visitor who says no, in the browser or on the privacy page, and deletes what was saved", async () => {
        for (const nav of [{ globalPrivacyControl: true }, { doNotTrack: "1" }]) {
            const page = open(`${STORE}/?utm_source=instagram`, { nav });
            expect([visitorsAllowed(), await page.batches(), [...page.jar], orderSource()]).toEqual([false, [], [], {}]);
        }
        const page = open(`${STORE}/?utm_source=instagram`);
        await page.batches();
        expect([...page.jar.keys()].sort()).toEqual(["ct_order_source", "ctv_id", "ctv_visit"]);
        trackStore("whatsapp_click"); // still waiting when they say no
        setVisitorsAllowed(false);
        expect([...page.jar]).toEqual([["ct_no_stats", "1"]]);
        trackStore("add_to_cart", 8);
        expect(await page.batches()).toHaveLength(1);
        const later = open(`${STORE}/?utm_source=google`, { jar: page.jar });
        expect([await later.batches(), [...later.jar], orderSource()]).toEqual([[], [["ct_no_stats", "1"]], {}]);
        setVisitorsAllowed(true);
        expect([[...later.jar], visitorsAllowed()]).toEqual([[], true]);
        // A store that was switched off later: what it saved goes with the next page
        const jar = new Map([["ctv_id", "x"], ["ctv_visit", "y"]]);
        open(`${STORE}/`, { jar, on: false });
        expect([...jar]).toEqual([]);
    });

    it("never breaks the shop", () => {
        const page = open(`${STORE}/`, { nav: { sendBeacon: () => { throw new Error("blocked"); } } });
        expect(() => { trackStore("search"); page.listeners.pagehide[0]({}); }).not.toThrow();
        vi.stubGlobal("document", { get cookie() { throw new Error("blocked"); } });
        expect(() => { trackStore("search"); startVisitorStats(); }).not.toThrow();
    });

    it("reports categories and searches as the visitor filters, never the words", async () => {
        const page = open(`${STORE}/?category=7-pizza`);
        history.pushState({}, "", "/?category=7-pizza&page=2");
        history.pushState({}, "", "/?category=7-pizza&sub_category=12-cheese");
        history.pushState({}, "", "/?q=01012345678");
        history.pushState({}, "", "/?q=01012345678&sort=price");
        expect(await page.events()).toEqual([["view_category", 7], ["view_category", 12], ["search", undefined]]);
        expect(await page.all()).not.toContain("01012345678");
    });

    it("reports an opened service by its id, and a tapped phone number without the number", async () => {
        const page = open(`${STORE}/services/91-haircut`);
        page.listeners.click[0]({ target: { closest: () => ({ getAttribute: () => "tel:01012345678" }) } });
        expect(await page.events()).toEqual([["view_service", 91], ["phone_click", undefined]]);
        expect(await page.all()).not.toContain("01012345678");
        expect(await page.all()).not.toContain("haircut");
        expect(await open(`${STORE}/services`).events()).toEqual([]);
    });
});

describe("when the visitor numbers are on", () => {
    const visitorStats = { on: true } as const;

    it("checks the server's value", () => {
        expect(visitorStatsFrom(visitorStats)).toEqual(visitorStats);
        for (const bad of [null, undefined, {}, { on: 1 }, { on: false }, "on", { id: "G-TEST1234", store: "abc" }]) expect(visitorStatsFrom(bad)).toBeNull();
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
        for (const [path, kind] of [["/product/8/01012345678", "product"], ["/services/5-omar@example.com", "service"], ["/shop/cart/", "cart"], ["/book/", "book"], ["/", "home"], ["/privacy", null], ["/order/5", null]] as const) expect(pageKind(path), path).toBe(kind);
    });
});
