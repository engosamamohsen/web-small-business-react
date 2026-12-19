import { replaySearch, searchCode, searchToRemember } from "./search-cookie";
import { afterEach, describe, expect, it, vi } from "vitest";
import { isPrivatePath } from "./private-pages";
import { currentSearch, openAddress, rememberSearch, restoreSearch, signInReturn } from "./current-search";
import { adChannels, isPrivatePage, needsShield, pageTags, printedQuery, shieldScript, withoutRecorders, type AdChannels } from "./shield";
import source from "./shield.client.js?raw";
import { bodyEndHtml } from "@/lib/tracking/providers";

const ALL: AdChannels = { google: true, meta: true, tiktok: true };

/** Runs the real inline script in a small stand-in for a browser page. */
function page(address: string, o: { referrer?: string; ads?: AdChannels; navType?: string; oldSafari?: 0 | 1 | 2; state?: unknown; gpc?: boolean; replayed?: string } = {}) {
    const url = new URL(address);
    const cookies: string[] = [];
    const listeners: Record<string, ((e: any) => void)[]> = {};
    class History {
        state: any = o.state ?? null;
        replaceState(state: unknown, _t: string, next?: string | null) {
            this.state = state;
            if (next !== undefined && next !== null) url.href = new URL(next, url.href).href;
        }
        pushState(state: unknown, t: string, next?: string | null) {
            History.prototype.replaceState.call(this, state, t, next);
        }
    }
    const written: string[] = [];
    const session: Record<string, string> = {};
    const replaced: string[] = [];
    const reloads: number[] = [];
    const location = {
        get href() { return url.href; }, get origin() { return url.origin; }, get search() { return url.search; }, get pathname() { return url.pathname; },
        get hostname() { return url.hostname; }, get protocol() { return url.protocol; },
        replace: (to: string) => replaced.push(to), reload: () => reloads.push(1),
    };
    // Keep the methods own to the class's prototype and free of the wrapper each test installs
    const proto = History.prototype as any;
    const plain = proto.replaceState;
    proto.pushState = function (s: unknown, t: string, u?: string | null) { return plain.call(this, s, t, u); };
    const history = new History();
    const document: any = { referrer: o.referrer ?? "", write: (h: string) => written.push(h) };
    Object.defineProperty(document, "cookie", { set: (v: string) => cookies.push(v), get: () => "" });
    const window: any = {
        location, history, History, navigator: { globalPrivacyControl: o.gpc },
        // Safari 14 and older know no "navigation" entry, only the old performance.navigation number
        performance: o.oldSafari === undefined
            ? { getEntriesByType: () => [{ type: o.navType ?? "navigate" }] }
            : { getEntriesByType: () => [], navigation: { type: o.oldSafari } },
        sessionStorage: { setItem: (k: string, v: string) => (session[k] = v), removeItem: (k: string) => void delete session[k] },
        addEventListener: (t: string, f: any) => (listeners[t] ??= []).push(f),
        removeEventListener: (t: string, f: any) => (listeners[t] = (listeners[t] ?? []).filter((x) => x !== f)),
    };
    new Function("window", "document", "setTimeout", shieldScript(o.ads ?? ALL, o.replayed))(window, document, () => 0);
    const path = () => decodeURIComponent(url.pathname + url.search + url.hash);
    /** A click on an in-page "#..." link: the browser makes a new history entry with no state. */
    const jump = (hash: string) => {
        url.hash = hash;
        history.state = null;
        for (const t of ["popstate", "hashchange"]) for (const f of [...(listeners[t] ?? [])]) f({ type: t });
    };
    /** Back or Forward to an entry of the same page. */
    const moveTo = (state: unknown, to: string) => {
        url.href = new URL(to, url.href).href;
        history.state = state;
        for (const f of [...(listeners.popstate ?? [])]) f({ type: "popstate" });
    };
    return { reloads, jump, moveTo, session, window, document, history, cookies, listeners, written, replaced, path };
}
const S = "https://moda.cashierthru.com";
/** Commands the shield gave to Google. */
const sent = (p: { window: any }): any[] => (p.window.dataLayer ?? []).map((x: any) => [...x]);

describe("private pages", () => {
    it("covers cart, checkout, orders, account, sign-in, password reset and booking", () => {
        for (const p of ["/shop/cart", "/shop/checkout", "/order/77", "/user/orders", "/auth/login", "/auth/reset-password", "/booking/abc", "/book", "/track/9", "//shop/cart", "/SHOP/cart", "/%73hop/cart"])
            expect(isPrivatePath(p), p).toBe(true);
    });
    it("leaves the public pages alone", () => {
        for (const p of ["/", "/product/5/shop", "/products/x", "/services/1-haircut", "/reviews", "/bookshelf", "/shopping", "/%zz"])
            expect(isPrivatePath(p), p).toBe(false);
    });
});

describe("the address", () => {
    it("takes out search words and everything it does not know, and keeps them for the shop", () => {
        const p = page(`${S}/?q=red+dress&email=ali@example.com&category=5-shoes&page=2#products`);
        expect(p.path()).toBe("/?category=5-shoes&page=2&find=1#products");
        expect(p.history.state.ctKept).toEqual({ q: "red dress" });
    });
    it("keeps the shop's own filters and campaign names exactly as they are", () => {
        const query = "/?category=5-%D8%A3%D8%AD%D8%B0%D9%8A%D8%A9&sub_category=7&min_price=100&sort=price_asc&utm_source=facebook&utm_campaign=eid";
        const p = page(S + query);
        expect(p.window.location.href).toBe(S + query);
        expect(p.history.state.ctKept).toEqual({});
    });
    it("refuses phones and emails hidden in an allowed parameter, also in Arabic digits or encoded twice", () => {
        for (const bad of ["01099998888", "٠١٠٩٩٩٩٨٨٨٨", "010-9999-8888", "ali%2540example.com", "ali.gmail.com"])
            expect(page(`${S}/?utm_campaign=${bad}`).path(), bad).toBe("/");
    });
    it("removes a hash that carries data", () => {
        expect(page(`${S}/#token=abc123`).path()).toBe("/");
        expect(page(`${S}/#products`).path()).toBe("/#products");
    });
    it("cleans in-page changes and drops kept words that no longer apply", () => {
        const p = page(`${S}/?q=secret`);
        p.history.pushState({}, "", "/?category=3&q=secret");
        expect(p.path()).toBe("/?category=3&find=1");
        expect(p.history.state.ctKept).toEqual({ q: "secret" });
        p.history.pushState(p.history.state, "", "/?category=4");
        expect(p.history.state.ctKept).toEqual({});
    });
    it("keeps what the app stored in the history entry", () => {
        const p = page(`${S}/`);
        p.history.pushState({ scroll: 5 }, "", "/?q=x");
        expect(p.history.state).toEqual({ scroll: 5, ctKept: { q: "x" } });
    });
    it("asks again for the same search after a reload, once", () => {
        const p = page(`${S}/?category=3`, { navType: "reload", state: { ctKept: { q: "red dress" } } });
        expect(p.replaced).toEqual([`${S}/?category=3&q=red+dress`]);
        expect(p.written.join()).toContain("plaintext");
        expect(page(`${S}/?q=red`, { navType: "reload", state: { ctKept: { q: "red" } } }).replaced).toEqual([]);
    });
});

describe("what the server prints", () => {
    const meta = { ref: "a", type: "meta_pixel", id: "123456789" }, clarity = { ref: "b", type: "microsoft_clarity", id: "abcdefgh12" };
    const at = (path: string, tracking: any[] = [meta], isPrerendered = false) => ({ url: new URL(S + path), locals: { tracking }, isPrerendered });
    it("puts the shield only on pages that carry a tag", () => {
        expect(needsShield(at("/"))).toBe(true);
        expect(needsShield(at("/shop/cart"))).toBe(false);
        expect(needsShield(at("/", []))).toBe(false);
        expect(needsShield(at("/", [{ ref: "g", type: "google_search_console", id: "abcDEF123_-abcDEF123_-xyz" }]))).toBe(false);
        expect(pageTags(at("/404", [meta], true))).toEqual([]);
    });
    it("prints only the shop's own parameters on pages with tags, and the plain query elsewhere", () => {
        const q = "/?page=2&q=red&email=ali@example.com&gclid=Cj0KCQiAabc";
        expect(printedQuery(at(q))).toBe("?page=2&q=red");
        expect(printedQuery(at("/?gclid=Cj0KCQiAabc"))).toBe("");
        expect(printedQuery(at(q, []))).toBe("?page=2&q=red&email=ali@example.com&gclid=Cj0KCQiAabc");
    });
    it("knows the same parameter names on both sides", () => {
        const names = [...source.match(/var SAFE = \{(.*)\};/)![1].matchAll(/([a-z_]+): \[/g)].map((m) => m[1]);
        const all = new URLSearchParams(names.concat("q").map((n) => [n, "1"]));
        for (const k of ["utm_source", "utm_medium", "utm_campaign", "utm_content", "utm_term", "utm_id", "gad_campaignid", "find"]) { expect(names).toContain(k); all.delete(k); }
        expect(new URLSearchParams(printedQuery(at(`/?${all}&other=1&utm_campaign=x`))).toString()).toBe(all.toString());
        expect(names.length).toBeGreaterThan(10);
    });
    it("does not load a screen recorder on a search page", () => {
        const pasted = { ref: "c", type: "custom", code: "<script src=https://www.clarity.ms/tag/x></script>" };
        expect(withoutRecorders([meta, clarity, pasted], at("/?q=red").url)).toEqual([meta]);
        expect(withoutRecorders([meta, clarity, pasted], at("/?page=2").url)).toEqual([meta, clarity, pasted]);
    });
});

describe("the previous page", () => {
    const from = (referrer: string) => page(`${S}/`, { referrer }).document.referrer;
    it("names other sites by domain only", () => expect(from("https://mail.example.org/a?user=ali")).toBe("https://mail.example.org/"));
    it("never names our private pages", () => {
        expect(from(`${S}/auth/reset-password?email=a@b.co&otp=482913`)).toBe(`${S}/`);
        expect(from(`${S}/booking/privatekey`)).toBe(`${S}/`);
    });
    it("cleans our public pages", () => expect(from(`${S}/?q=secret&page=2`)).toBe(`${S}/?page=2&find=1`));
    it("stays empty for a direct visit", () => expect(from("")).toBe(""));
});

describe("ad click numbers", () => {
    const IDS = "gclid=Cj0KCQiAabc_1-2&gbraid=0AAAAAGbraid1&wbraid=ClWbraid0001&fbclid=IwAR0abcdefgh&ttclid=EAIaTtclid001";
    it("leave the address and go only to the company that made them", () => {
        const p = page(`${S}/?utm_source=ads&${IDS}&msclkid=abcdef123456`);
        expect(p.path()).toBe("/?utm_source=ads");
        const names = p.cookies.map((c) => c.split("=")[0]);
        expect(names).toEqual(["_gcl_aw", "_gcl_gb", "_gcl_ag", "_fbc", "ttclid"]);
        expect(p.cookies[0]).toMatch(/^_gcl_aw=GCL\.\d{10}\.Cj0KCQiAabc_1-2; Max-Age=7776000; Path=\/; SameSite=Lax; Secure$/);
        expect(p.cookies[1]).toMatch(/^_gcl_gb=GCL\.\d{10}\.ClWbraid0001;/);
        expect(p.cookies[2]).toMatch(/^_gcl_ag=2\.1\.k0AAAAAGbraid1\$i\d{10};/);
        expect(p.cookies[3]).toMatch(/^_fbc=fb\.2\.\d{13}\.IwAR0abcdefgh;/);
        expect(p.cookies[4]).toMatch(/^ttclid=EAIaTtclid001\.\d{13};/);
        expect(JSON.parse(p.session.tt_adInfo).callback).toMatch(/^EAIaTtclid001\.\d{13}$/);
        expect(sent(p)).toEqual([["set", { page_location: `${S}/?utm_source=ads&gclid=Cj0KCQiAabc_1-2&gbraid=0AAAAAGbraid1&wbraid=ClWbraid0001` }]]);
    });
    it("are dropped when the store has no tag of that company", () => {
        const p = page(`${S}/?${IDS}`, { ads: { google: false, meta: true, tiktok: false } });
        expect(p.cookies.map((c) => c.split("=")[0])).toEqual(["_fbc"]);
        expect(p.session).toEqual({});
        expect(sent(p)).toEqual([]);
    });
    it("refuse a phone, an email or cookie tricks in their place", () => {
        for (const bad of ["01099998888", "ali@example.com", "abcdefghijk;Domain=x", "short"])
            expect(page(`${S}/?gclid=${encodeURIComponent(bad)}&fbclid=${encodeURIComponent(bad)}`).cookies, bad).toEqual([]);
    });
    it("finds which companies a store uses, also in pasted code and Tag Manager", () => {
        const code = (c: string) => [{ ref: "c", type: "custom", code: c }];
        expect(adChannels([{ ref: "a", type: "meta_pixel", id: "1" }])).toEqual({ google: false, meta: true, tiktok: false });
        expect(adChannels([{ ref: "a", type: "google_tag_manager", id: "GTM-ABCD" }])).toEqual(ALL);
        expect(adChannels(code("<script>(function(w){})(window,'GTM-ABCD12')</script>"))).toEqual(ALL);
        expect(adChannels(code("<script>fbq('init','1')</script>"))).toEqual({ google: false, meta: true, tiktok: false });
        expect(adChannels(code("<script>ttq.load('C1')</script>"))).toEqual({ google: false, meta: false, tiktok: true });
        expect(adChannels(code("<div>chat</div>"))).toEqual({ google: false, meta: false, tiktok: false });
    });
});

describe("clicked links", () => {
    function click(href: string, seen: (shown: string) => void) {
        const p = page(`${S}/`);
        let now = href;
        const a = { getAttribute: () => now, setAttribute: (_: string, v: string) => (now = v) };
        const e: any = { type: "click", target: { closest: () => a }, stopPropagation() {}, stopImmediatePropagation() {} };
        const [guard, ...rest] = p.listeners.click;
        guard(e);
        seen(now); // what a tag listening on the page reads
        for (const f of [...p.listeners.click].filter((x) => x !== guard).concat(rest)) f(e);
        return now;
    }
    it("hide the WhatsApp, phone and search address from tags and give the real one back", () => {
        for (const [href, shown] of [["https://wa.me/201011112222?text=hi", "https://wa.me/"], ["https://api.whatsapp.com/send?phone=201011112222&text=hi", "https://api.whatsapp.com/send"], ["HTTPS://m.me/ali.store", "https://m.me/"], ["tel:01011112222", "tel:"], ["mailto:ali@example.com?subject=x", "mailto:"], ["sms:01011112222", "sms:"],
            ["whatsapp://send?phone=201011112222", "whatsapp://send"], ["/?q=secret&page=2", "/?page=2&find=1"], ["/product/5", "/product/5"], ["https://instagram.com/x", "https://instagram.com/x"]])
            expect(click(href, (s) => expect(s).toBe(shown))).toBe(href);
    });
});

describe("M6: campaign details", () => {
    it("stay when they hold no personal data", () => {
        for (const q of ["utm_content=video1", "utm_term=%D9%83%D8%B9%D9%83", "utm_id=120210123456780123", "gad_campaignid=20123456789", "gad_campaignid=1012345678", "utm_source=fb&utm_medium=cpc&utm_campaign=eid&utm_content=a&utm_term=b&utm_id=5"])
            expect(page(`${S}/?${q}`).window.location.search, q).toBe(`?${q}`);
    });
    it("go when they hold a phone, an email or something else", () => {
        for (const q of ["utm_content=01099998888", "utm_term=ali@example.com", "utm_id=201099998888", "gad_campaignid=201099998888", "gad_campaignid=966501234567", "gad_campaignid=ali", "gad_campaignid=01099998888", "find=ali"])
            expect(page(`${S}/?${q}`).path(), q).toBe("/");
    });
});

describe("consent for ad click numbers", () => {
    const IDS = "gclid=Cj0KCQiAabc_1-2&fbclid=IwAR0abcdefgh&ttclid=EAIaTtclid001";
    const consent = (p: ReturnType<typeof page>, how: string, o: object) => p.window.dataLayer.push(["consent", how, o]);
    it("the browser's Global Privacy Control: nothing is stored or handed over", () => {
        const p = page(`${S}/?${IDS}&utm_source=x`, { gpc: true });
        expect([p.cookies, p.session, sent(p), p.path()]).toEqual([[], {}, [], "/?utm_source=x"]);
    });
    it("the merchant's consent tool says no: taken back at once, and given when the visitor agrees", () => {
        const p = page(`${S}/?${IDS}`);
        consent(p, "default", { ad_storage: "denied" });
        expect(p.cookies.slice(3).map((c) => c.split(";").slice(0, 2).join())).toEqual(["_gcl_aw=, Max-Age=0", "_fbc=, Max-Age=0", "ttclid=, Max-Age=0"]);
        expect(p.session).toEqual({});
        expect(sent(p).at(-2)).toEqual(["set", { page_location: `${S}/` }]);
        consent(p, "update", { ad_storage: "granted" });
        expect(p.cookies.slice(6).map((c) => c.split("=")[0])).toEqual(["_gcl_aw", "_fbc", "ttclid"]);
        expect(p.cookies[6]).toMatch(/Max-Age=7776000/);
        expect(sent(p).at(-2)[1].page_location).toContain("gclid=");
    });
    it("consent withdrawn on a later page removes what the landing page stored; a default alone does not", () => {
        const p = page(`${S}/?page=2`);
        consent(p, "default", { ad_storage: "denied" });
        expect(p.cookies).toEqual([]);
        consent(p, "update", { ad_storage: "denied" });
        expect(p.cookies.map((c) => c.split(";").slice(0, 2).join())).toEqual(["_gcl_aw", "_gcl_gb", "_gcl_ag", "_fbc", "ttclid"].map((n) => `${n}=, Max-Age=0`));
    });
    it("a rule for other countries only, or about something else, changes nothing", () => {
        const p = page(`${S}/?${IDS}`);
        consent(p, "default", { ad_storage: "denied", region: ["DE"] });
        consent(p, "default", { analytics_storage: "denied" });
        expect(p.cookies).toHaveLength(3);
    });
    it("the next in-page address is told to Google without the click number", () => {
        const p = page(`${S}/?${IDS}`);
        p.history.pushState({}, "", "/?category=3&email=ali@example.com");
        expect(sent(p).at(-1)).toEqual(["set", { page_location: `${S}/?category=3` }]);
    });
});

describe("a search page is drawn once on Reload and Back", () => {
    const state = { ctKept: { q: "red dress", min_price: "5" } };
    const at = (u: string) => new URL(S + u);
    it("the server takes the words from its cookie only for the marked address", () => {
        expect(searchToRemember(at("/?q=red"))).toBe("red");
        expect(searchToRemember(at("/products/5?q=red"))).toBe("red");
        for (const u of ["/", "/auth/login?q=x", `/?q=${"x".repeat(201)}`]) expect(searchToRemember(at(u)), u).toBeNull();
        expect(replaySearch(at("/?find=1"), "red")).toBe("red");
        for (const [u, c] of [["/", "red"], ["/?find=1", undefined], ["/?find=1&q=blue", "red"], ["/shop/cart?find=1", "red"], ["/?find=2", "red"]] as const) expect(replaySearch(at(u), c), u).toBeNull();
    });
    it("same words: the page goes on and the shop still has them", () => {
        const p = page(`${S}/?min_price=5&find=1`, { navType: "reload", state: { ctKept: { q: "red dress" } }, replayed: "red dress" });
        expect([p.replaced, p.written, p.path()]).toEqual([[], [], "/?min_price=5&find=1"]);
        expect(p.history.state.ctKept).toEqual({ q: "red dress" });
    });
    it("other words since: asks for this step's own words, once", () => {
        const p = page(`${S}/?find=1`, { navType: "back_forward", state, replayed: "blue" });
        expect(p.replaced).toEqual([`${S}/?q=red+dress&min_price=5`]);
        expect(p.written.join()).toContain("plaintext");
    });
    it("another hidden filter does not cost the search words", () => {
        const p = page(`${S}/?find=1`, { navType: "reload", state: { ctKept: { q: "red", min_price: "10.555" } }, replayed: "red" });
        expect(p.replaced).toEqual([`${S}/?q=red&min_price=10.555`]);
    });
    it("a copied link shows the plain page, never this browser's last search", () => {
        expect(page(`${S}/?page=2&find=1`, { replayed: "red" }).replaced).toEqual([`${S}/?page=2`]);
        expect(page(`${S}/?page=2&find=1`).replaced).toEqual([]);
    });
    it("the words never reach the printed page", () => {
        expect(shieldScript(ALL, "secretword")).not.toContain("secretword");
        expect(shieldScript(ALL, "secretword")).toContain(searchCode("secretword"));
    });
    it("the mark is not a filter for the shop", () => {
        for (const [search, kept, out] of [["?find=1", { q: "red" }, "?q=red"], ["?page=2&find=1", undefined, "?page=2"], ["?find=1&page=2", undefined, "?page=2"], ["?find=1", undefined, ""]] as const) {
            vi.stubGlobal("window", { location: { search }, history: { state: kept ? { ctKept: kept } : null } });
            expect(currentSearch()).toBe(out);
        }
        vi.unstubAllGlobals();
    });
});

describe("the printed script", () => {
    it("is valid, has no comments left and cannot close its own tag", () => {
        const js = shieldScript(ALL);
        expect(() => new Function(js)).not.toThrow();
        expect(js).not.toMatch(/<\/script|^\s*\/\/|__CFG__/m);
    });
});

describe("currentSearch", () => {
    afterEach(() => vi.unstubAllGlobals());
    it("is the plain address without the shield", () => {
        vi.stubGlobal("window", { location: { search: "?a=1&q=x%20y" } });
        expect(currentSearch()).toBe("?a=1&q=x%20y");
    });
    it("adds back the words kept in the history entry", () => {
        vi.stubGlobal("window", { location: { search: "?page=2" }, history: { state: { ctKept: { q: "red dress", page: "9" } } } });
        expect(new URLSearchParams(currentSearch()).get("q")).toBe("red dress");
        expect(new URLSearchParams(currentSearch()).get("page")).toBe("2");
    });
});

describe("M1: Google Analytics tag", () => {
    it("is Google's plain code: one page view, the click number comes from the shield's command before it", () => {
        const js = [...bodyEndHtml([{ ref: "a", type: "google_analytics", id: "G-ABC1234" }]).matchAll(/<script>(.*?)<\/script>/g)].map((m) => m[1]).join(";");
        const window: any = {};
        const run = new Function("window", "document", "navigator", `var dataLayer=window.dataLayer=[];${js};return dataLayer;`), loaded: string[] = [];
        const document = { createElement: () => ({}), head: { append: (x: any) => loaded.push(x.src) } };
        const layer = run(window, document, {}).map((x: any) => [...x]);
        expect(layer.slice(1)).toEqual([["config", "G-ABC1234"]]);
        expect(js).not.toMatch(/send_page_view|page_view|ctGaUrl/);
        // Global Privacy Control: the script is not loaded and nothing is configured
        expect([run({}, document, { globalPrivacyControl: true }), loaded]).toEqual([[], ["https://www.googletagmanager.com/gtag/js?id=G-ABC1234"]]);
    });
});

// Found by the independent review of 2026-12-17 (docs/storefront-privacy-fix-plan.md section 8 in the Laravel repo)
describe("R1: leaving a search whose words are hidden", () => {
    const open = (search: string, target: string, ctKept?: Record<string, string>) => {
        const steps: string[] = [];
        const location = { pathname: "/", search, set href(to: string) { steps.push(`visit ${to}`); }, reload: () => steps.push("reload") };
        vi.stubGlobal("window", { location, history: { state: ctKept ? { ctKept } : null, pushState: (_s: unknown, _t: string, to: string) => steps.push(`address ${to}`) } });
        openAddress(target);
        return steps;
    };
    afterEach(() => vi.unstubAllGlobals());
    it("loads the page again when the address bar already shows the target", () => {
        expect(open("", "/#products", { q: "red" })).toEqual(["address /#products", "reload"]);
        expect(open("?category=5-%D8%A3", "/?category=5-أ#products", { q: "red" })).toEqual(["address /?category=5-أ#products", "reload"]);
    });
    it("is an ordinary visit for every other address, and when nothing is hidden", () => {
        expect(open("", "/?q=blue#products", { q: "red" })).toEqual(["visit /?q=blue#products"]);
        expect(open("", "/#products", {})).toEqual(["visit /#products"]);
        expect(open("", "/#products")).toEqual(["visit /#products"]);
    });
    it("Back to the search loads it again", () => {
        const p = page(`${S}/`);
        p.moveTo({ ctKept: { q: "red" } }, "/?find=1");
        expect(p.replaced).toEqual([`${S}/?q=red`]);
        const away = page(`${S}/?q=red`);
        away.moveTo({ ctKept: {} }, "/");
        expect(away.reloads).toHaveLength(1);
        const same = page(`${S}/?q=red&category=3`);
        same.moveTo({ ctKept: { q: "red" } }, "/");
        expect(same.reloads).toHaveLength(0);
    });
});

describe("R2: private addresses behind another page", () => {
    const meta = { ref: "a", type: "meta_pixel", id: "123456789" };
    // The middleware shows /store-unavailable in place of the page: the address bar still has the private path
    const shown = (from: string, to = "/store-unavailable") => ({ url: new URL(S + to), originPathname: from, locals: { tracking: [meta] }, isPrerendered: false });
    it("carry no tag and no shield", () => {
        for (const path of ["/booking/privatekey", "/order/77123", "/%6Frder/77123", "/shop/cart", "/auth/reset-password"]) {
            expect(pageTags(shown(path)), path).toEqual([]);
            expect(needsShield(shown(path)), path).toBe(false);
            expect(isPrivatePage(shown(path)), path).toBe(true);
        }
    });
    it("public pages of an expired store stay as they were", () => {
        expect(pageTags(shown("/"))).toEqual([meta]);
        expect(needsShield(shown("/product/5-x"))).toBe(true);
    });
});

describe("R3: in-page # links on a search", () => {
    it("keep the search", () => {
        const p = page(`${S}/?q=red&page=2`);
        p.jump("products");
        expect(p.history.state?.ctKept).toEqual({ q: "red" });
        expect(p.path()).toBe("/?page=2&find=1#products");
    });
    it("do not give a search to a page that had none", () => {
        const p = page(`${S}/`);
        const home = p.history.state;
        p.history.pushState({}, "", "/?q=red");
        p.moveTo(home, "/");
        expect(p.history.state?.ctKept?.q).toBeUndefined();
        p.jump("products");
        expect(p.history.state?.ctKept?.q).toBeUndefined();
    });
    it("a tag that rewrites the same address does not lose it either", () => {
        const p = page(`${S}/?q=red`);
        p.history.replaceState(p.history.state, "", p.window.location.href);
        expect(p.history.state.ctKept).toEqual({ q: "red" });
    });
    it("nor does a tag that stores its own state without an address", () => {
        const p = page(`${S}/?q=red`);
        p.history.replaceState({ tag: 1 }, "");
        expect(p.history.state).toEqual({ tag: 1, ctKept: { q: "red" } });
        p.jump("products");
        expect(p.history.state.ctKept).toEqual({ q: "red" });
        expect(p.reloads).toHaveLength(0);
    });
});

describe("R4: numbers that are not phones", () => {
    it("stay: years, prices and numeric campaigns", () => {
        for (const query of ["category=12-%D9%84%D8%A7%D8%A8-2024-2025", "category=45-500-1500", "category=123-2025", "category=12-2024-2025", "category=12345678", "sub_category=7-2024-2025",
            "utm_campaign=20251217", "utm_campaign=eid_2025-12-17", "utm_campaign=120210123456780123", "utm_campaign=21234567890", "utm_campaign=ramadan-2024-2025"])
            expect(page(`${S}/?${query}`).window.location.search, query).toBe(`?${query}`);
    });
    it("real phones, national numbers and emails still go", () => {
        for (const bad of ["01099998888", "1099998888", "201099998888", "+201099998888", "00201099998888", "010-9999-8888", "(010) 9999 8888", "0.1.0.9.9.9.9.8.8.8.8", "٠١٠٩٩٩٩٨٨٨٨", "۰۱۰۹۹۹۹۸۸۸۸",
            "eid-2025-01099998888", "eid-2025-010-9999-8888", "call01099998888now", "0501234567", "966501234567", "+971501234567", "0225551234", "96551234567", "249912345678", "29001011234567", "ali@example.com", "ali.gmail.com"])
            for (const key of ["utm_campaign", "utm_source"])
                expect(page(`${S}/?${key}=${encodeURIComponent(bad)}`).path(), bad).toBe("/");
        expect(page(`${S}/?category=12-01099998888`).path()).toBe("/");
    });
    it("a reload brings back any shop parameter that had to leave the address", () => {
        const p = page(`${S}/?sort=name`, { navType: "reload", state: { ctKept: { min_price: "99.999" } } });
        expect(p.replaced).toEqual([`${S}/?sort=name&min_price=99.999`]);
    });
    it("a campaign value that was refused is not kept anywhere", () => {
        expect(JSON.stringify(page(`${S}/?utm_campaign=ali@example.com`).history.state ?? {})).not.toContain("ali");
    });
});

describe("R5: social sign-in on a search page", () => {
    const store = () => {
        const kept: Record<string, string> = {};
        return { getItem: (k: string) => kept[k] ?? null, setItem: (k: string, v: string) => void (kept[k] = v), removeItem: (k: string) => void delete kept[k], kept };
    };
    afterEach(() => vi.unstubAllGlobals());
    it("the link names the cleaned address only, and the customer still returns to the search", () => {
        const sessionStorage = store();
        vi.stubGlobal("window", { location: { pathname: "/", search: "?page=2" }, history: { state: { ctKept: { q: "secret" } } }, sessionStorage });
        expect(signInReturn()).toBe("/?page=2");
        rememberSearch(1000);
        expect(restoreSearch("/?page=2", 2000)).toBe("/?page=2&q=secret");
        expect(sessionStorage.kept).toEqual({});
        expect(restoreSearch("/?page=2", 2000)).toBe("/?page=2");
    });
    it("an old or foreign note is ignored", () => {
        const sessionStorage = store();
        vi.stubGlobal("window", { location: { pathname: "/", search: "" }, history: { state: { ctKept: { q: "secret" } } }, sessionStorage });
        rememberSearch(1000);
        expect(restoreSearch("/product/5", 2000)).toBe("/product/5");
        rememberSearch(1000);
        expect(restoreSearch("/", 1000 + 31 * 60_000)).toBe("/");
        sessionStorage.setItem("ct_return", "{broken");
        expect(restoreSearch("/", 2000)).toBe("/");
    });
    it("without the shield the link is the same as before, and nothing is stored", () => {
        const sessionStorage = store();
        vi.stubGlobal("window", { location: { pathname: "/", search: "?q=red" }, history: { state: null }, sessionStorage });
        expect(signInReturn()).toBe("/?q=red");
        rememberSearch(1000);
        expect(sessionStorage.kept).toEqual({});
    });
});

describe("R6: Safari 14 and older", () => {
    const state = { ctKept: { q: "red dress" } };
    it("reload and Back ask for the same search again", () => {
        for (const oldSafari of [1, 2] as const) expect(page(`${S}/?category=3`, { oldSafari, state }).replaced).toEqual([`${S}/?category=3&q=red+dress`]);
    });
    it("a normal visit does not", () => expect(page(`${S}/`, { oldSafari: 0, state }).replaced).toEqual([]));
    it("the script uses no syntax that older browsers lack", () => {
        expect(shieldScript(ALL)).not.toMatch(/\(\?<[=!]|\\p\{|\?\.[a-z(]|\?\?|=>|`|\.at\(|replaceAll|\bconst\b|\blet\b/);
    });
});

describe("R7: visits from phone apps", () => {
    const from = (referrer: string) => page(`${S}/`, { referrer }).document.referrer;
    it("keep the app's name and nothing else", () => {
        expect(from("android-app://com.google.android.gm/")).toBe("android-app://com.google.android.gm/");
        expect(from("android-app://com.google.android.googlequicksearchbox/https/www.google.com/search?q=secret")).toBe("android-app://com.google.android.googlequicksearchbox/");
        expect(from("ios-app://544007664/youtube/watch?user=ali@example.com")).toBe("ios-app://544007664/");
    });
    it("anything else without a site name gives nothing", () => {
        for (const odd of ["data:text/html,secret", "file:///C:/ali/secret.html", "intent://secret", "android-app://ali@example.com/", "android-app://01099998888/"]) expect(from(odd), odd).toBe("");
    });
});
