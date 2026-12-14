// ─── What may search engines do with this store right now? ───────────────────────────────────────────
//
// One ordered decision for every public response of a store (Laravel docs/store-activation-plan.md, R1 and Q1):
//
//   missing   → the store doesn't exist: store-unavailable page with 404 + noindex (unchanged).
//   suspended → subscription expired / store suspended (R1, owner decision 2026-11-28): every page is the
//               store-unavailable page with HTTP 503 (temporary), `Cache-Control: no-store`, `Retry-After` only
//               when a recovery time is really known; robots.txt stays valid and CRAWLABLE (no `Disallow: /`, so
//               search engines can see the 503s) without a Sitemap line; sitemap.xml is a valid EMPTY urlset (200).
//   qa        → Testing / QA store (Q1): the store stays fully open; every page says `noindex, nofollow` (meta and
//               X-Robots-Tag) with `Cache-Control: no-store`, the sitemap is empty, robots.txt is crawlable
//               without a Sitemap line.
//   normal    → the store's usual SEO behaviour.
//
// Suspension (and a missing store) always come first: QA mode is only looked at for a store every other rule
// already shows, and it can only ADD noindex. A failed settings call keeps the store open (fail open), as before.

import type { StoreAccess } from "@/lib/store-status";

export type IndexingState = "normal" | "qa" | "suspended" | "missing";

/** HTTP caching of answers whose indexing state can change (robots.txt, sitemap.xml in the normal state). Together
 *  with the 30 s server settings cache (src/hooks/fetchSettings.tsx) a change is visible within 60 seconds. */
export const INDEXING_MAX_AGE_SECONDS = 30;

export const SUSPENDED_STATUS = 503;

// google-merchant.xml (M1): a suspended store answers with an EMPTY feed, so Merchant Center removes its products
// (an HTML 503 page would be a fetch error, and Google would keep selling from a closed store).
export const SEO_FILES = ["/robots.txt", "/sitemap.xml", "/google-merchant.xml"] as const;

export const QA_ROBOTS = "noindex, nofollow";

export function decideIndexing(input: { access: StoreAccess; neverIndex?: boolean; tenantUnknown?: boolean }): IndexingState {
    if (input.access === "missing") return "missing";
    if (input.access === "expired") return "suspended";
    // On the PUBLIC_BASE_URL fallback the tenant is unknown: the default store's flag is not this host's
    if (input.neverIndex === true && !input.tenantUnknown) return "qa";
    return "normal";
}

/** robots.txt, sitemap.xml and google-merchant.xml keep their own answers for a suspended store (never the 503 page). */
export function isSeoFile(path: string): boolean {
    return (SEO_FILES as readonly string[]).includes(path);
}

/** True when search engines must get no sitemap URLs and no Sitemap line. */
export function hidesSitemap(state: IndexingState | undefined): boolean {
    return state === "qa" || state === "suspended";
}

/** The store's robots.txt. Always crawlable: in qa/suspended only the Sitemap line goes (R1, Q1). */
export function robotsTxt(origin: string, state: IndexingState | undefined): Response {
    const lines = [
        "User-agent: *",
        "Allow: /",
        "",
        "# Utility pages — not useful in search results",
        "Disallow: /shop/cart",
        "Disallow: /shop/checkout",
        "Disallow: /auth/",
        "Disallow: /user/",
        "Disallow: /order/",
    ];
    if (!hidesSitemap(state)) lines.push("", `Sitemap: ${origin}/sitemap.xml`);
    return new Response(lines.join("\n") + "\n", {
        headers: {
            "Content-Type": "text/plain; charset=utf-8",
            "Cache-Control": hidesSitemap(state) ? "no-store" : `public, max-age=${INDEXING_MAX_AGE_SECONDS}`,
        },
    });
}

export const EMPTY_SITEMAP = '<?xml version="1.0" encoding="UTF-8"?>\n<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9"></urlset>\n';

/** A valid sitemap with no URLs (HTTP 200): a suspended or QA store advertises nothing. Never cached. */
export function emptySitemapResponse(): Response {
    return new Response(EMPTY_SITEMAP, {
        headers: { "Content-Type": "application/xml; charset=utf-8", "Cache-Control": "no-store" },
    });
}

/** Headers of the 503 page of a suspended store. Retry-After only for a real, known recovery time. */
export function suspendedHeaders(retryAfterSeconds?: number | null): Record<string, string> {
    const headers: Record<string, string> = { "Cache-Control": "no-store" };
    if (typeof retryAfterSeconds === "number" && Number.isFinite(retryAfterSeconds) && retryAfterSeconds > 0) {
        headers["Retry-After"] = String(Math.ceil(retryAfterSeconds));
    }
    return headers;
}

/** The meta robots value of a page. */
export function pageRobots(state: IndexingState | undefined, pageNoindex: boolean): string {
    if (state === "qa") return QA_ROBOTS;
    return pageNoindex ? "noindex, follow" : "index, follow";
}

/** Adds the QA-mode headers to a store response (pages); robots.txt and sitemap.xml set their own. */
export async function withIndexingHeaders(response: Response | Promise<Response>, state: IndexingState | undefined, path: string): Promise<Response> {
    const res = await response;
    if (state !== "qa" || isSeoFile(path)) return res;
    const set = (r: Response) => {
        r.headers.set("X-Robots-Tag", QA_ROBOTS);
        r.headers.set("Cache-Control", "no-store");
        return r;
    };
    try {
        return set(res);
    } catch {
        // immutable headers: copy the response
        return set(new Response(res.body, res));
    }
}
