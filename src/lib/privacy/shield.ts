// Server side of the privacy shield: prints shield.client.js with this page's settings. See docs/privacy-shield.md.
import { googleChannel, usesTagManager } from "@/lib/marketing/one-sender";
import { searchCode } from "./search-cookie";
import source from "./shield.client.js?raw";
import { isPrivatePath, PRIVATE_PATH_SOURCE } from "./private-pages";
import { knownItems, type TrackingItem } from "@/lib/tracking/providers";

/** The shop's own parameters: the names in shield.client.js, plus the search words. */
const SHOP_PARAMS = ["q", "category", "sub_category", "page", "limit", "min_price", "max_price", "sort", "view", "offer", "lang", "branch", "ct_debug", "theme_preview", "utm_source", "utm_medium", "utm_campaign", "utm_content", "utm_term", "utm_id", "gad_campaignid", "find"];

type Page = { url: URL; originPathname?: string; locals: { tracking?: TrackingItem[] }; isPrerendered: boolean };

/**
 * Whether the address the visitor sees is private. An expired store answers /booking/<key> with another page
 * (middleware rewrite to /store-unavailable): only originPathname still holds the address that tags would read.
 */
export function isPrivatePage({ url, originPathname }: Pick<Page, "url" | "originPathname">): boolean {
    return isPrivatePath(url.pathname) || isPrivatePath(originPathname ?? "");
}

/** The store's tags this page really carries: none on private and prebuilt pages. A Search Console mark is not a tag. */
export function pageTags(page: Page): TrackingItem[] {
    if (page.isPrerendered || isPrivatePage(page)) return [];
    return knownItems(page.locals.tracking).filter((i) => i.type !== "google_search_console");
}

/** Whether the page gets the shield: pages without any tag stay exactly as they were. */
export function needsShield(page: Page): boolean {
    const own = Boolean(import.meta.env.PUBLIC_GA_ID) && !isPrivatePage(page);
    return own || pageTags(page).length > 0;
}

/**
 * The query the server prints into the page (page links). With tags on the page only the shop's own parameters are
 * printed, because screen recorders read the page itself. Campaign names are left out: the links do not need them,
 * and only the browser checks them for a phone or an email.
 */
export function printedQuery(page: Page): string {
    if (!needsShield(page)) return page.url.search;
    const params = new URLSearchParams();
    page.url.searchParams.forEach((value, key) => SHOP_PARAMS.includes(key) && !/^(utm_|gad_|find$)/.test(key) && params.append(key, value));
    const query = params.toString();
    return query ? `?${query}` : "";
}

/** Microsoft Clarity records what the page shows, and a search page shows the visitor's words: not loaded there. */
export function withoutRecorders(items: TrackingItem[], url: URL): TrackingItem[] {
    if (!url.searchParams.has("q")) return items;
    return items.filter((i) => i.type !== "microsoft_clarity" && !(i.type === "custom" && /clarity\.ms/.test(i.code ?? "")));
}

/** Which companies' tags this store has: only they may receive their own ad click numbers. */
export type AdChannels = { google: boolean; meta: boolean; tiktok: boolean; ownChannel?: boolean };

export function adChannels(items: TrackingItem[], platformHost = false): AdChannels {
    const has = (type: string, code: RegExp) =>
        items.some((i) => (i.type === "custom" ? code.test(i.code ?? "") : i.type === type));
    // Tag Manager may hold any company's tag and we cannot look inside it, so it counts as all three. Each number is
    // still stored only where that company's own tag looks for it.
    const gtm = usesTagManager(items);
    return {
        google: gtm || has("google_analytics", /\bgtag\s*\(|googletagmanager\.com/),
        meta: gtm || has("meta_pixel", /\bfbq\s*\(|connect\.facebook\.net/),
        tiktok: gtm || has("tiktok_pixel", /\bttq\b|analytics\.tiktok\.com/),
        ...(googleChannel(items, platformHost) === "ctLayer" && { ownChannel: true }),
    };
}

const SHIELD = source.replace(/^\s*\/\/.*$/gm, "").replace(/\n\s+/g, "\n").replace(/\n{2,}/g, "\n").trim();

/** The inline script's text. Must be the first script of the page. `replayed`: search words taken from the cookie. */
export function shieldScript(ads: AdChannels, replayed = ""): string {
    const config = JSON.stringify({ p: PRIVATE_PATH_SOURCE, ads: { google: ads.google, meta: ads.meta, tiktok: ads.tiktok }, s: searchCode(replayed), own: ads.ownChannel || undefined }).replace(/</g, "\\u003c");
    return SHIELD.replace("__CFG__", () => config);
}
