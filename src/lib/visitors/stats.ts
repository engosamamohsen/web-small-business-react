// Visitor numbers of the store website (Laravel docs/central-analytics-plan.md), shown to the owner in "زوار الموقع".
// CashierThru's own: no Google, no other company. The server turns it on per paying store (setting-profile `visitor_stats`).
//
// The browser sends small batches to this website's own /ct-visit (src/pages/ct-visit.ts), which signs them for Laravel.
// Laravel knows which store it is from the website's address: nothing here names a store.
//
// - No personal data: only known public pages, never the checkout; the kind of page, a product's id, the source.
//   The same lists are in Laravel's App\Support\Analytics\EventBatch, which refuses anything else.
// - A random visitor number per store website (cookie on this host only), so nobody is followed from store to store.
// - Nothing is sent or saved when the visitor asked not to be counted (source.ts visitorsAllowed).
import { cookieValue, COUNT_COOKIES, tabSource, visitorsAllowed, writeCookie } from "./source";

export interface VisitorStats {
    on: true;
}

/** `visitor_stats` of setting-profile, or null when off or malformed. */
export function visitorStatsFrom(value: unknown): VisitorStats | null {
    return (value as VisitorStats | null | undefined)?.on === true ? { on: true } : null;
}

interface StoreLocals {
    visitorStats?: VisitorStats | null;
    themePreview?: boolean;
    trackingDebug?: boolean;
    indexing?: string;
    plan?: string;
}

export type PageKind = "home" | "product" | "service" | "cart" | "book" | "reviews" | "helper";

/** The kind of page, or null for a page that is never counted. The address itself is never sent: it can hold anything. */
export function pageKind(path: string): PageKind | null {
    if (path === "/") return "home";
    if (/^\/product\/[1-9]\d{0,6}(\/|$)/.test(path)) return "product";
    if (/^\/services(\/|$)/.test(path)) return "service";
    if (/^\/shop\/cart\/?$/.test(path)) return "cart";
    return (path.match(/^\/(book|reviews|helper)\/?$/)?.[1] as PageKind | undefined) ?? null;
}

/** The store's switch: on, off, or undefined when its settings could not be read. Off in previews and test views. */
export function storeMeasured(locals: StoreLocals): boolean | undefined {
    if (locals.visitorStats === undefined) return undefined;
    return Boolean(locals.visitorStats) && !locals.themePreview && !locals.trackingDebug && (locals.indexing ?? "normal") === "normal";
}

/**
 * What Layout.astro prints for the browser: null unless the store is on and the page is a public one.
 * Checkout is never counted: /shop/checkout, and the cart page of stores that take the order right there
 * (every store without full e-commerce, src/lib/store-config.ts).
 */
export function pageVisitorStats(locals: StoreLocals, path: string): VisitorStats | null {
    const page = pageKind(path);
    if (!storeMeasured(locals) || !page || (page === "cart" && locals.plan !== "premium")) return null;
    return locals.visitorStats ?? null;
}

const current = (): VisitorStats | null =>
    typeof window === "undefined" ? null : ((window as any).__CT_STORE__?.visitors ?? null);

const ID = /^[0-9a-f]{8}-[0-9a-f]{4}-4[0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/;
/** The visitor's random number is kept 13 months after the last visit; a visit ends after 30 quiet minutes. Both are named in the privacy page: legal_pages.collects.platform_analytics. */
export const VISITOR_SECONDS = 395 * 24 * 60 * 60;
export const VISIT_SECONDS = 30 * 60;

function uuid(): string {
    // crypto.randomUUID is missing in older phones
    const b = crypto.getRandomValues(new Uint8Array(16));
    b[6] = (b[6] & 0x0f) | 0x40;
    b[8] = (b[8] & 0x3f) | 0x80;
    const hex = Array.from(b, (x) => x.toString(16).padStart(2, "0")).join("");
    return `${hex.slice(0, 8)}-${hex.slice(8, 12)}-${hex.slice(12, 16)}-${hex.slice(16, 20)}-${hex.slice(20)}`;
}

/** The number in this cookie, kept for longer; a new one when it is missing or damaged. "" = the browser keeps no cookies. */
function numberIn(name: string, seconds: number): string {
    const saved = cookieValue(name) ?? "";
    const id = ID.test(saved) ? saved : uuid();
    writeCookie(name, id, seconds);
    return cookieValue(name) === id ? id : "";
}

interface Sent {
    id: string;
    event: string;
    page: PageKind;
    item?: number;
}
/** Laravel takes 25 events a batch */
const MOST = 20;
const WAIT_MS = 2500;
let waiting: { visit: string; events: Sent[] } | null = null;
let timer: ReturnType<typeof setTimeout> | undefined;

function flush(): void {
    clearTimeout(timer);
    timer = undefined;
    const batch = waiting;
    waiting = null;
    if (!batch) return;
    try {
        if (!visitorsAllowed()) return;
        const visitor = numberIn(COUNT_COOKIES.visitor, VISITOR_SECONDS);
        if (!visitor) return;
        const body = JSON.stringify({ visitor, visit: batch.visit, ...tabSource(), events: batch.events });
        // Survives leaving the page; the fallback is for browsers without it or with a full queue
        if (navigator.sendBeacon?.("/ct-visit", new Blob([body], { type: "application/json" }))) return;
        fetch("/ct-visit", { method: "POST", body, headers: { "Content-Type": "application/json" }, keepalive: true }).catch(() => {});
    } catch {
        // numbers only: never in the way of the shop
    }
}

function send(event: string, item?: string): void {
    const page = pageKind(location.pathname);
    if (!page || !visitorsAllowed()) return;
    const visit = numberIn(COUNT_COOKIES.visit, VISIT_SECONDS);
    if (!visit) return;
    if (waiting && waiting.visit !== visit) flush();
    waiting = waiting ?? { visit, events: [] };
    waiting.events.push({ id: uuid(), event, page, ...(item ? { item: Number(item) } : {}) });
    if (waiting.events.length >= MOST) flush();
    else timer = timer ?? setTimeout(flush, WAIT_MS);
}

/**
 * Everything the store owner sees in "زوار الموقع" (docs/analytics.md). An item is an id only: the product's, or for
 * view_category / view_service the category's or service's. A search never carries the words typed: they can hold a
 * name or a phone number.
 */
export type StoreEvent =
    | "view_item" | "view_category" | "view_service"
    | "search" | "search_empty"
    | "add_to_cart" | "remove_from_cart" | "view_cart"
    /** The customer chose to check out. Sent from the page before it: the checkout itself is never counted (2026-12-16). */
    | "started_checkout"
    | "view_booking"
    | "whatsapp_click" | "phone_click" | "social_click" | "map_click";

/** What a tapped link is, from its address; the address itself is never sent. */
export function linkEvent(href: string): StoreEvent | null {
    if (/^tel:/i.test(href)) return "phone_click";
    let url: URL;
    try {
        url = new URL(href);
    } catch {
        return null; // a page of the store itself
    }
    if (!/^https?:$/.test(url.protocol)) return null;
    const host = url.hostname.toLowerCase().replace(/^(www|m|web)\./, "");
    if (host === "wa.me" || host === "api.whatsapp.com" || host === "whatsapp.com") return "whatsapp_click";
    if (host === "maps.app.goo.gl" || host === "maps.google.com" || (/^google\.[a-z.]{2,6}$/.test(host) && url.pathname.startsWith("/maps"))) return "map_click";
    return /^(facebook|instagram|tiktok|youtube|snapchat|x|twitter|threads)\.(com|net)$/.test(host) || host === "fb.com" ? "social_click" : null;
}

/** The category (the sub-category when one is chosen) and whether there is a search, from the page's own filters. */
function filtersOf(search: string) {
    const q = new URLSearchParams(search);
    const id = (name: string) => q.get(name)?.match(/^([1-9]\d{0,6})(-|$)/)?.[1];
    return { category: id("sub_category") ?? id("category"), words: (q.get("q") ?? "").trim() };
}

/** Categories and searches change the address without a new page: report each new choice once. */
function watchFilters(): void {
    let last: ReturnType<typeof filtersOf> = { category: undefined, words: "" };
    const check = () => {
        try {
            const now = filtersOf(location.search);
            if (now.category && now.category !== last.category) trackStore("view_category", now.category);
            if (now.words && now.words !== last.words) trackStore("search");
            last = now;
        } catch {
            // numbers only: never in the way of the shop
        }
    };
    check();
    const push = history.pushState;
    history.pushState = function (this: History, ...args: Parameters<History["pushState"]>) {
        push.apply(this, args);
        check();
    };
}

/** Send one event; does nothing when the numbers are off. Never throws. */
export function trackStore(event: StoreEvent, item?: number | string | null): void {
    try {
        if (!current()) return;
        send(event, /^[1-9]\d{0,6}$/.test(String(item ?? "")) ? String(item) : undefined);
    } catch {
        // numbers only: never in the way of the shop
    }
}

export function startVisitorStats(): void {
    try {
        const page = current() && pageKind(location.pathname);
        if (!page) return;

        send("page_view");
        const id = location.pathname.match(/^\/(?:product|services)\/([1-9]\d{0,6})(-|\/|$)/)?.[1];
        if (page === "product") trackStore("view_item", id);
        else if (page === "cart") trackStore("view_cart");
        else if (page === "book") trackStore("view_booking");
        else if (page === "service" && id) trackStore("view_service", id);
        else if (page === "home") watchFilters();

        document.addEventListener(
            "click",
            (e) => {
                const link = (e.target as Element | null)?.closest?.("a[href]");
                const event = link && linkEvent(link.getAttribute("href") ?? "");
                if (event) trackStore(event);
            },
            true,
        );
        // Leaving or hiding the page: what waits goes now
        window.addEventListener("pagehide", flush);
        document.addEventListener("visibilitychange", () => {
            if (document.visibilityState === "hidden") flush();
        });
    } catch {
        // numbers only: never in the way of the shop
    }
}
