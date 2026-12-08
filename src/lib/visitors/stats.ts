// Visitor numbers of the store website (Laravel docs/website-visitors-plan.md, step 2B): CashierThru's own GA4
// property, shown to the owner in "زوار الموقع". The server turns it on per store (setting-profile `visitor_stats`).
//
// - Own data layer, own function and send_to: the store owner's Google Analytics / Tag Manager on the same page
//   never receives these events.
// - A cookie per store (cookie_domain none): by default one cookie covers every *.cashierthru.com store and a
//   visitor of two stores would carry the first one's source into the second.
// - No personal data: only known public pages, never the checkout; the address as the kind of page (reportedPath),
//   the referrer as its origin only, products as their id.
import { tabSource, type VisitSource } from "./source";

export interface VisitorStats {
    /** GA4 measurement id, G-… */
    id: string;
    /** tenants.id: survives a rename or a custom domain */
    store: string;
}

const LAYER = "ctVisitors";

/** `visitor_stats` of setting-profile, or null when off or malformed. */
export function visitorStatsFrom(value: unknown): VisitorStats | null {
    const v = value as VisitorStats | null | undefined;
    return typeof v?.id === "string" && /^G-[A-Z0-9]{4,20}$/.test(v.id) && typeof v.store === "string" && /^[A-Za-z0-9-]{1,64}$/.test(v.store)
        ? { id: v.id, store: v.store }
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
    return path.match(/^\/(shop\/cart|book|reviews|helper)\/?$/) || path.match(/^\/(services)(\/|$)/)
        ? path.replace(/^\/(shop\/cart|[a-z]+).*$/, "/$1")
        : null;
}

/** The store's switch: on, off, or undefined when its settings could not be read. Off in previews and test views. */
export function storeMeasured(locals: StoreLocals): boolean | undefined {
    if (locals.visitorStats === undefined) return undefined;
    return Boolean(locals.visitorStats) && !locals.themePreview && !locals.trackingDebug && (locals.indexing ?? "normal") === "normal";
}

/**
 * What Layout.astro prints for the Google tag: null unless the store is on and the page is a public one.
 * Checkout is never reported: /shop/checkout, and the cart page of stores that take the order right there
 * (every store without full e-commerce, src/lib/store-config.ts).
 */
export function pageVisitorStats(locals: StoreLocals, path: string): VisitorStats | null {
    const page = reportedPath(path);
    if (!storeMeasured(locals) || !page || (page === "/shop/cart" && locals.plan !== "premium")) return null;
    return locals.visitorStats ?? null;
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

const current = (): VisitorStats | null =>
    typeof window === "undefined" ? null : ((window as any).__CT_STORE__?.visitors ?? null);

/** gtag commands must be pushed as an `arguments` object. */
function tag(..._args: unknown[]): void {
    const w = window as any;
    w[LAYER] = w[LAYER] || [];
    // eslint-disable-next-line prefer-rest-params
    w[LAYER].push(arguments);
}

export type StoreEvent = "view_item" | "add_to_cart" | "view_cart" | "view_booking" | "whatsapp_click";

/** Send one event; does nothing when the numbers are off. Never throws. */
export function trackStore(event: StoreEvent, productId?: number | string | null): void {
    try {
        const stats = current();
        if (!stats) return;
        const item = /^[1-9]\d{0,6}$/.test(String(productId ?? "")) ? { item_ref: String(productId) } : {};
        tag("event", event, { send_to: stats.id, ...item });
    } catch {
        // numbers only: never in the way of the shop
    }
}

export function startVisitorStats(): void {
    try {
        const stats = current();
        if (!stats) return;
        const path = reportedPath(location.pathname);
        if (!path) return;

        tag("js", new Date());
        tag("config", stats.id, {
            ...reportedPage(location.origin, path, tabSource()),
            store: stats.store,
            cookie_domain: "none",
            cookie_prefix: "ctv",
            allow_google_signals: false,
            allow_ad_personalization_signals: false,
        });

        if (path.startsWith("/product/")) trackStore("view_item", path.slice(9));
        else if (path === "/shop/cart") trackStore("view_cart");
        else if (path === "/book") trackStore("view_booking");

        document.addEventListener(
            "click",
            (e) => {
                const link = (e.target as Element | null)?.closest?.("a[href]");
                if (link && /^https:\/\/(wa\.me|api\.whatsapp\.com)\//.test(link.getAttribute("href") ?? "")) trackStore("whatsapp_click");
            },
            true,
        );

        // Google's script waits for the first touch, or 2.5 s after load, so the store opens as fast as before
        let loaded = false;
        const load = () => {
            if (loaded) return;
            loaded = true;
            const s = document.createElement("script");
            s.async = true;
            s.src = `https://www.googletagmanager.com/gtag/js?id=${stats.id}&l=${LAYER}`;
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
