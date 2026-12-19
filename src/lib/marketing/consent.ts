// Which tags wait for, and stop at, a refusal the page already carries: prints consent.client.js (docs/marketing-events.md).
import source from "./consent.client.js?raw";
import type { TrackingItem } from "@/lib/tracking/providers";
import { savedIds } from "./one-sender";

const CLIENT = source.replace(/^\s*\/\/.*$/gm, "").replace(/\r?\n\s+/g, "\n").replace(/\n{2,}/g, "\n").trim();

/** First script of the tags in <head>. Empty for stores without a saved Google Analytics, Meta, TikTok or Clarity ID. */
export function consentHtml(items: TrackingItem[]): string {
    const ids = { meta: savedIds(items, "meta_pixel"), tiktok: savedIds(items, "tiktok_pixel"), clarity: savedIds(items, "microsoft_clarity") };
    const ga = savedIds(items, "google_analytics"), c = Object.entries(ids).filter(([, list]) => list.length).map(([name]) => name);
    if (!ga.length && !c.length) return "";
    return `<script>${CLIENT.replace("__CFG__", () => JSON.stringify({ c, ga, clarity: ids.clarity[0] }).replace(/</g, "\\u003c"))}</script>`;
}
