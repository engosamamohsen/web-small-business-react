import { describe, expect, it } from "vitest";
import { bodyEndHtml, type TrackingItem } from "@/lib/tracking/providers";
import { adChannels, shieldScript } from "@/lib/privacy/shield";
import { googleChannel, oneSender, oneSenderHtml } from "./one-sender";
import { eventSettings, sentByMerchant } from "./page-events";

const item = (type: string, id: string) => ({ ref: id, type, id }) as TrackingItem;
const GA = item("google_analytics", "G-ABC1234"), META = item("meta_pixel", "123456789"), TIKTOK = item("tiktok_pixel", "C0000000000000000000"), CLARITY = item("microsoft_clarity", "abcdefgh12"), GTM = item("google_tag_manager", "GTM-ABCD12");
const code = (c: string) => ({ ref: "g", type: "custom", placement: "head", code: c }) as TrackingItem;
const ALL = [GA, META, TIKTOK, CLARITY, GTM];
const headEventsHtml = (items: TrackingItem[]) => oneSenderHtml(items, sentByMerchant(items.map((i) => i.code ?? "").join("\n")));
const js = (html: string) => [...html.matchAll(/<script>([\s\S]*?)<\/script>/g)].map((m) => m[1]).join(";\n");

/** A page with the guard running. The DOM only knows script tags. */
function page(items = ALL, later = (f: () => void) => f()) {
    const added: string[] = [];
    class Node { insertBefore(n: any) { added.push(n.src ?? n.nodeName); return n; } appendChild(n: any) { added.push(n.src ?? n.nodeName); return n; } }
    const dom: any = new Node();
    const script = () => ({ nodeName: "SCRIPT", src: "" });
    const window: any = { Node, document: { createElement: script, getElementsByTagName: () => [{ parentNode: dom }] } };
    new Function("window", "setTimeout", js(headEventsHtml(items)))(window, later);
    return { window, dom, added, script: (src: string) => ({ nodeName: "SCRIPT", src }) };
}
const sent = (w: any) => w.fbq.queue.map((x: any) => [...x]);

describe("which stores get it", () => {
    it("only stores with Tag Manager and a saved ID; the others keep exactly the tags they had", () => {
        expect(headEventsHtml([GA, META, TIKTOK, CLARITY])).toBe("");
        expect(headEventsHtml([GTM])).toBe("");
        expect(headEventsHtml(ALL)).toMatch(/^<script>/);
        expect(headEventsHtml([META, code("<script>(function(){})(window,'GTM-ABCD12')</script>")])).toMatch(/^<script>/);
        expect(bodyEndHtml([GA])).toContain("gtag/js?id=G-ABC1234'");
        expect(bodyEndHtml([GA])).toContain("function gtag(){dataLayer.push");
    });
    it("no comment, no half-closed script and no unknown name is printed", () => {
        const html = oneSenderHtml([GA, GTM], { meta: [], tiktok: [] });
        expect(html).not.toContain("__CFG__");
        expect(html.match(/<\/script>/g)).toHaveLength(1);
        expect(html).not.toMatch(/^\s*\/\//m);
    });
});

describe("Google Analytics", () => {
    it("uses its own channel next to Tag Manager, the normal one without it", () => {
        expect(googleChannel([GA, GTM])).toBe("ctLayer");
        expect(googleChannel([GA])).toBe("dataLayer");
        expect(googleChannel([GTM])).toBe("dataLayer");
        expect(bodyEndHtml([GA, GTM])).toContain("gtag/js?id=G-ABC1234&l=ctLayer");
        expect(eventSettings([GA, GTM])).toMatchObject({ ga: ["G-ABC1234"], channel: "ctLayer", layer: true });
    });
    it("pasted code that shares our tag keeps the shared channel; code with its own gtag does not need it", () => {
        expect(googleChannel([GA, GTM, code("<script>gtag('event','x')</script>")])).toBe("dataLayer");
        expect(googleChannel([GA, GTM, code("<script src='https://www.googletagmanager.com/gtag/js?id=G-ABC1234'></script>")])).toBe("dataLayer");
        expect(googleChannel([GA, GTM, code("<script>function gtag(){dataLayer.push(arguments)}gtag('config','AW-1')</script>")])).toBe("ctLayer");
    });
    it("Tag Manager cannot load the saved ID a second time; its other IDs load", () => {
        const { dom, added, script } = page();
        const g = "https://www.googletagmanager.com/gtag/";
        dom.insertBefore(script(g + "js?id=G-ABC1234&cx=c"));
        dom.appendChild(script(g + "destination?id=G-ABC1234&cx=c"));
        expect(added).toEqual([]);
        for (const ok of ["js?id=G-ABC1234&l=ctLayer", "js?id=G-OTHER12&cx=c", "js?id=AW-123&cx=c"]) dom.insertBefore(script(g + ok));
        dom.appendChild(script("https://www.googletagmanager.com/gtm.js?id=GTM-ABCD12"));
        expect(added).toHaveLength(4);
    });
    it("consent given on the data layer counts for our channel; the merchant's events do not reach it", () => {
        const { window } = page();
        window.dataLayer.push(["consent", "default", { analytics_storage: "denied" }], ["event", "merchant_event"], { event: "size_guide_open" });
        expect(window.ctLayer).toEqual([["consent", "default", { analytics_storage: "denied" }]]);
        expect(window.dataLayer).toHaveLength(3);
    });
    it("the page address command of the shield reaches both channels", () => {
        expect(adChannels([GA, GTM]).ownChannel).toBe(true);
        expect(shieldScript(adChannels([GA, GTM]))).toContain('"own":true');
        expect(shieldScript(adChannels([GA]))).not.toContain('"own"');
    });
});

describe("Meta", () => {
    it("a container cannot repeat our events at the saved pixel; its own pixel and its custom events work", () => {
        const { window } = page(), { fbq } = window;
        window.ctOwn.meta("init", "123456789");
        fbq("init", "123456789"); // the container starts the same pixel
        fbq("init", "222222222");
        fbq("track", "PageView");
        fbq("trackSingle", "123456789", "Purchase", { value: 1 });
        fbq("track", "AddToCart", { value: 1 }, { eventID: "x" });
        fbq("trackCustom", "SizeGuide");
        fbq("track", "Lead");
        expect(sent(window)).toEqual([
            ["init", "123456789"], ["init", "222222222"], ["trackSingle", "222222222", "PageView"],
            ["trackSingle", "222222222", "AddToCart", { value: 1 }, { eventID: "x" }], ["trackCustom", "SizeGuide"], ["track", "Lead"],
        ]);
    });
    it("an event the merchant's pasted code sends instead of us stays allowed", () => {
        const names = oneSender(ALL, { meta: ["add_to_cart"], tiktok: [] }).names.meta;
        expect(names).not.toContain("AddToCart");
        expect(names).toContain("Purchase");
    });
});

describe("TikTok", () => {
    it("the same, also after TikTok's script has replaced the functions", () => {
        const { window } = page(), { ttq } = window, got: any[] = [];
        window.ctOwn.load("C0000000000000000000");
        ttq.load("C0000000000000000000"); // the container starts the same pixel
        ttq.load("C1111111111111111111");
        expect(Object.keys(ttq._i)).toEqual(["C0000000000000000000", "C1111111111111111111"]);
        const try_ = () => { ttq.track("AddToCart", { value: 1 }); ttq.instance("C0000000000000000000").track("CompletePayment", {}); ttq.track("SizeGuide", {}); };
        try_();
        expect(ttq._i.C0000000000000000000).toHaveLength(0);
        expect(ttq._i.C1111111111111111111.map((x: any) => x.slice(0, 2))).toEqual([["track", "AddToCart"]]);
        expect([...ttq].filter((x: any) => x[0] === "track")).toEqual([["track", "SizeGuide", {}]]);
        // TikTok's script: its own functions, then the mark that it is there
        Object.defineProperty(ttq, "track", { configurable: true, get: () => (...a: any[]) => got.push(["all", a[0]]), set: () => {} });
        Object.defineProperty(ttq, "instance", { configurable: true, get: () => (id: string) => ({ track: (n: string) => got.push([id.slice(0, 2), n]) }), set: () => {} });
        window.ctOwn.tiktok("C0000000000000000000").track("ViewContent", {}); // ours, before the pixel is ready
        ttq._mounted = true; try_();
        expect(got).toEqual([["C1", "AddToCart"], ["all", "SizeGuide"]]);
        ttq._i.C0000000000000000000._init = true;
        window.ctOwn.tiktok("C0000000000000000000").track("AddToCart", {});
        expect(got).toEqual([["C1", "AddToCart"], ["all", "SizeGuide"], ["C0", "ViewContent"], ["C0", "AddToCart"]]);
    });
});

describe("Clarity", () => {
    /** Clarity's own way of taking over: the function, its version, then what waited. */
    const takeOver = (window: any, got: any[]) => {
        const waiting = window.clarity.q ?? [];
        window.clarity = (...a: any[]) => got.push(a.map((x) => x.projectId ?? x));
        window.clarity.v = "0.8";
        while (waiting.length) window.clarity(...waiting.shift());
    };
    const start = { projectId: "abcdefgh12" };
    it("starts once, gets our events once, and the merchant's other events", () => {
        const timers: any[] = [], { window } = page(ALL, (f) => void timers.push(f)), got: any[] = [], c = window.clarity, ours = window.ctOwn.clarity;
        ours("event", "view_item");
        c("event", "view_item"); c("event", "size_guide"); c("start", start);
        takeOver(window, got); timers.splice(0).forEach((f) => f());
        window.clarity("start", start); window.clarity("event", "purchase");
        expect(got).toEqual([["event", "size_guide"], ["start", "abcdefgh12"], ["event", "view_item"]]);
    });
    it("a refusal that waits in Clarity's list stops it while the list is read: no endless loop", () => {
        const { window: w } = page(), seen: string[] = [];
        w.clarity("consentv2", {}); w.clarity("event", "later");
        // As Clarity's library does: take over, read the list, and put a waiting function back when it stops
        const list = w.clarity.q;
        w.clarity = (what: string) => {
            seen.push(what);
            if (what === "consentv2") w.clarity = (...a: any[]) => { (w.clarity.q = w.clarity.q || []).push(a); };
        };
        for (let i = 0; list.length; i++) { if (i > 20) throw new Error("endless"); w.clarity(...list.shift()); }
        expect([seen, w.clarity.q.map((x: any) => x[0])]).toEqual([["consentv2"], ["event"]]);
    });
    it("Clarity stops and starts again after a consent choice: nothing is lost", () => {
        const timers: any[] = [], { window } = page(ALL, (f) => void timers.push(f)), got: any[] = [], ours = window.ctOwn.clarity;
        window.clarity("start", start);
        takeOver(window, got);
        // What clarity.js does when it stops: a waiting function that starts it again
        window.clarity = (...a: any[]) => { (window.clarity.q = window.clarity.q || []).push(a); };
        expect(window.clarity.v).toBeUndefined();
        ours("event", "add_to_cart");
        window.clarity("start", start);
        takeOver(window, got); timers.forEach((f) => f());
        expect(got).toEqual([["start", "abcdefgh12"], ["start", "abcdefgh12"], ["event", "add_to_cart"]]);
    });
});
