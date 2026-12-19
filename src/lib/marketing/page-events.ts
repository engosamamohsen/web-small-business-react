// Server side of the shop's standard events (docs/marketing-events.md): prints events.client.js on pages with tags.
import source from "./events.client.js?raw";
import { knownItems, type TrackingItem } from "@/lib/tracking/providers";

const PASTED_GTM = /googletagmanager\.com\/gtm\.js|\bGTM-[A-Z0-9]{4,}/;
const pasted = (items: TrackingItem[]) => items.filter((i) => i.type === "custom").map((i) => i.code ?? "").join("\n");

/** Tag Manager, added by its ID or pasted as code. */
export function usesTagManager(items: TrackingItem[]): boolean {
    return items.some((i) => i.type === "google_tag_manager") || PASTED_GTM.test(pasted(items));
}

/** Whether the store has any tag that can receive events (a Search Console mark is not one). */
export function hasMarketingTags(items: TrackingItem[] | undefined): boolean {
    return knownItems(items).some((i) => i.type !== "google_search_console");
}

/** Each event's name at [Google and the data layer, Meta, TikTok]. */
const NAMES: Record<string, [string, string, string]> = {
    view_item: ["view_item", "ViewContent", "ViewContent"],
    add_to_cart: ["add_to_cart", "AddToCart", "AddToCart"],
    remove_from_cart: ["remove_from_cart", "RemoveFromCart", "RemoveFromCart"],
    begin_checkout: ["begin_checkout", "InitiateCheckout", "InitiateCheckout"],
    purchase: ["purchase", "Purchase", "CompletePayment"],
};

/**
 * Events the merchant's own pasted code already sends, per company: we do not send them a second time. The cart, checkout
 * and order pages carry no pasted code, so a "purchase" or "begin_checkout" in it can only run when it listens to our
 * own event or to the "order received" page.
 */
function sentByMerchant(code: string) {
    const own = { ga: [] as string[], meta: [] as string[], tiktok: [] as string[], layer: [] as string[] };
    if (!code) return own;
    const listens = /ct:event|order-received/.test(code);
    for (const [event, [google, meta, tiktok]] of Object.entries(NAMES)) {
        if ((event === "purchase" || event === "begin_checkout") && !listens) continue;
        const found = {
            ga: new RegExp(`\\bgtag\\s*\\([^;]{0,60}["']${google}["']`).test(code),
            meta: new RegExp(`\\bfbq\\s*\\([^;]{0,80}["']${meta}["']`).test(code),
            tiktok: new RegExp(`\\bttq\\b[^;]{0,80}["']${tiktok}["']`).test(code),
            layer: new RegExp(`\\bevent["']?\\s*:\\s*["']${google}["']`).test(code),
        };
        // Named, but not in a way we recognise: better one event too few than every event twice. Code that listens to our
        // event names it to pick it out, so there only a recognised call counts.
        const unclear = !/ct:event/.test(code) && !Object.values(found).some(Boolean) && new RegExp(`\\b(${google}|${meta}|${tiktok})\\b`).test(code);
        for (const company of ["ga", "meta", "tiktok", "layer"] as const) if (found[company] || unclear) own[company].push(event);
    }
    return own;
}

export function eventSettings(items: TrackingItem[]) {
    const gtm = usesTagManager(items);
    // With Tag Manager the merchant decides there what each company gets. We only fill the data layer: sending to the
    // companies as well would count every event twice.
    const ids = (type: string) => (gtm ? [] : items.filter((i) => i.type === type).map((i) => String(i.id).trim()));
    return {
        ga: ids("google_analytics"),
        meta: ids("meta_pixel"),
        tiktok: ids("tiktok_pixel"),
        clarity: !gtm && items.some((i) => i.type === "microsoft_clarity"),
        layer: gtm,
        own: sentByMerchant(pasted(items)),
    };
}

const CLIENT = source.replace(/^\s*\/\/.*$/gm, "").replace(/\r?\n\s+/g, "\n").replace(/\n{2,}/g, "\n").trim();
const json = (value: unknown) => JSON.stringify(value).replace(/</g, "\\u003c");

/** Last thing in <body>: after every tag and the merchant's own code, so all of them are ready to listen. */
export function pageEventsHtml(items: TrackingItem[], apiBase = ""): string {
    if (!hasMarketingTags(items)) return "";
    return `<script>${CLIENT.replace("__CFG__", () => json({ ...eventSettings(items), api: apiBase && `${apiBase}v1/orders/purchase-status` }))}</script>`;
}

/** "View item" of a product page: waits for events.client.js, which is printed later in the page. */
export function viewItemHtml(product: { id: unknown; name: unknown; price: unknown }): string {
    if (!product.id) return "";
    return `<script>(window.ctQ=window.ctQ||[]).push(${json({ name: "view_item", items: [{ ...product, qty: 1 }] })})</script>`;
}
