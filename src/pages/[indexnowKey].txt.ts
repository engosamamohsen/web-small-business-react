import type { APIRoute } from "astro";
import { indexNowKey, indexNowKeyFile } from "@/lib/indexnow-key";

// IndexNow key file: https://{store host}/{INDEXNOW_KEY}.txt (src/lib/indexnow-key.ts). Only on store hosts: the
// middleware has already turned unknown, deleted and locked stores and shipping sites into their own pages, and
// this route answers 404 for them and for any other *.txt.
export const prerender = false;

export const GET: APIRoute = ({ params, locals }) => {
    const notFound = () => new Response("Not found", { status: 404, headers: { "Content-Type": "text/plain; charset=utf-8", "Cache-Control": "no-store" } });
    if (locals.storeMissing || locals.siteKind === "shipping") return notFound();
    const body = indexNowKeyFile(params.indexnowKey, indexNowKey());
    if (body === null) return notFound();
    return new Response(body, {
        headers: { "Content-Type": "text/plain; charset=utf-8", "Cache-Control": "public, max-age=3600" },
    });
};
