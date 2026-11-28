import type { APIRoute } from "astro";
import { getSiteOrigin } from "@/lib/site-origin";
import { robotsTxt } from "@/lib/indexing";

// Per-tenant robots.txt. The Sitemap directive must be an absolute URL, so it
// has to reflect the requesting tenant's own host — a static file can't (every
// storefront is a different subdomain). Replaces the old public/robots.txt
// placeholder that pointed at https://your-domain.com/sitemap.xml.
export const prerender = false;

export const GET: APIRoute = ({ request, url, locals }) => {
    const origin = getSiteOrigin(request, url);

    // A shipping company's site (src/lib/shipping): home and /ship only; tracking pages are private
    if (locals.siteKind === "shipping") {
        const carrierBody = ["User-agent: *", "Allow: /", "Disallow: /track", "Disallow: /api/", ""].join("\n");
        return new Response(carrierBody, {
            headers: { "Content-Type": "text/plain; charset=utf-8", "Cache-Control": "public, max-age=3600" },
        });
    }

    // Always valid and crawlable. A suspended (R1) or Testing / QA (Q1) store has no Sitemap line; never
    // `Disallow: /`, so search engines can still see the 503 / noindex answers (src/lib/indexing.ts).
    return robotsTxt(origin, locals.indexing);
};
