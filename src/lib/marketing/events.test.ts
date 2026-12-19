import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { eventSettings, hasMarketingTags, pageEventsHtml, viewItemHtml } from "./page-events";
import type { TrackingItem } from "@/lib/tracking/providers";

const GA = { ref: "a", type: "google_analytics", id: "G-ABC1234" } as TrackingItem, META = { ref: "b", type: "meta_pixel", id: "123456789" } as TrackingItem;
const TIKTOK = { ref: "c", type: "tiktok_pixel", id: "C0000000000000000000" } as TrackingItem, GTM = { ref: "d", type: "google_tag_manager", id: "GTM-ABCD12" } as TrackingItem;
const CONSOLE = { ref: "e", type: "google_search_console", id: "abcDEF123_-abcDEF123_-xyz" } as TrackingItem, CLARITY = { ref: "f", type: "microsoft_clarity", id: "abcdefgh12" } as TrackingItem;
const code = (c: string) => ({ ref: "g", type: "custom", code: c }) as TrackingItem;
const DIRECT = [GA, META, TIKTOK, CLARITY];

const storage = (kept: Record<string, string> = {}) => ({ kept, getItem: (k: string) => kept[k] ?? null, setItem: (k: string, v: string) => void (kept[k] = v), removeItem: (k: string) => void delete kept[k] });
/** One browser tab: pages are opened one after the other with the same storage, like a real visit. */
function tab(items: TrackingItem[]) {
    const sessionStorage = storage(), localStorage = storage();
    const calls: any[] = []; // what each company's tag was asked to send
    const open = (opts: { tags?: boolean; printed?: string; bfcache?: boolean } = {}) => {
        const listeners: Record<string, any[]> = {};
        const window: any = {
            __CT_STORE__: { marketing: hasMarketingTags(items) || undefined }, sessionStorage, localStorage, crypto: globalThis.crypto, location: { replace: (to: string) => calls.push(["open", to]) },
            addEventListener: (t: string, f: any) => (listeners[t] ??= []).push(f),
            fbq: (...a: any[]) => calls.push(["meta", ...a]), clarity: (...a: any[]) => calls.push(["clarity", ...a]),
            ttq: { instance: (id: string) => ({ track: (...a: any[]) => calls.push(["tiktok", id, ...a]) }) },
            ctLayer: { push: (x: any) => calls.push(["ga", ...x]) },
            dataLayer: { push: (x: any) => calls.push(x.event || x.ecommerce === null ? ["layer", x] : ["ga", ...x]) },
        };
        const document = { addEventListener: () => {}, dispatchEvent: (e: any) => calls.push(["page", e.detail]) };
        vi.stubGlobal("window", window);
        if (opts.tags !== false) {
            const html = (opts.printed ?? "") + pageEventsHtml(items);
            for (const [, js] of html.matchAll(/<script>([\s\S]*?)<\/script>/g)) new Function("window", "document", "CustomEvent", js)(window, document, class { detail: any; constructor(_: string, o: any) { this.detail = o.detail; } });
        }
        return { window, show: (persisted: boolean) => (listeners.pageshow ?? []).forEach((f) => f({ persisted })) };
    };
    /** How many times each company was told about each event. */
    const count = () => {
        const n: Record<string, number> = {};
        for (const c of calls) {
            const key = c[0] === "ga" ? `ga:${c[2]}` : c[0] === "meta" ? `meta:${c[3]}` : c[0] === "tiktok" ? `tiktok:${c[2]}` : c[0] === "clarity" ? `clarity:${c[2]}` : c[0] === "layer" ? c[1].event && `layer:${c[1].event}` : "";
            if (key) n[key] = (n[key] ?? 0) + 1;
        }
        return n;
    };
    return { open, calls, count, sessionStorage, localStorage };
}
/** The shop's own code, fresh for each page load. */
const shopCode = async () => { vi.resetModules(); return await import("./events"); };
const CAKE = { id: 83, name: "كعك", price: 50, qty: 2 };
beforeEach(() => vi.unstubAllGlobals());
afterEach(() => vi.unstubAllGlobals());

describe("M2: each event reaches each company exactly once", () => {
    it("view, add and remove on a page with tags", async () => {
        const t = tab(DIRECT);
        t.open({ printed: viewItemHtml({ id: 83, name: "كعك", price: 50 }) });
        const shop = await shopCode();
        shop.trackShop("add_to_cart", [CAKE]);
        shop.trackShop("remove_from_cart", [CAKE]);
        expect(t.count()).toEqual({
            "ga:view_item": 1, "meta:ViewContent": 1, "tiktok:ViewContent": 1, "clarity:view_item": 1,
            "ga:add_to_cart": 1, "meta:AddToCart": 1, "tiktok:AddToCart": 1, "clarity:add_to_cart": 1,
            "ga:remove_from_cart": 1, "meta:RemoveFromCart": 1, "clarity:remove_from_cart": 1,
        });
        const add = t.calls.find((c) => c[0] === "ga" && c[2] === "add_to_cart")[3];
        expect(add).toEqual({ send_to: ["G-ABC1234"], currency: "EGP", value: 100, items: [{ item_id: "83", item_name: "كعك", price: 50, quantity: 2 }] });
        expect(t.calls.find((c) => c[0] === "meta" && c[3] === "AddToCart").slice(1, 4)).toEqual(["trackSingle", "123456789", "AddToCart"]);
    });
    it("the cart and checkout keep theirs for the next page with tags, also one kept in memory", async () => {
        const t = tab(DIRECT);
        const home = t.open();
        t.open({ tags: false });
        const shop = await shopCode();
        shop.trackCheckout([{ product_id: 83, unit_price: "50", qty: "2" }]);
        shop.trackCheckout([{ product_id: 83, unit_price: "50", qty: "2" }]);
        expect(t.count()).toEqual({});
        home.show(false);
        expect(t.count()).toEqual({});
        home.show(true); // Back to a page from the browser's memory
        expect(t.count()).toEqual({ "ga:begin_checkout": 1, "meta:InitiateCheckout": 1, "tiktok:InitiateCheckout": 1, "clarity:begin_checkout": 1 });
        t.open(); home.show(true);
        expect(t.count()["ga:begin_checkout"]).toBe(1);
    });
    it("a changed cart is a new checkout, the same cart after a reload is not", async () => {
        const t = tab([GA]);
        t.open({ tags: false });
        (await shopCode()).trackCheckout([{ product_id: 83, unit_price: 50, qty: 1 }]);
        (await shopCode()).trackCheckout([{ product_id: 83, unit_price: 50, qty: 1 }]);
        (await shopCode()).trackCheckout([{ product_id: 83, unit_price: 50, qty: 2 }]);
        t.open();
        expect(t.count()).toEqual({ "ga:begin_checkout": 2 });
    });
    it("the same products after a finished order are a new checkout", async () => {
        const t = tab([GA]);
        t.open({ tags: false });
        const shop = await shopCode(), cart = [{ product_id: 83, unit_price: 50, qty: 1 }];
        shop.trackCheckout(cart); shop.checkoutEnded(); shop.trackCheckout(cart);
        t.open();
        expect(t.count()).toEqual({ "ga:begin_checkout": 2 });
    });
    it("events older than half an hour and unknown names are dropped", () => {
        const t = tab([GA]);
        t.sessionStorage.setItem("ct_events", JSON.stringify([{ name: "begin_checkout", items: [CAKE], at: Date.now() - 31 * 60_000 }, { name: "constructor", at: Date.now() }, null]));
        t.open();
        expect(t.count()).toEqual({});
    });
});

describe("M2: purchase", () => {
    const buy = async (t: ReturnType<typeof tab>, id: unknown, total: unknown = 99.999) => { t.open({ tags: false }); return (await shopCode()).confirmPurchase(id, total); };
    it("only with the order the server answered with", async () => {
        const t = tab(DIRECT);
        for (const id of [undefined, null, "", "  "]) expect(await buy(t, id), String(id)).toBe(false);
        expect(await buy(t, 77123, "not a number")).toBe(false);
        t.open();
        expect(t.count()).toEqual({});
    });
    it("once: after a reload, Back, a repeated answer and a duplicated tab", async () => {
        const t = tab(DIRECT);
        t.open({ tags: false });
        const shop = await shopCode();
        expect([shop.confirmPurchase(77123, 100), shop.confirmPurchase("77123", 100)]).toEqual([true, true]);
        const copy = { ...t.sessionStorage.kept };
        const page = t.open();
        t.open(); page.show(true); // reload, then Back
        Object.assign(t.sessionStorage.kept, copy); // the tab was duplicated while the event was waiting
        t.open();
        expect(t.count()).toEqual({ "ga:purchase": 1, "meta:Purchase": 1, "tiktok:CompletePayment": 1, "clarity:purchase": 1 });
    });
    it("two real orders are two purchases with different numbers", async () => {
        const t = tab([GA]);
        for (const id of [1, 2]) { await buy(t, id, 50); t.open(); }
        const ids = t.calls.filter((c) => c[2] === "purchase").map((c) => c[3].transaction_id);
        expect(new Set(ids).size).toBe(2);
    });
    it("shows value, currency and a random number, the same one to every company", async () => {
        const t = tab([GA, META, TIKTOK]);
        await buy(t, 77123);
        expect(JSON.stringify([t.sessionStorage.kept, t.localStorage.kept])).not.toContain("77123");
        t.open();
        const ga = t.calls.find((c) => c[0] === "ga"), meta = t.calls.find((c) => c[0] === "meta"), tt = t.calls.find((c) => c[0] === "tiktok");
        expect(ga[3]).toEqual({ send_to: ["G-ABC1234"], currency: "EGP", value: 100, transaction_id: expect.stringMatching(/^[\da-f-]{36}$/) });
        expect(meta.slice(4)).toEqual([{ currency: "EGP", value: 100 }, { eventID: ga[3].transaction_id }]);
        expect(tt.slice(3)).toEqual([{ currency: "EGP", value: 100 }, { event_id: ga[3].transaction_id }]);
        expect(JSON.stringify(t.calls)).not.toContain("77123");
    });
    it("extra fields never leave, even when something adds them", () => {
        const t = tab(DIRECT);
        const { window } = t.open();
        window.ctTrack({ name: "purchase", id: "mahmoud 01099998888", value: 5, phone: "01099998888", items: [{ id: 1, name: "mahmoud" }] });
        window.ctTrack({ name: "add_to_cart", items: [{ id: "83", name: "x", price: 1, qty: 1, note: "mahmoud 01099998888" }], address: "mahmoud" });
        expect(t.calls.length).toBeGreaterThan(6);
        expect(JSON.stringify(t.calls)).not.toMatch(/mahmoud|01099998888/);
    });
    it("nothing happens in a store without tags", async () => {
        const t = tab([CONSOLE]);
        expect(await buy(t, 1)).toBe(false);
        (await shopCode()).trackShop("add_to_cart", [CAKE]);
        expect([t.sessionStorage.kept, pageEventsHtml([CONSOLE]), pageEventsHtml([])]).toEqual([{}, "", ""]);
    });
    it("storage is off: the order goes on, nothing is recorded", async () => {
        const t = tab(DIRECT);
        const { window } = t.open({ tags: false });
        window.sessionStorage = { getItem: () => { throw new Error("off"); }, setItem: () => { throw new Error("off"); } };
        const shop = await shopCode();
        expect(shop.confirmPurchase(5, 10)).toBe(false);
        expect(() => shop.trackCheckout([{ product_id: 1 }])).not.toThrow();
    });
});

describe("no event twice", () => {
    it("with Tag Manager the saved IDs still get each event once, and the data layer gets it too", () => {
        const t = tab([GA, META, TIKTOK, CLARITY, GTM]);
        t.open({ printed: viewItemHtml({ id: 83, name: "x", price: 50 }) });
        expect(t.count()).toEqual({ "layer:view_item": 1, "ga:view_item": 1, "meta:ViewContent": 1, "tiktok:ViewContent": 1, "clarity:view_item": 1 });
        expect(t.calls.filter((c) => c[0] === "layer").map((c) => c[1])).toEqual([{ ecommerce: null }, { event: "view_item", ct_schema: "1", ct_source: "cashierthru", event_id: expect.any(String), ecommerce: { currency: "EGP", value: 50, items: [{ item_id: "83", item_name: "x", price: 50, quantity: 1 }] } }]);
    });
    it("an event the merchant's own code sends to a company is not sent there again", () => {
        const own = (c: string) => eventSettings([GA, META, TIKTOK, code(c)]).own;
        expect(own("fbq('track','AddToCart',{value:1})")).toEqual({ ga: [], meta: ["add_to_cart"], tiktok: [], layer: [] });
        expect(own("gtag('event', 'view_item', {})")).toMatchObject({ ga: ["view_item"], meta: [] });
        expect(own("send('AddToCart')")).toMatchObject({ ga: ["add_to_cart"], meta: ["add_to_cart"], tiktok: ["add_to_cart"], layer: ["add_to_cart"] });
        expect(own("dataLayer.push({event:'add_to_cart'})")).toMatchObject({ layer: ["add_to_cart"], ga: [] });
    });
    it("old purchase code for the order page cannot run any more, so ours is sent; code that listens to our event replaces it", () => {
        const old = "if(location.pathname.indexOf('/order/')==0)fbq('track','Purchase')";
        expect(eventSettings([META, code(old)]).own.meta).toEqual([]);
        expect(eventSettings([META, code("document.addEventListener('ct:event',function(e){if(e.detail.name=='purchase')fbq('track','Purchase',e.detail.ecommerce)})")]).own.meta).toEqual(["purchase"]);
    });
    it("code that listens to our event only replaces the companies it really calls", () => {
        const ads = "document.addEventListener('ct:event',function(e){if(e.detail.name!=='purchase')return;gtag('event','conversion',{send_to:'AW-1/x'})})";
        expect(eventSettings([GA, META, TIKTOK, code(ads)]).own).toEqual({ ga: [], meta: [], tiktok: [], layer: [] });
    });
    it("one broken tag does not stop the others", () => {
        const t = tab([GA, META, TIKTOK]);
        const { window } = t.open();
        window.fbq = () => { throw new Error("blocked"); };
        window.ttq = undefined;
        window.ctTrack({ name: "add_to_cart", items: [CAKE] });
        expect(t.count()).toEqual({ "ga:add_to_cart": 1 });
    });
});

describe("the printed scripts", () => {
    it("are valid for old browsers, have no comments and cannot close their own tag", () => {
        const html = pageEventsHtml(DIRECT);
        expect(html.match(/<\/script/g)).toHaveLength(1);
        expect(html).not.toMatch(/^\s*\/\/|__CFG__|=>|`|\?\.[a-z(]|\?\?|\bconst\b|\blet\b/m);
        expect(viewItemHtml({ id: 1, name: "</script><script>alert(1)", price: 5 }).match(/<\/script/g)).toHaveLength(1);
        expect(viewItemHtml({ id: undefined, name: "x", price: 5 })).toBe("");
    });
});

describe("WhatsApp orders are a purchase only after the store accepted them", () => {
    const CART = [{ product_id: 83, unit_price: 50, qty: 1 }], API = "https://admin-shop.example.com/api/";
    type Answer = { status: string; value?: number; event_id?: string };
    /** A tab whose server answers each key from `server`; the same answer every time, like the real one. */
    function visit(items: TrackingItem[], server: Record<string, Answer>) {
        const t = tab(items), asked: string[][] = [];
        const fetch = async (_: string, o: any) => {
            const keys: string[] = JSON.parse(o.body).keys;
            asked.push(keys);
            const orders = keys.map((k) => { const a = server[k] ?? { status: "closed" }; return a; });
            return { ok: true, json: async () => ({ orders }) };
        };
        const show = async (lost = false) => {
            delete t.localStorage.kept.ct_asked; // as if more than 5 seconds passed
            const html = pageEventsHtml(items, API), listeners: any[] = [];
            const window: any = { ...t.open({ tags: false }).window, fetch: lost ? () => new Promise(() => {}) : fetch };
            for (const [, js] of html.matchAll(/<script>([\s\S]*?)<\/script>/g)) new Function("window", "document", "CustomEvent", "setTimeout", js)(window, { dispatchEvent: () => {}, addEventListener: (_: string, f: any) => listeners.push(f), visibilityState: "visible" }, class {}, () => 0);
            await new Promise((r) => setTimeout(r, 5));
        };
        return { ...t, show, asked };
    }
    const press = async (v: ReturnType<typeof visit>, key: unknown = "k1") => {
        v.open({ tags: false });
        const shop = await shopCode();
        shop.trackCheckout(CART); shop.trackWhatsAppStart(CART); shop.trackWhatsAppStart(CART); // pressed twice
        shop.checkoutEnded();
        return shop.awaitConfirmation(key);
    };
    it("pressing the button sends WhatsApp Order Initiated once and no purchase", async () => {
        const v = visit(DIRECT, { k1: { status: "waiting" } });
        expect(await press(v)).toBe(true);
        await v.show(); await v.show();
        expect(v.count()).toEqual({
            "ga:begin_checkout": 1, "meta:InitiateCheckout": 1, "tiktok:InitiateCheckout": 1, "clarity:begin_checkout": 1,
            "ga:whatsapp_order_initiated": 1, "meta:WhatsApp Order Initiated": 1, "tiktok:WhatsAppOrderInitiated": 1, "clarity:whatsapp_order_initiated": 1,
        });
        expect(v.calls.find((c) => c[3] === "WhatsApp Order Initiated")[1]).toBe("trackSingleCustom");
        expect(v.asked).toEqual([["k1"], ["k1"]]);
    });
    it("accepted by the store: one purchase with the server's total and number, none on later pages", async () => {
        const server: Record<string, Answer> = { k1: { status: "waiting" } }, v = visit([GA, META, TIKTOK], server);
        await press(v); await v.show(); v.calls.length = 0;
        server.k1 = { status: "confirmed", value: 57, event_id: "aaaaaaaa-1111-2222-3333-bbbbbbbbbbbb" };
        await v.show(); await v.show();
        expect(v.count()).toEqual({ "ga:purchase": 1, "meta:Purchase": 1, "tiktok:CompletePayment": 1 });
        expect(v.calls.find((c) => c[0] === "ga")[3]).toEqual({ send_to: ["G-ABC1234"], currency: "EGP", value: 57, transaction_id: "aaaaaaaa-1111-2222-3333-bbbbbbbbbbbb" });
        expect(v.localStorage.kept.ct_waiting).toBeUndefined();
        expect(v.asked.length).toBe(2);
    });
    it("a repeated answer with the same number adds nothing", async () => {
        const server: Record<string, Answer> = {}, v = visit([GA], server), sale = { status: "confirmed", value: 57, event_id: "aaaaaaaa-1111-2222-3333-bbbbbbbbbbbb" };
        for (let i = 0; i < 2; i++) { v.open({ tags: false }); (await shopCode()).awaitConfirmation("k1"); server.k1 = sale; await v.show(); }
        expect(v.count()).toEqual({ "ga:purchase": 1 });
    });
    it("the answer is lost (the customer opens another page): the next page sends it", async () => {
        const server: Record<string, Answer> = { k1: { status: "confirmed", value: 57, event_id: "aaaaaaaa-1111-2222-3333-bbbbbbbbbbbb" } }, v = visit([GA], server);
        await press(v); await v.show(true);
        expect(v.count()["ga:purchase"]).toBeUndefined();
        await v.show(); await v.show();
        expect(v.count()["ga:purchase"]).toBe(1);
    });
    it("two tabs with the same answer: one purchase", async () => {
        const v = visit([GA], { k1: { status: "confirmed", value: 57, event_id: "aaaaaaaa-1111-2222-3333-bbbbbbbbbbbb" } });
        await press(v); await Promise.all([v.show(), v.show(), v.show()]);
        expect(v.asked.length).toBe(3);
        expect(v.count()["ga:purchase"]).toBe(1);
    });
    it("cancelled: forgotten, never a purchase; Tag Manager gets the same events", async () => {
        const v = visit([GTM], { k1: { status: "closed" }, k2: { status: "confirmed", value: 20, event_id: "cccccccc-1111-2222-3333-bbbbbbbbbbbb" } });
        await press(v); (await shopCode()).awaitConfirmation("k2"); await v.show(); await v.show();
        expect(v.count()).toEqual({ "layer:begin_checkout": 1, "layer:whatsapp_order_initiated": 1, "layer:purchase": 1 });
        expect(v.localStorage.kept.ct_waiting).toBeUndefined();
    });
    it("an older server without the key: the order goes on, nothing is counted as a sale", async () => {
        const v = visit([GA], {});
        expect(await press(v, null)).toBe(true);
        await v.show();
        expect(v.count()).toEqual({ "ga:begin_checkout": 1, "ga:whatsapp_order_initiated": 1 });
        expect(v.asked).toEqual([]);
    });
    it("a store without tags keeps nothing", async () => {
        const v = visit([CONSOLE], {});
        expect(await press(v)).toBe(false);
        expect(v.localStorage.kept).toEqual({});
    });
});
