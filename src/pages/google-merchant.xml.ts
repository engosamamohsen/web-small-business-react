import type { APIRoute } from "astro";
import { getSiteOrigin } from "@/lib/site-origin";
import { hidesSitemap } from "@/lib/indexing";
import { emptyMerchantFeedResponse, merchantFeedResponse } from "@/lib/merchant-feed";

// Google Merchant Center product feed for this store (M1): https://<store address>/google-merchant.xml, the URL the
// owner pastes in Merchant Center → Add product source → "Enter a link to your file". Built live by the store API on
// every fetch; rules in src/lib/merchant-feed.ts.
//
// The middleware runs first: a deleted store or a disconnected custom domain never reaches this route. A suspended
// store (R1) or a Testing / QA store (Q1) gets a valid EMPTY feed, so Google stops showing its products.
export const prerender = false;

export const GET: APIRoute = async ({ locals, request, url }) => {
    if (locals.siteKind === "shipping") {
        return new Response("Not found", { status: 404, headers: { "Cache-Control": "no-store" } });
    }
    if (hidesSitemap(locals.indexing)) return emptyMerchantFeedResponse();

    return merchantFeedResponse({ apiBase: locals.apiBase, origin: getSiteOrigin(request, url) });
};
