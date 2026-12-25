import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { cleanUtm, isPrivatePath, orderSource, readSource, rememberSource, SOURCE_DAYS, tabSource } from "./source";
import { clickEvent, consentRefused, isLocalHost, ListImpressions, MAX_LIST_IMPRESSIONS, pageVisitorStats, reportedPage, refusedFrom, reportedPath, serviceRefs, startVisitorStats, storeEnv, storeMeasured, trackPurchase, trackStore, visitorStatsFrom } from "./stats";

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

    it("sends nothing when off, and only into the CashierThru Stores container's own data layer when on", () => {
        visit(`${STORE}/product/8/name?phone=0100`);
        startVisitorStats();
        trackStore("add_to_cart", 8);
        expect(win.ctStoresLayer).toBeUndefined();

        win.__CT_STORE__ = { visitors: { gtm: "GTM-TEST123", store: "abc", env: "live" } };
        startVisitorStats();
        trackStore("add_to_cart", 8);
        trackStore("add_to_cart", "01012345678");
        const [set, ...messages] = win.ctStoresLayer;
        // First a Google tag "set" (an arguments object): per-store cookies, no automatic page view, the cleaned address
        expect(Array.from(set as IArguments)).toEqual(["set", {
            cookie_prefix: "ctstores", cookie_domain: "none", send_page_view: false, allow_google_signals: false,
            allow_ad_personalization_signals: false, page_location: `${STORE}/product/8`, page_referrer: "", store: "abc", store_env: "live",
        }]);
        expect(messages).toEqual([
            // Before the container starts: the store and the cleaned address, never the real one with ?phone=…
            { ct_store: "abc", ct_store_env: "live", ct_page_location: `${STORE}/product/8`, ct_page_referrer: "" },
            { "gtm.start": expect.any(Number), event: "gtm.js" },
            { event: "page_view", ct_store: "abc", ct_store_env: "live" },
            { event: "view_item", ct_store: "abc", ct_store_env: "live", ct_item_ref: "8" },
            { event: "add_to_cart", ct_store: "abc", ct_store_env: "live", ct_item_ref: "8" },
            { event: "add_to_cart", ct_store: "abc", ct_store_env: "live", ct_item_ref: undefined },
        ]);
        expect(JSON.stringify(win.ctStoresLayer)).not.toMatch(/phone|0100|01012345678/);
        trackStore("view_item_list", 12);
        expect(win.ctStoresLayer.at(-1)).toEqual({ event: "view_item_list", ct_store: "abc", ct_store_env: "live", ct_item_ref: "12", ct_transaction_id: undefined, ct_value: undefined, ct_currency: undefined });
        // The merchant's own Tag Manager data layer is never touched
        expect(win.dataLayer).toBeUndefined();
    });

    it("measures checkout as steps, and a placed order by its number, total and currency only", () => {
        visit(`${STORE}/shop/checkout?name=Omar&phone=01012345678`);
        win.__CT_STORE__ = { visitors: { gtm: "GTM-TEST123", store: "abc", env: "live" } };
        startVisitorStats();
        trackPurchase({ id: 1542, total: "160.50", full_name: "Omar", phone: "01012345678", full_address: "12 street" });
        trackStore("add_to_cart", 8);
        trackPurchase({ id: "x<script>", total: 5 });
        trackPurchase(null);
        const events = (win.ctStoresLayer as any[]).filter((m) => m && typeof m === "object" && "event" in m && m.event !== "gtm.js");
        expect(events.map((m) => m.event)).toEqual(["page_view", "begin_checkout", "purchase", "add_to_cart"]);
        expect(events[2]).toEqual({ event: "purchase", ct_store: "abc", ct_store_env: "live", ct_transaction_id: "1542", ct_value: 160.5, ct_currency: "EGP" });
        // The next event resets the order's values, so they never stick to it
        expect(Object.keys(events[3])).toEqual(expect.arrayContaining(["ct_transaction_id", "ct_value", "ct_currency"]));
        expect([events[3].ct_transaction_id, events[3].ct_value]).toEqual([undefined, undefined]);
        expect(JSON.stringify(win.ctStoresLayer)).not.toMatch(/Omar|0101|street|phone|name=/);
    });

    it("labels a local build as local, even when the server says live", () => {
        visit("http://paidshop.localhost:4321/");
        win.__CT_STORE__ = { visitors: { gtm: "GTM-TEST123", store: "abc", env: "live" } };
        startVisitorStats();
        trackStore("view_cart");
        const labels = (win.ctStoresLayer as any[]).slice(1).filter((m) => "ct_store" in m).map((m) => m.ct_store_env);
        expect(labels.length).toBeGreaterThan(1);
        expect(new Set(labels)).toEqual(new Set(["local"]));
    });

    describe("when the visitor refused", () => {
        const ON = { visitors: { gtm: "GTM-TEST123", store: "abc", env: "live" } };
        let listeners: Record<string, () => void>;
        let scripts: string[];
        const open = (href = `${STORE}/product/8`) => {
            visit(href);
            listeners = {};
            scripts = [];
            win.addEventListener = (name: string, f: () => void) => void (listeners[name] = f);
            (globalThis as any).document.head = { appendChild: (el: { src: string }) => void scripts.push(el.src) };
            (globalThis as any).document.createElement = () => ({});
            win.__CT_STORE__ = ON;
        };
        const everything = () => {
            startVisitorStats();
            trackStore("add_to_cart", 8);
            trackPurchase({ id: 7, total: 10 });
            listeners.scroll?.();
        };

        it("with Global Privacy Control: nothing is pushed and Google's script never loads", () => {
            open();
            vi.stubGlobal("navigator", { globalPrivacyControl: true });
            everything();
            expect(win.ctStoresLayer).toBeUndefined();
            expect(scripts).toEqual([]);
            expect(consentRefused()).toBe(true);
        });

        it("with the merchant's consent tool saying denied: nothing, and the merchant's data layer is only read", () => {
            open();
            const said = [["consent", "default", { analytics_storage: "denied", ad_storage: "denied" }]];
            win.dataLayer = said;
            everything();
            expect(win.ctStoresLayer).toBeUndefined();
            expect(scripts).toEqual([]);
            expect(win.dataLayer).toBe(said);
            expect(win.dataLayer).toEqual([["consent", "default", { analytics_storage: "denied", ad_storage: "denied" }]]);
        });

        it("a refusal before Google's script loads keeps it unloaded and drops what waited; later events stop too", () => {
            open();
            startVisitorStats();
            expect(win.ctStoresLayer.length).toBeGreaterThan(2);
            win.dataLayer = [["consent", "update", { analytics_storage: "denied" }]];
            listeners.scroll();
            expect(scripts).toEqual([]);
            expect(win.ctStoresLayer).toEqual([]);
            trackStore("whatsapp_click");
            trackPurchase({ id: 9, total: 5 });
            expect(win.ctStoresLayer).toEqual([]);
        });

        it("a refusal after the container started stops every later event", () => {
            open();
            startVisitorStats();
            listeners.scroll();
            expect(scripts).toEqual(["https://www.googletagmanager.com/gtm.js?id=GTM-TEST123&l=ctStoresLayer"]);
            const before = win.ctStoresLayer.length;
            win.google_tag_data = { ics: { entries: { analytics_storage: { default: true, update: false } } } };
            trackStore("add_to_cart", 8);
            trackPurchase({ id: 9, total: 5 });
            expect(win.ctStoresLayer.length).toBe(before);
        });

        it("where nobody refused, or a yes came after a default refusal, it works as before", () => {
            open();
            win.dataLayer = [["consent", "default", { analytics_storage: "denied" }], ["consent", "update", { analytics_storage: "granted" }]];
            everything();
            expect(scripts).toEqual(["https://www.googletagmanager.com/gtm.js?id=GTM-TEST123&l=ctStoresLayer"]);
            expect((win.ctStoresLayer as any[]).filter((m) => m?.event).map((m) => m.event)).toEqual(["gtm.js", "page_view", "view_item", "add_to_cart", "purchase"]);
        });

        it("a refusal saved earlier in this tab counts; a damaged saved value does not break the shop", () => {
            open();
            sessionStorage.setItem("ct_refused", JSON.stringify(["analytics_storage"]));
            everything();
            expect(win.ctStoresLayer).toBeUndefined();
            sessionStorage.setItem("ct_refused", "{broken");
            expect(() => everything()).not.toThrow();
            expect(scripts.length).toBe(1);
        });
    });
});

describe("a refusal (Google's consent command, Global Privacy Control)", () => {
    const args = (...a: unknown[]) => (function () {
        return arguments;
    } as (...x: unknown[]) => IArguments)(...a);

    it("follows the same rules as the storefront's consent script, for analytics only", () => {
        expect(refusedFrom({})).toBe(false);
        expect(refusedFrom({ gpc: true, layer: [["consent", "update", { analytics_storage: "granted" }]] })).toBe(true);
        expect(refusedFrom({ layer: [["consent", "default", { analytics_storage: "denied" }]] })).toBe(true);
        // gtag() pushes an arguments object, not an array
        expect(refusedFrom({ layer: [args("consent", "default", { analytics_storage: "denied" })] })).toBe(true);
        expect(refusedFrom({ layer: [["consent", "default", { analytics_storage: "denied" }], ["consent", "update", { analytics_storage: "granted" }]] })).toBe(false);
        expect(refusedFrom({ layer: [["consent", "update", { analytics_storage: "granted" }], ["consent", "update", { analytics_storage: "denied" }]] })).toBe(true);
        // Ads only: the shared tag has no ads, so it is not stopped by that
        expect(refusedFrom({ layer: [["consent", "default", { ad_storage: "denied" }]] })).toBe(false);
        expect(refusedFrom({ layer: [{ event: "gtm.js" }, null, "x", ["consent"], ["consent", "default"]] })).toBe(false);
    });

    it("trusts Google's own state when a consent tool told Google directly", () => {
        expect(refusedFrom({ google: { update: false }, layer: [["consent", "update", { analytics_storage: "granted" }]] })).toBe(true);
        expect(refusedFrom({ google: { update: true }, layer: [["consent", "update", { analytics_storage: "denied" }]] })).toBe(false);
        expect(refusedFrom({ google: { default: false } })).toBe(true);
    });

    it("a default for some countries counts until Google has worked the country out; a refusal saved in the tab counts", () => {
        const region = [["consent", "default", { analytics_storage: "denied", region: ["DE"] }]];
        expect(refusedFrom({ layer: region })).toBe(true);
        expect(refusedFrom({ layer: region, google: {} })).toBe(false);
        expect(refusedFrom({ stored: ["analytics_storage"] })).toBe(true);
        expect(refusedFrom({ stored: ["ad_storage"] })).toBe(false);
        expect(refusedFrom({ stored: ["analytics_storage"], layer: [["consent", "update", { analytics_storage: "granted" }]] })).toBe(false);
    });
});

describe("when the visitor numbers are on", () => {
    const visitorStats = { gtm: "GTM-TEST123", store: "abc", env: "live" as const };

    it("checks the server's value", () => {
        expect(visitorStatsFrom(visitorStats)).toEqual(visitorStats);
        // A missing or unknown label can only drop out of the real numbers
        expect(visitorStatsFrom({ gtm: "GTM-TEST123", store: "abc" })?.env).toBe("local");
        expect(visitorStatsFrom({ ...visitorStats, env: "prod" })?.env).toBe("local");
        for (const env of ["live", "test", "local"]) expect(visitorStatsFrom({ ...visitorStats, env })?.env).toBe(env);
        for (const bad of [null, undefined, {}, { gtm: "x", store: "a" }, { gtm: "GTM-TEST123", store: "a b" }, { gtm: "GTM-TEST123" }, { id: "G-TEST1234", store: "a" }, { gtm: "GTM-1<script>", store: "a" }]) expect(visitorStatsFrom(bad)).toBeNull();
    });

    it("stays off on private and unknown pages, previews, test views and suspended stores", () => {
        for (const path of ["/booking/abc", "/order/5", "/user/orders", "/auth/login", "/track/1", "/store-unavailable"]) {
            expect(isPrivatePath(path)).toBe(true);
            expect(pageVisitorStats({ visitorStats, plan: "premium" }, path), path).toBeNull();
        }
        for (const path of ["/01012345678", "/product/01012345678", "/product/1012345678", "/omar@example.com", "/404", "/shop/cart/x", "/bookings"]) expect(pageVisitorStats({ visitorStats, plan: "premium" }, path), path).toBeNull();
        for (const path of ["/", "/book", "/product/8/order", "/services", "/reviews"]) {
            expect(isPrivatePath(path)).toBe(false);
            expect(pageVisitorStats({ visitorStats }, path), path).toEqual(visitorStats);
        }
        // Cart and checkout are measured as steps, on every plan (the form's contents never go out)
        for (const plan of ["basic", "plus", "premium"]) {
            expect(pageVisitorStats({ visitorStats, plan }, "/shop/cart")).toEqual(visitorStats);
            expect(pageVisitorStats({ visitorStats, plan }, "/shop/checkout/")).toEqual(visitorStats);
        }
        expect(reportedPath("/shop/checkout/x")).toBeNull();
        for (const l of [{ themePreview: true }, { trackingDebug: true }, { indexing: "suspended" }]) {
            expect(pageVisitorStats({ visitorStats, ...l }, "/")).toBeNull();
            expect(storeMeasured({ visitorStats, ...l })).toBe(false);
        }
        expect([storeMeasured({ visitorStats }), storeMeasured({ visitorStats: null }), storeMeasured({})]).toEqual([true, false, undefined]);
    });

    it("measures a QA store too, labelled test, never live", () => {
        expect(storeMeasured({ visitorStats, indexing: "qa" })).toBe(true);
        expect(pageVisitorStats({ visitorStats, indexing: "qa" }, "/")).toEqual({ ...visitorStats, env: "test" });
        expect(pageVisitorStats({ visitorStats: { ...visitorStats, env: "local" }, indexing: "qa" }, "/")?.env).toBe("local");
    });

    it("never makes a label looser than the server's", () => {
        for (const host of ["localhost", "paidshop.localhost", "127.0.0.1", "[::1]", "admin-storetest.127.0.0.1.nip.io", "shop.test"]) expect(isLocalHost(host), host).toBe(true);
        for (const host of ["rokas.cashierthru.com", "emandbuild.com", "localhost.example.com"]) expect(isLocalHost(host), host).toBe(false);
        expect(storeEnv("live", "normal", "rokas.cashierthru.com")).toBe("live");
        expect(storeEnv("live", "qa", "rokas.cashierthru.com")).toBe("test");
        expect(storeEnv("test", "normal", "rokas.cashierthru.com")).toBe("test");
        expect(storeEnv("live", "normal", "localhost")).toBe("local");
        expect(storeEnv("local", "normal", "rokas.cashierthru.com")).toBe("local");
    });

    it("names a click by what was tapped, never by the link itself", () => {
        expect(clickEvent("https://wa.me/201000000000?text=hi", "/")).toEqual(["whatsapp_click"]);
        expect(clickEvent("tel:+201000000000", "/")).toEqual(["call_click"]);
        expect(clickEvent("https://www.instagram.com/mystore", "/")).toEqual(["social_click"]);
        expect(clickEvent("https://m.facebook.com/mystore", "/")).toEqual(["social_click"]);
        expect(clickEvent("/product/8/koshary", "/")).toEqual(["select_item", "8"]);
        expect(clickEvent(`${STORE}/product/12`, "/services")).toEqual(["select_item", "12"]);
        expect(clickEvent("/product/8", "/product/8/koshary")).toBeNull();
        for (const href of ["/shop/cart", "https://evil.example/instagram.com", "mailto:a@b.c", "/product/01012345678", "javascript:void(0)"]) expect(clickEvent(href, "/"), href).toBeNull();
    });

    it("counts a product shown in a list once per page view, by its id only, up to the limit", () => {
        const list = new ListImpressions();
        expect(list.shown("/product/8/koshary", "/")).toBe("8");
        // The same product again (image and title links, or scrolled back): counted once
        expect(list.shown(`${STORE}/product/8`, "/")).toBeNull();
        expect(list.shown("/product/9?ref=01012345678", "/")).toBe("9");
        // Not a product in a list: the product's own page, other links, bad ids
        for (const href of ["/shop/cart", "tel:+201000000000", "/product/01012345678", "https://wa.me/201000000000"]) expect(list.shown(href, "/"), href).toBeNull();
        expect(new ListImpressions().shown("/product/8", "/product/8/koshary")).toBeNull();

        const long = new ListImpressions();
        const sent = Array.from({ length: MAX_LIST_IMPRESSIONS + 20 }, (_, i) => long.shown(`/product/${i + 1}`, "/")).filter(Boolean);
        expect(sent).toHaveLength(MAX_LIST_IMPRESSIONS);
    });

    it("names the services a page is about by their ids only", () => {
        expect(serviceRefs("/services/91-قص-شعر")).toEqual(["s91"]);
        expect(serviceRefs("/services/91")).toEqual(["s91"]);
        expect(serviceRefs("/book", "?service=91,92&service=92&service=7")).toEqual(["s91", "s92", "s7"]);
        expect(serviceRefs("/book/", `?service=${Array.from({ length: 15 }, (_, i) => i + 1).join(",")}`)).toHaveLength(10);
        for (const [path, search] of [["/services", ""], ["/services/01012345678", ""], ["/services/omar@example.com", ""], ["/book", ""], ["/book", "?service=01012345678,omar,-1,0"], ["/product/8", "?service=91"]]) expect(serviceRefs(path, search), path + search).toEqual([]);
    });

    it("reports only the kind of page", () => {
        for (const [path, sent] of [["/product/8/01012345678", "/product/8"], ["/services/5-omar@example.com", "/services"], ["/shop/cart/", "/shop/cart"], ["/book/", "/book"], ["/track/Ab3dEf6hIj9K", "/track"], ["/", "/"]]) expect(reportedPath(path)).toBe(sent);
    });

    it("reports the address without its query, plus the clean source", () => {
        expect(reportedPage(STORE, "/shop/cart", { referrer: "https://www.google.com/" })).toEqual({ page_location: `${STORE}/shop/cart`, page_referrer: "https://www.google.com/" });
        expect(reportedPage(STORE, "/", { utm_source: "qr_menu" }).page_location).toBe(`${STORE}/?utm_source=qr_menu&utm_medium=link`);
    });
});
