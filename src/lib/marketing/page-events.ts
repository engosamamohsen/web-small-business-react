// Server side of the shop's standard events (docs/marketing-events.md): prints events.client.js on pages with tags.
import source from "./events.client.js?raw";
import { knownItems, type TrackingItem } from "@/lib/tracking/providers";
import { consentHtml } from "./consent";
import { googleChannel, NAMES, oneSenderHtml, pasted, savedIds, usesTagManager } from "./one-sender";

export { usesTagManager };

/** Whether the store has any tag that can receive events (a Search Console mark is not one). */
export function hasMarketingTags(items: TrackingItem[] | undefined): boolean {
    return knownItems(items).some((i) => i.type !== "google_search_console");
}

/**
 * Events the merchant's own pasted code already sends, per company: we do not send them a second time. The cart, checkout
 * and order pages carry no pasted code, so a "purchase" or "begin_checkout" in it can only run when it listens to our
 * own event or to the "order received" page.
 */
export function sentByMerchant(code: string) {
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

export function eventSettings(items: TrackingItem[], platformHost = false) {
    // Saved IDs always get their events from us, whatever Tag Manager holds. The data layer is filled next to that, for the
    // merchant's own tags. one-sender.client.js keeps a container from sending the same events to the saved IDs again.
    const channel = googleChannel(items, platformHost), own = sentByMerchant(pasted(items));
    // On its own channel Google Analytics does not hear gtag() of pasted code, so nothing there replaces our events
    if (channel === "ctLayer") own.ga = [];
    return {
        ga: savedIds(items, "google_analytics"),
        channel,
        meta: savedIds(items, "meta_pixel"),
        tiktok: savedIds(items, "tiktok_pixel"),
        clarity: items.some((i) => i.type === "microsoft_clarity"),
        layer: usesTagManager(items),
        own,
    };
}

const CLIENT = source.replace(/^\s*\/\/.*$/gm, "").replace(/\r?\n\s+/g, "\n").replace(/\n{2,}/g, "\n").trim();
const json = (value: unknown) => JSON.stringify(value).replace(/</g, "\\u003c");

/** First part of the tags in <head>: a refusal is respected, and the saved IDs keep one sender. */
export const headEventsHtml = (items: TrackingItem[], platformHost = false) => consentHtml(items) + oneSenderHtml(items, sentByMerchant(pasted(items)), platformHost);

/** Last thing in <body>: after every tag and the merchant's own code, so all of them are ready to listen. */
export function pageEventsHtml(items: TrackingItem[], apiBase = "", platformHost = false): string {
    if (!hasMarketingTags(items)) return "";
    return `<script>${CLIENT.replace("__CFG__", () => json({ ...eventSettings(items, platformHost), api: apiBase && `${apiBase}v1/orders/purchase-status` }))}</script>`;
}

/** "View item" of a product page: waits for events.client.js, which is printed later in the page. */
export function viewItemHtml(product: { id: unknown; name: unknown; price: unknown }): string {
    if (!product.id) return "";
    return `<script>(window.ctQ=window.ctQ||[]).push(${json({ name: "view_item", items: [{ ...product, qty: 1 }] })})</script>`;
}
