// Visitor numbers of the store website (Laravel docs/analytics.md, "Store websites"): the CashierThru Stores Tag
// Manager container (GA4 inside), shown to the owner in "زوار الموقع" and to the super admin for all stores.
// The server turns it on for a paying store without its own Google Analytics / Tag Manager (setting-profile `stores_tag`).
//
// - Own data layer (ctStoresLayer): the store owner's Google Analytics / Tag Manager on the same page never receives
//   these events, and the container never reads the merchant's dataLayer.
// - Every push carries the store's permanent id (ct_store): the container sends it with each GA4 event, and Laravel
//   filters every report by it, so a store only ever sees its own numbers.
// - A cookie per store (cookie_domain none): by default one cookie covers every *.cashierthru.com store and a
//   visitor of two stores would carry the first one's source into the second.
// - Every push also carries a label (ct_store_env → GA4 store_env): live, test (a QA store) or local (a developer's
//   machine or any server that is not production). Laravel's reports count only live visits for the super admin
//   and only the store's current label for its owner, so test traffic never changes the real numbers.
// - No personal data: only known store pages; the address as the kind of page (reportedPath), the referrer as its
//   origin only, products as their id (also when a product card is shown in a list: view_item_list). Checkout is measured as steps only (page view, begin_checkout, purchase with
//   the order number, total and currency): nothing typed into the order form ever goes out.
// - An order that must be paid online first is a purchase only once the payment company confirmed the money, never when
//   it is placed or when the payment page sends the customer back (online-purchase.ts).
// - A refusal is respected (consentRefused): with the browser's Global Privacy Control, or when the page already carries
//   Google's consent command saying "denied" for analytics (the merchant's own consent tool), nothing is pushed, the
//   container is never loaded, and a refusal that comes later stops every later event. No consent bar, no setting.
import { tabSource, type VisitSource } from "./source";

export interface VisitorStats {
    /** The CashierThru Stores Tag Manager container, GTM-… */
    gtm: string;
    /** tenants.id: survives a rename or a custom domain */
    store: string;
    /** Which numbers these visits belong to; only live ones are real store visits */
    env: StoreEnv;
}

export type StoreEnv = "live" | "test" | "local";
const ENVS: readonly string[] = ["live", "test", "local"];

/** The container's own data layer (its `l=` parameter): never window.dataLayer, which belongs to the merchant. */
export const LAYER = "ctStoresLayer";

/** `stores_tag` of setting-profile, or null when off or malformed. */
export function visitorStatsFrom(value: unknown): VisitorStats | null {
    const v = value as VisitorStats | null | undefined;
    return typeof v?.gtm === "string" && /^GTM-[A-Z0-9]{4,12}$/.test(v.gtm) && typeof v.store === "string" && /^[A-Za-z0-9-]{1,64}$/.test(v.store)
        // An unknown or missing label is treated as local: it can only ever drop out of the real numbers, never add to them
        ? { gtm: v.gtm, store: v.store, env: (ENVS.includes(v.env as string) ? v.env : "local") as StoreEnv }
        : null;
}

interface StoreLocals {
    visitorStats?: VisitorStats | null;
    themePreview?: boolean;
    trackingDebug?: boolean;
    indexing?: string;
    plan?: string;
}

/**
 * The page as Google gets it, or null for a page that is never reported. Only the kind of page and a product's
 * id: free text in an address (a phone number, an email) never goes out.
 */
export function reportedPath(path: string): string | null {
    const product = path.match(/^\/product\/([1-9]\d{0,6})(\/|$)/);
    if (product) return `/product/${product[1]}`;
    if (path === "/") return "/";
    if (/^\/shop\/checkout\/?$/.test(path)) return "/shop/checkout";
    // The order's own page, where paying online returns to: never its token, which is the key to the order
    if (/^\/track\/[A-Za-z0-9]{12}\/?$/.test(path)) return "/track";
    return path.match(/^\/(shop\/cart|book|reviews|helper)\/?$/) || path.match(/^\/(services)(\/|$)/)
        ? path.replace(/^\/(shop\/cart|[a-z]+).*$/, "/$1")
        : null;
}

/**
 * The store's switch: on, off, or undefined when its settings could not be read. Off in theme previews and tracking
 * debug views. A QA store is measured too, labelled test (pageVisitorStats), so it can be told apart in GA4.
 */
export function storeMeasured(locals: StoreLocals): boolean | undefined {
    if (locals.visitorStats === undefined) return undefined;
    const indexing = locals.indexing ?? "normal";
    return Boolean(locals.visitorStats) && !locals.themePreview && !locals.trackingDebug && (indexing === "normal" || indexing === "qa");
}

/** A developer's own machine: localhost, *.localhost, *.test, *.nip.io, 127.x, ::1. Always labelled local. */
export function isLocalHost(hostname: string): boolean {
    const h = hostname.toLowerCase().replace(/^\[|\]$/g, "");
    return h === "localhost" || h === "::1" || /^127\./.test(h) || /\.(localhost|test|nip\.io)$/.test(h);
}

/** The label sent with every event: the server's, made stricter (never looser) by what this page knows. */
export function storeEnv(serverEnv: StoreEnv, indexing: string | undefined, hostname: string): StoreEnv {
    if (serverEnv === "local" || isLocalHost(hostname)) return "local";
    if (serverEnv === "test" || indexing === "qa") return "test";
    return "live";
}

/**
 * What Layout.astro prints for the Google tag: null unless the store is on and the page is a known store page.
 * The cart and checkout pages are measured too (as steps; the form's contents never go out).
 */
export function pageVisitorStats(locals: StoreLocals, path: string): VisitorStats | null {
    const page = reportedPath(path);
    if (!storeMeasured(locals) || !page) return null;
    const stats = locals.visitorStats;
    return stats ? { ...stats, env: storeEnv(stats.env, locals.indexing, "") } : null;
}

/** The address and referrer Google gets: no query except the clean source of this visit. */
export function reportedPage(origin: string, path: string, source: VisitSource) {
    const q = new URLSearchParams();
    if (source.utm_source) {
        q.set("utm_source", source.utm_source);
        q.set("utm_medium", source.utm_medium ?? "link");
        if (source.utm_campaign) q.set("utm_campaign", source.utm_campaign);
    }
    const query = q.toString();
    return { page_location: origin + path + (query ? `?${query}` : ""), page_referrer: source.referrer ?? "" };
}

/** Google's consent command as it sits in a data layer: ["consent", "default" | "update", { analytics_storage, region? }]. */
type ConsentSignals = {
    /** navigator.globalPrivacyControl */
    gpc?: boolean;
    /** window.dataLayer: the merchant's page, where a consent tool speaks (arrays or `arguments` objects) */
    layer?: ArrayLike<unknown> | null;
    /** Google's own consent state (google_tag_data.ics.entries.analytics_storage), filled when a consent tool tells Google directly */
    google?: { default?: boolean; update?: boolean } | null;
    /** Types refused earlier in this tab (sessionStorage ct_refused, written by the storefront's consent script when present) */
    stored?: readonly string[];
};

/**
 * Whether the visitor refused analytics: Global Privacy Control, else the last explicit choice (Google's state first,
 * then the data layer), else a choice made earlier in this tab, else the default. A default for some countries only
 * counts as a refusal until Google, which knows the country, has worked it out. Same rules as the storefront's
 * consent script (docs/marketing-events.md, "When a visitor refused"), for analytics_storage only.
 */
export function refusedFrom(s: ConsentSignals): boolean {
    if (s.gpc) return true;
    if (typeof s.google?.update === "boolean") return !s.google.update;
    let choice: string | undefined, start: string | undefined, region = false;
    const list = s.layer ?? [];
    for (let i = 0; i < list.length; i++) {
        const c = list[i] as ArrayLike<unknown> | null;
        const v = c && c[0] === "consent" ? (c[2] as Record<string, unknown> | undefined)?.analytics_storage : undefined;
        if (v !== "denied" && v !== "granted") continue;
        if (c![1] === "update") choice = v;
        else if (c![1] === "default") {
            if (!(c![2] as Record<string, unknown>).region) start = v;
            else if (v === "denied") region = true;
        }
    }
    if (choice) return choice === "denied";
    if (typeof s.google?.default === "boolean") return !s.google.default;
    if (s.stored?.includes("analytics_storage")) return true;
    return start === "denied" || (region && !s.google);
}

/** The refusal as this page knows it now. Never throws: when unsure (unreadable state), it counts as refused. */
export function consentRefused(): boolean {
    try {
        const w = window as any;
        const nav = typeof navigator !== "undefined" ? (navigator as any) : w.navigator;
        let stored: string[] = [];
        try {
            const saved = JSON.parse(sessionStorage.getItem("ct_refused") || "[]");
            if (Array.isArray(saved)) stored = saved;
        } catch {
            // storage is off
        }
        return refusedFrom({
            gpc: Boolean(nav?.globalPrivacyControl),
            layer: Array.isArray(w.dataLayer) ? w.dataLayer : null,
            google: w.google_tag_data?.ics?.entries ? w.google_tag_data.ics.entries.analytics_storage ?? {} : null,
            stored,
        });
    } catch {
        return true;
    }
}

/** The label for this page view: also checks the address in the browser (a local build pointed at production). */
const env = (stats: VisitorStats): StoreEnv => storeEnv(stats.env, undefined, location.hostname);

/** This page's store, or null when the numbers are off or the visitor refused. */
const current = (): VisitorStats | null =>
    typeof window === "undefined" || consentRefused() ? null : ((window as any).__CT_STORE__?.visitors ?? null);

/** One message for the container (Tag Manager reads plain objects from its data layer). */
function push(message: Record<string, unknown>): void {
    const w = window as any;
    w[LAYER] = w[LAYER] || [];
    w[LAYER].push(message);
}

/** A Google tag command on the same data layer; it must be an `arguments` object. */
function gtagCommand(..._args: unknown[]): void {
    const w = window as any;
    w[LAYER] = w[LAYER] || [];
    // eslint-disable-next-line prefer-rest-params
    w[LAYER].push(arguments);
}

export type StoreEvent =
    | "view_item"
    | "view_item_list"
    | "select_item"
    | "add_to_cart"
    | "remove_from_cart"
    | "view_cart"
    | "begin_checkout"
    | "view_booking"
    | "whatsapp_click"
    | "call_click"
    | "social_click";

/** What an event is about: a product's id ("8"), or a salon's service as "s" + its id ("s91"). Never a name or free text. */
const itemRef = (id: unknown): string | undefined => (/^s?[1-9]\d{0,6}$/.test(String(id ?? "")) ? String(id) : undefined);

/**
 * The services this page is about: /services/<id>-<name> (one), or /book?service=1,2 (at most 10). Ids only, as "s<id>".
 * Laravel's "most visited services" counts them (App\Support\Analytics\VisitedProducts).
 */
export function serviceRefs(path: string, search = ""): string[] {
    const page = path.match(/^\/services\/([1-9]\d{0,6})(?:[-/]|$)/);
    const ids = page ? [page[1]] : /^\/book\/?$/.test(path) ? new URLSearchParams(search).getAll("service").flatMap((v) => v.split(",")) : [];
    return [...new Set(ids.map((id) => itemRef(`s${id}`)).filter((ref): ref is string => Boolean(ref)))].slice(0, 10);
}

/** Send one event; does nothing when the numbers are off. Never throws. */
export function trackStore(event: StoreEvent, item?: number | string | null): void {
    try {
        const stats = current();
        if (!stats) return;
        // Every per-event value is reset on every event, so a product or an order never sticks to the next event
        push({ event, ct_store: stats.store, ct_store_env: env(stats), ct_item_ref: itemRef(item), ct_transaction_id: undefined, ct_value: undefined, ct_currency: undefined });
    } catch {
        // numbers only: never in the way of the shop
    }
}

/**
 * A purchase: an order with nothing to pay online first was placed, or the payment company confirmed one that had
 * (lib/visitors/online-purchase.ts). Only the order's number, total and currency: no customer details, no products'
 * names. `sent` runs once the container handled it. False when nothing was pushed.
 */
export function trackPurchase(order: unknown, sent?: () => void): boolean {
    try {
        const stats = current();
        const o = order as { id?: unknown; total?: unknown } | null | undefined;
        const id = /^[1-9]\d{0,11}$/.test(String(o?.id ?? "")) ? String(o!.id) : undefined;
        const value = Number(o?.total);
        if (!stats || !id) return false;
        push({
            event: "purchase",
            ct_store: stats.store,
            ct_store_env: env(stats),
            ct_item_ref: undefined,
            ct_transaction_id: id,
            ct_value: Number.isFinite(value) && value >= 0 ? Math.round(value * 100) / 100 : undefined,
            ct_currency: "EGP",
            // Tag Manager's own "all tags ran" callback; never called when the container is blocked or never loads
            ...(sent ? { eventCallback: sent, eventTimeout: 3000 } : {}),
        });
        return true;
    } catch {
        // numbers only: never in the way of the shop
        return false;
    }
}

/** This page can send numbers: on for this store, a measured page, and not refused. */
export const canMeasure = (): boolean => {
    try {
        return current() !== null;
    } catch {
        return false;
    }
};

const SOCIAL = /^https?:\/\/([a-z0-9-]+\.)*(facebook\.com|fb\.com|instagram\.com|tiktok\.com|x\.com|twitter\.com|snapchat\.com|youtube\.com|linkedin\.com)(\/|$)/i;

/** Which click a tap on this link is, if any: never the link's address itself. */
export function clickEvent(href: string, currentPath: string): [StoreEvent, string?] | null {
    if (/^https:\/\/(wa\.me|api\.whatsapp\.com)\//.test(href)) return ["whatsapp_click"];
    if (/^tel:/i.test(href)) return ["call_click"];
    if (SOCIAL.test(href)) return ["social_click"];
    const product = href.match(/^(?:https?:\/\/[^/]+)?\/product\/([1-9]\d{0,6})(\/|\?|#|$)/);
    // A product picked from a list; not the product page linking to itself
    if (product && !currentPath.startsWith(`/product/${product[1]}`)) return ["select_item", product[1]];
    return null;
}

/** At most this many products are counted as shown, per page view: a long catalogue never floods Google. */
export const MAX_LIST_IMPRESSIONS = 60;

/**
 * Products shown in a list (a card on screen), counted once per product per page view: the product's id only.
 * With select_item (picked from a list) this gives "shown", "picked" and the click rate per product.
 */
export class ListImpressions {
    private readonly seen = new Set<string>();

    /** The product id to send for this link coming into view, or null (not a product in a list, already counted, or over the limit). */
    shown(href: string, currentPath: string): string | null {
        const click = clickEvent(href, currentPath);
        const id = click && click[0] === "select_item" ? click[1] ?? null : null;
        if (!id || this.seen.has(id) || this.seen.size >= MAX_LIST_IMPRESSIONS) return null;
        this.seen.add(id);
        return id;
    }
}

const PRODUCT_LINKS = "a[href*='/product/']";

/** Watch product links come into view (half visible), including cards added later (filters, more products). */
function watchListImpressions(): void {
    if (typeof IntersectionObserver === "undefined" || typeof MutationObserver === "undefined" || typeof document.querySelectorAll !== "function") return;
    const counter = new ListImpressions();
    const watched = new WeakSet<Element>();
    const io = new IntersectionObserver(
        (entries) => {
            for (const entry of entries) {
                if (!entry.isIntersecting) continue;
                io.unobserve(entry.target);
                const id = counter.shown(entry.target.getAttribute("href") ?? "", location.pathname);
                if (id) trackStore("view_item_list", id);
            }
        },
        { threshold: 0.5 },
    );
    const scan = () => {
        document.querySelectorAll(PRODUCT_LINKS).forEach((link) => {
            if (watched.has(link)) return;
            watched.add(link);
            io.observe(link);
        });
    };
    scan();
    // New cards (a filter, a category, "more"): one scan per frame at most
    let queued = false;
    new MutationObserver(() => {
        if (queued) return;
        queued = true;
        requestAnimationFrame(() => {
            queued = false;
            scan();
        });
    }).observe(document.body, { childList: true, subtree: true });
}

export function startVisitorStats(): void {
    try {
        const stats = current();
        if (!stats) return;
        const path = reportedPath(location.pathname);
        if (!path) return;

        // Before the container starts: which store, and the cleaned address (never the real one with its query).
        // The container's Google tag reads these (cookie per store host, no Google signals, no ad personalisation).
        const page = reportedPage(location.origin, path, tabSource());
        // Google's tag ignores the settings of its own "config" (tested against the live property on 2026-12-20: plain _ga
        // cookies, an automatic page view with the real address). A "set" given first is applied: cookies for this
        // store's host only (prefix ctstores), no automatic page view, no Google signals, no ad personalisation, and the
        // cleaned address on every hit. The page view is sent below as an event, with the store's id.
        gtagCommand("set", {
            cookie_prefix: "ctstores",
            cookie_domain: "none",
            send_page_view: false,
            allow_google_signals: false,
            allow_ad_personalization_signals: false,
            page_location: page.page_location,
            page_referrer: page.page_referrer,
            store: stats.store,
            store_env: env(stats),
        });
        push({ ct_store: stats.store, ct_store_env: env(stats), ct_page_location: page.page_location, ct_page_referrer: page.page_referrer });
        push({ "gtm.start": Date.now(), event: "gtm.js" });
        push({ event: "page_view", ct_store: stats.store, ct_store_env: env(stats) });

        if (path.startsWith("/product/")) trackStore("view_item", path.slice(9));
        else if (path === "/shop/cart") trackStore("view_cart");
        else if (path === "/shop/checkout") trackStore("begin_checkout");
        else if (path === "/services") for (const ref of serviceRefs(location.pathname)) trackStore("view_item", ref);
        else if (path === "/book") {
            const refs = serviceRefs(location.pathname, location.search);
            for (const ref of refs.length ? refs : [undefined]) trackStore("view_booking", ref);
        }

        document.addEventListener(
            "click",
            (e) => {
                const link = (e.target as Element | null)?.closest?.("a[href]");
                const click = link ? clickEvent(link.getAttribute("href") ?? "", location.pathname) : null;
                if (click) trackStore(click[0], click[1]);
            },
            true,
        );

        // Orders paid online: their purchase is sent once the server says the money arrived
        // (loaded only for a browser that has one: it brings the API client with it)
        try {
            if (localStorage.getItem("ct_waiting_purchases")) void import("./online-purchase").then((m) => m.sendPaidPurchases(location.pathname)).catch(() => {});
        } catch {
            // storage is off
        }

        // Products shown in lists (once per product per page view), for "shown / picked / click rate"
        try {
            watchListImpressions();
        } catch {
            // numbers only
        }

        // Google's script waits for the first touch, or 2.5 s after load, so the store opens as fast as before
        let loaded = false;
        const load = () => {
            if (loaded) return;
            loaded = true;
            // A consent tool may have spoken meanwhile: then Google's script is never loaded, and what waits in the
            // container's own data layer never leaves the page
            if (consentRefused()) {
                (window as any)[LAYER] = [];
                return;
            }
            const s = document.createElement("script");
            s.async = true;
            s.src = `https://www.googletagmanager.com/gtm.js?id=${stats.gtm}&l=${LAYER}`;
            document.head.appendChild(s);
        };
        for (const e of ["scroll", "pointerdown", "touchstart", "keydown", "mousemove"]) {
            window.addEventListener(e, load, { once: true, passive: true });
        }
        if (document.readyState === "complete") setTimeout(load, 2500);
        else window.addEventListener("load", () => setTimeout(load, 2500), { once: true });
    } catch {
        // numbers only: never in the way of the shop
    }
}
