import { describe, expect, it } from "vitest";
import { bodyEndHtml, type TrackingItem } from "@/lib/tracking/providers";
import { consentHtml } from "./consent";

const item = (type: string, id: string) => ({ ref: id, type, id }) as TrackingItem;
const GA = item("google_analytics", "G-ABC1234"), META = item("meta_pixel", "123456789"), TIKTOK = item("tiktok_pixel", "C0000000000000000000"), CLARITY = item("microsoft_clarity", "abcdefgh12"), GTM = item("google_tag_manager", "GTM-ABCD12");
const OWN = { ref: "c", type: "custom", placement: "head", code: "<script>x()</script>" } as TrackingItem;
const AD = { ad_storage: "denied", analytics_storage: "denied" }, YES = { ad_storage: "granted", analytics_storage: "granted" };
const TR = "https://www.facebook.com/tr/?id=123456789&ev=";

type Options = { gpc?: boolean; gtm?: boolean; items?: TrackingItem[]; session?: Record<string, string>; before?: (w: any) => void };

/** A page with only the consent script: timers run when asked, requests that pass are in `sent`. */
function page({ gpc, gtm, items = [GA, META, TIKTOK, CLARITY, GTM], session = {}, before }: Options = {}) {
    const sent: string[] = [], timers: (() => void)[] = [], on: Record<string, ((e: any) => void)[]> = {}, container = { nodeName: "SCRIPT", src: "https://www.googletagmanager.com/gtm.js?id=GTM-ABCD12" };
    class HTMLImageElement { get src() { return ""; } set src(v: string) { sent.push(v); } }
    class Navigator { globalPrivacyControl = gpc; sendBeacon(url: string) { sent.push(url); return true; } }
    class XMLHttpRequest { url = ""; open(_: string, url: string) { this.url = url; } send() { sent.push(this.url); } }
    class HTMLFormElement { constructor(public action: string) {} getAttribute() { return this.action; } submit() { sent.push(this.action); } }
    class Node { insertBefore(n: any) { sent.push(n.src); return n; } appendChild(n: any) { sent.push(n.src); return n; } }
    const document: any = { readyState: "loading", cookie: "", head: { append: (n: any) => sent.push(n.src) }, addEventListener: (k: string, f: any) => (on[k] ??= []).push(f), querySelectorAll: (q: string) => (q.includes("googletagmanager.com/gt") ? scripts : gtm ? [container] : []) };
    const scripts: any[] = [], seen: (() => void)[] = [];
    class MutationObserver { constructor(f: () => void) { seen.push(f); } observe() {} }
    const window: any = {
        MutationObserver, document, Node, HTMLImageElement, Navigator, XMLHttpRequest, HTMLFormElement, navigator: new Navigator(), location: { hostname: "shop.example.com" },
        fetch: (url: string) => { sent.push(url); return Promise.resolve("ok"); },
        sessionStorage: { getItem: (k: string) => session[k] ?? null, setItem: (k: string, v: string) => { session[k] = v; }, removeItem: (k: string) => { delete session[k]; } },
    };
    before?.(window);
    const code = /<script>([\s\S]*)<\/script>/.exec(consentHtml(items))![1];
    new Function("window", "document", "setTimeout", "navigator", code)(window, document, (f: () => void) => timers.push(f), window.navigator);
    const tick = () => { while (timers.length) timers.shift()!(); };
    const t = {
        add: (src: string) => { scripts.push({ src }); seen.forEach((f) => f()); },
        window, sent, session, tick, document,
        say: (what: string, value: object) => window.dataLayer.push(["consent", what, value]),
        read: () => { document.readyState = "interactive"; on.DOMContentLoaded?.forEach((f) => f({})); tick(); },
        container: (what = "load") => { on[what].forEach((f) => f({ target: container })); tick(); },
        got: [] as string[],
        start: (c: string) => window.ctGate(c, () => t.got.push(`${c} start`), 1),
        event: (c: string, name: string) => window.ctGate(c, () => t.got.push(`${c} ${name}`)),
        image: (v: string) => { new HTMLImageElement().src = v; },
    };
    return t;
}
const ready = (o?: Options) => { const t = page(o); for (const c of ["meta", "tiktok", "clarity"]) t.start(c); return t; };
const starts = ["meta start", "tiktok start", "clarity start"];

describe("which stores get it", () => {
    it("only with a saved ID; Google Analytics alone needs nothing but Global Privacy Control", () => {
        expect(consentHtml([item("google_search_console", "x")])).toBe("");
        expect([consentHtml([GTM]), consentHtml([OWN])].every((h) => h.startsWith("<script>"))).toBe(true);
        expect(consentHtml([META])).toMatch(/^<script>/);
        const t = page({ items: [GA] });
        expect([t.window.ctGate, t.window.dataLayer, t.window["ga-disable-G-ABC1234"]]).toEqual([undefined, undefined, undefined]);
        expect(page({ items: [GA], gpc: true }).window["ga-disable-G-ABC1234"]).toBe(true);
    });
    it("prints no comment, no unknown name and no half-closed script", () => {
        const html = consentHtml([META]);
        expect(html).not.toContain("__CFG__");
        expect(html.match(/<\/script>/g)).toHaveLength(1);
        expect(html).not.toMatch(/^\s*\/\//m);
    });
    it("every tag starts through the gate, Google Analytics not at all with Global Privacy Control", () => {
        expect(bodyEndHtml([META, TIKTOK, CLARITY]).match(/ctGate\(/g)!.length).toBe(4); // TikTok has two forms
        expect(bodyEndHtml([GA])).toContain("if(navigator.globalPrivacyControl)return;");
        expect(bodyEndHtml([GA, GTM])).toContain("if(navigator.globalPrivacyControl)return;");
    });
});

describe("nobody refused", () => {
    it("starts when the page is read; events keep their order", () => {
        const t = ready();
        t.event("meta", "a"); t.event("meta", "b");
        expect(t.got).toEqual([]);
        t.read();
        expect(t.got).toEqual(["meta start", "meta a", "meta b", "tiktok start", "clarity start"]);
        t.event("meta", "c"); t.image(TR + "PageView");
        expect([t.got.at(-1), t.sent]).toEqual(["meta c", [TR + "PageView"]]);
    });
    it("waits for Tag Manager, which may hold a refusal, also when it cannot load", () => {
        for (const what of ["load", "error"]) {
            const t = ready({ gtm: true });
            t.read();
            expect(t.got).toEqual([]);
            t.container(what);
            expect(t.got).toEqual(starts);
        }
    });
});

describe("another Clarity project in Tag Manager", () => {
    it("waits for the saved one, which would otherwise lose the page; other scripts pass", () => {
        const t = ready({ gtm: true }), node = new t.window.Node();
        node.appendChild({ nodeName: "SCRIPT", src: "https://www.clarity.ms/tag/zzzzzzzz12" }); node.appendChild({ nodeName: "SCRIPT", src: "https://example.com/chat.js" });
        t.read();
        expect(t.sent).toEqual(["https://example.com/chat.js"]);
        t.container();
        expect([t.got.at(-1), t.sent.at(-1)]).toEqual(["clarity start", "https://www.clarity.ms/tag/zzzzzzzz12"]);
    });
});

describe("refused through Google's consent command", () => {
    it("before or after the tags, as default or as update: nothing starts", () => {
        for (const what of ["default", "update"]) {
            const t = page(); t.say(what, AD); for (const c of ["meta", "tiktok", "clarity"]) t.start(c); t.read();
            const u = ready(); u.say(what, AD); u.read(); u.event("meta", "a");
            expect([t.got, u.got]).toEqual([[], []]);
        }
        const early = ready({ before: (w) => { w.dataLayer = [["consent", "default", AD]]; } });
        early.read();
        expect(early.got).toEqual([]);
    });
    it("each company follows its own permission", () => {
        const t = ready(); t.say("default", { ad_storage: "denied", analytics_storage: "granted" }); t.read();
        expect(t.got).toEqual(["clarity start"]);
        const u = ready(); u.say("default", { ad_storage: "granted", analytics_storage: "denied" }); u.read();
        expect(u.got).toEqual(["meta start", "tiktok start"]);
    });
    it("a later yes starts each once and sends what waited once, in order", () => {
        const t = ready(); t.say("default", AD); t.read(); t.event("meta", "a"); t.event("tiktok", "a");
        t.say("update", YES); t.say("update", YES); t.tick();
        expect(t.got).toEqual(["meta start", "meta a", "tiktok start", "tiktok a", "clarity start"]);
    });
    it("granted, refused, granted: nothing in between, then once", () => {
        const t = ready(); t.read(); t.got.length = 0;
        t.say("update", AD);
        t.event("meta", "a"); t.event("clarity", "a"); t.image(TR + "AddToCart"); t.image(TR + "SubscribedButtonClick"); t.image("//www.facebook.com/tr?id=1&ev=Microdata");
        t.window.navigator.sendBeacon("https://analytics.tiktok.com/api/v2/pixel", "x"); t.window.fetch("https://analytics.tiktok.com/api/v2/pixel/act");
        new t.window.HTMLFormElement("https://www.facebook.com/tr/").submit();
        const x = new t.window.XMLHttpRequest(); x.open("POST", "https://k.clarity.ms/collect"); x.send();
        new t.window.Node().appendChild({ nodeName: "SCRIPT", src: "https://connect.facebook.net/signals/config/1" });
        expect([t.got, t.sent]).toEqual([[], []]);
        t.say("update", YES); t.tick();
        expect(t.sent).toEqual([TR + "AddToCart", "https://www.facebook.com/tr/", "https://connect.facebook.net/signals/config/1", "https://analytics.tiktok.com/api/v2/pixel"]);
        expect(t.got).toEqual(["meta a", "clarity a"]);
    });
    it("closes before anyone else hears the refusal", () => {
        let sent: string[] | undefined;
        const t = ready({ before: (w) => { w.dataLayer = []; w.dataLayer.push = (c: any) => { if (c[0] !== "consent") return; const i = new w.HTMLImageElement(); i.src = TR + "X"; sent = [...t.sent]; }; } });
        t.read(); t.say("update", AD);
        expect(sent).toEqual([]);
    });
    it("Clarity stops, forgets its cookies and starts again with the events it had not uploaded", () => {
        const t = ready(), calls: any[] = []; t.read(); t.got.length = 0;
        t.window.clarity = Object.assign((...a: any[]) => { calls.push(a); t.window.clarity.v = a[0] === "start"; }, { v: true });
        const upload = () => { const x = new t.window.XMLHttpRequest(); x.open("POST", "https://k.clarity.ms/collect"); x.send(); };
        t.event("clarity", "uploaded"); upload(); t.event("clarity", "not yet");
        t.say("update", AD); upload();
        expect([calls, t.sent.length]).toEqual([[["stop"]], 1]);
        expect(t.document.cookie).toMatch(/_clsk=; Max-Age=0/);
        t.say("update", YES); t.tick();
        expect(calls.at(-1)).toEqual(["start", { projectId: "abcdefgh12" }]);
        expect(t.got).toEqual(["clarity uploaded", "clarity not yet", "clarity not yet"]);
    });
    it("Clarity that starts by itself after the refusal is stopped at its first upload, and starts again after a yes", () => {
        const t = ready(), calls: any[] = []; t.read(); t.window.clarity = () => {}; t.say("update", AD);
        t.window.clarity = Object.assign((...a: any[]) => { calls.push(a[0]); t.window.clarity.v = a[0] === "start"; }, { v: true });
        t.document.cookie = "_clck=1"; const x = new t.window.XMLHttpRequest(); x.open("POST", "https://k.clarity.ms/collect"); x.send(); t.tick();
        expect([calls, t.sent]).toEqual([["stop"], []]);
        expect(t.document.cookie).toMatch(/_clsk=; Max-Age=0/);
        t.say("update", YES); t.tick();
        expect(calls).toEqual(["stop", "start"]);
    });
    it("a refusal of this visit counts on the next page until the visitor says yes", () => {
        const session = {}, t = ready({ session }); t.read(); t.say("update", AD);
        const next = ready({ session }); next.say("default", YES); next.read();
        expect(next.got).toEqual([]);
        next.say("update", YES); next.tick();
        expect([next.got, session]).toEqual([starts, {}]);
    });
    it("a default for some countries waits until Google has worked out the country", () => {
        const t = ready(); t.say("default", { ...AD, region: ["DE"] }); t.read();
        expect(t.got).toEqual([]);
        t.window.google_tag_data = { ics: { entries: {} } }; t.container();
        expect(t.got).toEqual(starts);
    });
    it("hears a tool inside Tag Manager that tells Google directly", () => {
        const t = ready({ gtm: true }); let hear = () => {}; t.read();
        const entries: any = { ad_storage: { default: false }, analytics_storage: { default: false } };
        t.window.google_tag_data = { ics: { entries, addListener: (_: any, f: () => void) => { hear = f; } } };
        t.container();
        expect(t.got).toEqual([]);
        entries.ad_storage.update = entries.analytics_storage.update = true; hear();
        expect(t.got).toEqual(starts);
        entries.ad_storage.update = false; hear(); t.event("meta", "a"); t.image(TR + "X");
        expect([t.got, t.sent]).toEqual([starts, []]);
    });
    it("Meta's own refusal is read first, also when it was said after the page view", () => {
        const t = page(); t.start("meta");
        t.window.fbq = { queue: [["init", "1"], ["track", "x"], ["consent", "grant"], ["consent", "revoke"]] };
        t.read();
        expect(t.window.fbq.queue).toEqual([["consent", "revoke"], ["init", "1"], ["track", "x"]]);
    });
});

describe("Global Privacy Control", () => {
    it("stays a refusal for the whole page", () => {
        const t = ready({ gpc: true }); t.read(); t.event("meta", "a"); t.image(TR + "PageView"); t.say("update", YES); t.tick();
        expect([t.got, t.sent, t.window["ga-disable-G-ABC1234"]]).toEqual([[], [], true]);
    });
    it("other requests of the shop are never touched", () => {
        const t = ready({ gpc: true }); t.read();
        for (const url of ["https://admin-x.cashierthru.com/api/v1/cart", "https://www.facebook.com/sharer.php", "https://connect.facebook.net/en_US/sdk.js", "https://tiktok.com/@shop"]) t.window.fetch(url);
        expect(t.sent).toHaveLength(4);
    });
});

describe("the merchant's own tags", () => {
    const told = (t: any) => t.window.dataLayer.filter((x: any) => x.ct_consent).map((x: any) => [x.event, x.ct_consent.ads, x.ct_consent.analytics, x.ct_consent.gpc]);
    const commands = (t: any) => t.window.dataLayer.filter((x: any) => x[0] === "consent").map((x: any) => [x[1], x[2].ad_storage, x[2].analytics_storage]);

    it("hear the state once at the start and again only when it changes", () => {
        for (const items of [[GTM], [OWN], [META, GTM]]) {
            const t = page({ items });
            t.say("default", YES); t.say("update", AD); t.say("update", AD); t.say("update", { ...YES, ad_storage: "denied" });
            expect(told(t)).toEqual([[undefined, "not_denied", "not_denied", false], ["ct_consent_update", "denied", "denied", false], ["ct_consent_update", "denied", "not_denied", false]]);
        }
    });
    it("get no consent command from us and are never stopped without Global Privacy Control", () => {
        const t = page({ items: [GTM] }); t.say("default", AD); t.read(); t.image(TR + "PageView"); t.add("https://www.googletagmanager.com/gtag/js?id=G-OWN12345");
        expect([commands(t), t.sent, t.window["ga-disable-G-OWN12345"]]).toEqual([[["default", "denied", "denied"]], [TR + "PageView"], undefined]);
    });
    it("Global Privacy Control reaches them as Google's refusal, and a later granted does not undo it", () => {
        const t = page({ items: [GTM], gpc: true }); t.say("default", { ...YES, region: ["EG"], wait_for_update: 500 }); t.say("update", YES);
        expect(commands(t)).toEqual([["default", "denied", "denied"], ["default", "denied", "denied"], ["update", "denied", "denied"]]);
        expect(t.window.dataLayer.filter((x: any) => x[0] === "consent")[1][2]).toMatchObject({ region: ["EG"], wait_for_update: 500 });
        expect(told(t)).toEqual([[undefined, "denied", "denied", true]]);
    });
    it("Global Privacy Control: any Google Analytics ID is switched off, Tag Manager and Google Ads are not", () => {
        const t = page({ items: [GTM, OWN], gpc: true });
        for (const q of ["gtag/js?id=G-OWN12345", "gtag/destination?l=dataLayer&id=G-OWN2222&cx=c", "gtag/js?id=AW-123456789", "gtm.js?id=GTM-ABCD12"]) t.add("https://www.googletagmanager.com/" + q);
        expect(Object.keys(t.window).filter((k) => k.startsWith("ga-disable"))).toEqual(["ga-disable-G-OWN12345", "ga-disable-G-OWN2222"]);
    });
    it("a store without any hears nothing", () => {
        const t = page({ items: [META] }); t.say("update", AD);
        expect(told(t)).toEqual([]);
    });
});
