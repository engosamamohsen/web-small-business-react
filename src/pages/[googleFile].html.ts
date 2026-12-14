import type { APIRoute } from "astro";
import { siteVerificationFile, siteVerificationFileName } from "@/lib/site-verification";

// Google Search Console "HTML file": https://{store address}/google….html (src/lib/site-verification.ts). Only on
// store hosts, and only for a file the super admin added for this store; every other *.html at the root is a 404.
export const prerender = false;

export const GET: APIRoute = async ({ params, locals }) => {
    const notFound = () => new Response("Not found", { status: 404, headers: { "Content-Type": "text/plain; charset=utf-8", "Cache-Control": "no-store" } });
    if (locals.storeMissing || locals.siteKind === "shipping" || !locals.apiBase) return notFound();
    const name = siteVerificationFileName(params.googleFile);
    if (!name) return notFound();
    const body = await siteVerificationFile({ apiBase: locals.apiBase, name });
    if (body === null) return notFound();
    return new Response(body, {
        headers: { "Content-Type": "text/html; charset=utf-8", "Cache-Control": "public, max-age=300" },
    });
};
