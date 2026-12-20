// Which tags need protection against a second sender: prints one-sender.client.js in stores with Tag Manager.
import source from "./one-sender.client.js?raw";
import type { TrackingItem } from "@/lib/tracking/providers";

const PASTED_GTM = /googletagmanager\.com\/gtm\.js|\bGTM-[A-Z0-9]{4,}/;
export const pasted = (items: TrackingItem[]) => items.filter((i) => i.type === "custom").map((i) => i.code ?? "").join("\n");

/** Tag Manager, added by its ID or pasted as code. */
export function usesTagManager(items: TrackingItem[]): boolean {
    return items.some((i) => i.type === "google_tag_manager") || PASTED_GTM.test(pasted(items));
}

export const savedIds = (items: TrackingItem[], type: string) => items.filter((i) => i.type === type).map((i) => String(i.id).trim());

export type GoogleChannel = "ctLayer" | "dataLayer";

/**
 * The data layer that the saved Google Analytics IDs use. With Tag Manager it is a separate one: on a shared layer every
 * event we send would also start the container's tags, and a tag with the same ID would count it again. On a platform
 * address (`platformHost`) also next to pasted Google code: on a shared layer both tags use one visitor number.
 * Exception: pasted code that loads the saved ID itself, or calls the gtag() of our tag, only works on the shared one.
 */
export function googleChannel(items: TrackingItem[], platformHost = false): GoogleChannel {
    const ids = savedIds(items, "google_analytics"), code = pasted(items);
    if (!ids.length || !(usesTagManager(items) || (platformHost && /googletagmanager\.com/.test(code)))) return "dataLayer";
    const shares = ids.some((id) => code.includes(id)) || (/\bgtag\s*\(/.test(code) && !/function\s+gtag\b|\bgtag\s*=/.test(code));
    return shares ? "dataLayer" : "ctLayer";
}

/** Each event's name at [Google and the data layer, Meta, TikTok]. */
export const NAMES: Record<string, [string, string, string]> = {
    view_item: ["view_item", "ViewContent", "ViewContent"],
    add_to_cart: ["add_to_cart", "AddToCart", "AddToCart"],
    remove_from_cart: ["remove_from_cart", "RemoveFromCart", "RemoveFromCart"],
    begin_checkout: ["begin_checkout", "InitiateCheckout", "InitiateCheckout"],
    purchase: ["purchase", "Purchase", "CompletePayment"],
};

type Own = { meta: string[]; tiktok: string[] };

/** What only the shop may send to the saved IDs. Events that the merchant's pasted code sends itself (`own`) stay theirs. */
export function oneSender(items: TrackingItem[], own: Own) {
    const names = (at: 1 | 2, mine: string[]) => Object.keys(NAMES).filter((e) => !mine.includes(e)).map((e) => NAMES[e][at]);
    const tiktok = names(2, own.tiktok);
    return {
        ga: savedIds(items, "google_analytics"),
        meta: savedIds(items, "meta_pixel"),
        tiktok: savedIds(items, "tiktok_pixel"),
        clarity: savedIds(items, "microsoft_clarity"),
        names: {
            meta: ["PageView", "WhatsApp Order Initiated", ...names(1, own.meta)],
            // TikTok's script sends CompletePayment as "Purchase"
            tiktok: ["Pageview", "WhatsAppOrderInitiated", ...tiktok, ...(tiktok.includes("CompletePayment") ? ["Purchase"] : [])],
            clarity: [...Object.keys(NAMES), "whatsapp_order_initiated"],
        },
    };
}

const CLIENT = source.replace(/^\s*\/\/.*$/gm, "").replace(/\r?\n\s+/g, "\n").replace(/\n{2,}/g, "\n").trim();

/**
 * First part of the tags in <head>. Empty without Tag Manager: those stores keep exactly the tags they had. Only when Google
 * Analytics has its own channel next to pasted code, its part is printed: the merchant's consent commands must reach it.
 */
export function oneSenderHtml(items: TrackingItem[], own: Own, platformHost = false): string {
    const all = oneSender(items, own), gtm = usesTagManager(items);
    const config = gtm ? all : { ...all, meta: [], tiktok: [], clarity: [] };
    if (!gtm && googleChannel(items, platformHost) === "dataLayer") return "";
    if (![config.ga, config.meta, config.tiktok, config.clarity].some((ids) => ids.length)) return "";
    return `<script>${CLIENT.replace("__CFG__", () => JSON.stringify(config).replace(/</g, "\\u003c"))}</script>`;
}
