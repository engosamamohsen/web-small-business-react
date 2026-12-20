import { describe, expect, it } from "vitest";
import { adChannels } from "@/lib/privacy/shield";
import { bodyEndHtml, type TrackingItem } from "@/lib/tracking/providers";
import { googleChannel } from "./one-sender";
import { eventSettings, headEventsHtml, pageEventsHtml } from "./page-events";
import { STORE_VISITOR } from "./store-visitor";

const item = (type: string, id: string) => ({ ref: id, type, id }) as TrackingItem;
const code = (c: string) => ({ ref: "p", type: "custom", placement: "head", code: c }) as TrackingItem;
const GA = item("google_analytics", "G-ABC1234"), GA2 = item("google_analytics", "G-XYZ9876"), META = item("meta_pixel", "123456789"), GTM = item("google_tag_manager", "GTM-ABCD12");
const OWN_TAG = code("<script src='https://www.googletagmanager.com/gtag/js?id=G-MERCHANT1'></script><script>function gtag(){dataLayer.push(arguments)}gtag('js',new Date());gtag('config','G-MERCHANT1')</script>");
const js = (html: string) => [...html.matchAll(/<script>([\s\S]*?)<\/script>/g)].map((m) => m[1]).join(";\n");

/** Runs the printed Google Analytics code with these cookies and returns what each channel was told. */
function run(items: TrackingItem[], platformHost: boolean, cookie = "", gpc = false) {
    const window: any = {}, document = { cookie, createElement: () => ({}), head: { append: () => {} }, getElementsByTagName: () => [{ parentNode: { insertBefore: () => {} } }] };
    new Function("window", "document", "navigator", `var dataLayer=window.dataLayer=[];${js(bodyEndHtml(items, platformHost))}`)(window, document, { globalPrivacyControl: gpc });
    const told = (l: any) => (l ?? []).filter((x: any) => x[0]).map((x: any) => [...x]);
    return { own: told(window.ctLayer), shared: told(window.dataLayer), window };
}
const visitor = (told: any[]) => told.find((c) => c[0] === "set")?.[1];
const names = (told: any[]) => told.map((c) => c[0]);

describe("a store on a platform address", () => {
    it("gets its own visitor number, told before Google's tag starts", () => {
        const { shared } = run([GA], true);
        expect(names(shared)).toEqual(["set", "js", "config"]);
        expect(visitor(shared)).toMatchObject({ cookie_domain: "none", cookie_prefix: "ct" });
        expect(visitor(shared).client_id).toMatch(/^[1-9]\d{0,9}\.\d{10}$/);
        expect(names(run([GA, GTM], true).own)).toEqual(["set", "js", "config"]);
    });
    it("keeps the number of an earlier visit and never takes the shared one", () => {
        const shared = "_ga=GA1.1.555555555.1790000000";
        expect(visitor(run([GA], true, `${shared}; ct_ga=GA1.1.123456.1795000000; x=1`).shared).client_id).toBe("123456.1795000000");
        expect(visitor(run([GA], true, `${shared}; ct_ga_ABC1234=GS2.1.s1`).shared).client_id).not.toContain("555555555");
    });
    it("leaves a cookie it cannot read to Google's tag instead of inventing a number on every page", () => {
        for (const odd of ["ct_ga=GA2.x.1.2.3", "ct_ga="]) expect(visitor(run([GA], true, odd).shared)).toEqual({ cookie_domain: "none", cookie_prefix: "ct" });
    });
    it("two saved IDs of one store share the store's number", () => {
        const { shared } = run([GA, GA2], true), ids = shared.filter((c: any) => c[0] === "set").map((c: any) => c[1].client_id);
        expect(ids).toHaveLength(2);
        expect(new Set(ids).size).toBe(1);
    });
    it("tells Google nothing with Global Privacy Control", () => {
        const { own, shared, window } = run([GA, GTM], true, "", true);
        expect([own, shared.filter((c: any) => c[0] !== "consent"), window.ctVisitor]).toEqual([[], [], undefined]);
    });
});

describe("the merchant's own Google tags", () => {
    it("are never told our settings", () => {
        for (const items of [[GA, GTM], [GA, OWN_TAG], [GA, OWN_TAG, GTM]]) {
            expect(visitor(run(items, true).shared)).toBeUndefined();
            expect(visitor(run(items, true).own)).toBeTruthy();
        }
    });
    it("pasted Google code: every part of the page uses our own channel, and consent commands reach it", () => {
        const items = [GA, META, OWN_TAG];
        expect(googleChannel(items, true)).toBe("ctLayer");
        expect(bodyEndHtml(items, true)).toContain("id=G-ABC1234&l=ctLayer");
        expect(eventSettings(items, true)).toMatchObject({ channel: "ctLayer", layer: false, own: { ga: [] } });
        expect(pageEventsHtml(items, "", true)).toContain('"channel":"ctLayer"');
        expect(adChannels(items, true).ownChannel).toBe(true);
        const head = headEventsHtml(items, true);
        expect(head).toContain('"ga":["G-ABC1234"],"meta":[],"tiktok":[],"clarity":[]'); // the other companies' tags work as before
        const window: any = { Node: class { insertBefore() {} appendChild() {} }, dataLayer: [["consent", "default", { analytics_storage: "denied" }]] };
        new Function("window", js(head).slice(js(head).lastIndexOf("(function (w, cfg)")))(window);
        window.dataLayer.push(["consent", "update", { analytics_storage: "granted" }], ["event", "theirs"]);
        expect(window.ctLayer.map((c: any) => c[1])).toEqual(["default", "update"]);
    });
    it("pasted code that uses our tag or our ID keeps the shared channel and the shared number", () => {
        const loads = code("<script src='https://www.googletagmanager.com/gtag/js?id=G-ABC1234'></script>");
        for (const items of [[GA, loads], [GA, GTM, code("<script>gtag('event','x')</script>")]]) {
            expect(googleChannel(items, true)).toBe("dataLayer");
            expect(visitor(run(items, true).shared)).toBeUndefined();
        }
        // It only calls our tag and no other Google tag is there: the store's own number is safe
        expect(visitor(run([GA, code("<script>gtag('event','x')</script>")], true).shared)).toBeTruthy();
    });
});

describe("a store on its own domain, or a local address", () => {
    it("prints exactly what it printed before", () => {
        for (const items of [[GA], [GA, GTM], [GA, META, OWN_TAG], [GA, GA2]]) {
            expect(bodyEndHtml(items, false)).toBe(bodyEndHtml(items));
            expect(bodyEndHtml(items)).not.toMatch(/ctVisitor|cookie_prefix/);
            expect(headEventsHtml(items, false)).toBe(headEventsHtml(items));
        }
        expect(googleChannel([GA, OWN_TAG])).toBe("dataLayer");
        expect(headEventsHtml([GA, OWN_TAG])).not.toContain("ctLayer");
    });
    it("a platform store without Google Analytics changes in nothing", () => {
        for (const items of [[META], [META, GTM], [META, OWN_TAG], [GTM]]) {
            expect(bodyEndHtml(items, true)).toBe(bodyEndHtml(items));
            expect(headEventsHtml(items, true)).toBe(headEventsHtml(items));
        }
    });
});

it("the command is safe inside a script tag", () => expect(STORE_VISITOR).not.toMatch(/<|\n/));
