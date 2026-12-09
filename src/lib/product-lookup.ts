// ─── Product page lookup: found, missing, or the API is down (owner decision 2026-11-23) ──────────
//
// The product pages used to send every failure to /404 with a temporary redirect: a slow or failing
// API made a real product look deleted, and search engines dropped it (emandbuild.com, Search
// Console). Now:
//   • the API says the product does not exist (404, or ok with no data) → "missing": the page
//     answers 404 at the same address (src/pages/404.astro), never a redirect;
//   • anything else (timeout, network error, 5xx, 429) → one more try, then "unavailable": the page
//     answers 503 with Retry-After (src/pages/unavailable.astro), so search engines come back later.

import { fetchHook } from "@/hooks/fetch-hook";
import type { ProductType } from "@/lib/types";

//
// SG1 / D1 (owner 2026-11-28): a product the store hid (inactive, switched off, a booking service's) is not public:
// "hidden" → 404 at the same address (it may come back). A product the store deleted for good: "gone" → 410 Gone
// (src/pages/gone.astro), so crawlers stop asking. The API marks both with new keys (`visibility`, `gone`); older
// store APIs without them behave exactly as before.
//
// SG1 / F4 (owner 2026-12-09): a public product whose main category is switched off for the website keeps its page
// (200, direct and WhatsApp links) but the API sends `listed: false`: "found" with `unlisted: true`, and the page is
// noindex. The key is only present when false, so every other answer stays exactly as before.
export type ProductLookup =
    | { kind: "found"; product: ProductType; unlisted?: true }
    | { kind: "missing" }
    | { kind: "hidden" }
    | { kind: "gone" }
    | { kind: "unavailable" };

type Fetcher = typeof fetchHook;

/** One answer of v1/product-details, classified. */
export function classifyProductResponse(response: { ok?: boolean; status?: number; data?: any; errorBody?: any } | null | undefined): ProductLookup {
    if (response?.ok) {
        const product = response.data?.data;
        if (!product) return { kind: "missing" };
        if (response.data?.visibility === "hidden") return { kind: "hidden" };
        return response.data?.listed === false ? { kind: "found", product, unlisted: true } : { kind: "found", product };
    }
    // 404 / 410 / 422: the API looked and the product is not there (or the id is not valid)
    if (response && [404, 410, 422].includes(Number(response.status))) {
        return response.errorBody?.gone === true ? { kind: "gone" } : { kind: "missing" };
    }
    return { kind: "unavailable" };
}

/** v1/product-details for this id; a failing API gets one more try before "unavailable". */
export async function lookupProduct(
    id: string,
    apiBase: string | undefined,
    fetcher: Fetcher = fetchHook,
): Promise<ProductLookup> {
    let outcome: ProductLookup = { kind: "unavailable" };
    for (let attempt = 0; attempt < 2; attempt++) {
        try {
            const response = await fetcher({
                url: `v1/product-details?product_id=${encodeURIComponent(id)}`,
                init: {},
                baseUrl: apiBase,
            });
            outcome = classifyProductResponse(response);
        } catch (error) {
            console.error("Error fetching product details:", error);
            outcome = { kind: "unavailable" };
        }
        if (outcome.kind !== "unavailable") return outcome;
    }
    return outcome;
}
