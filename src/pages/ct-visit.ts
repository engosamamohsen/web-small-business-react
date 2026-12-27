// POST /ct-visit: visitor numbers of this store website (src/lib/visitors). Always the same empty answer, at once: the
// visitor's browser learns nothing and waits for nothing.
import type { APIRoute } from "astro";
import { getSiteOrigin } from "@/lib/site-origin";
import { visitorIp } from "@/lib/shipping/server";
import { cleanBatch, forward, isBot, MAX_BYTES, sameSite, tooMany } from "@/lib/visitors/ingest";

export const prerender = false;

const done = () => new Response(null, { status: 204, headers: { "Cache-Control": "no-store", "X-Robots-Tag": "noindex" } });

export const POST: APIRoute = async ({ request, url, locals, ...context }) => {
    try {
        const userAgent = request.headers.get("user-agent");
        // A host that belongs to no store must never count as the default one
        if (locals.tenantUnknown || isBot(userAgent) || !sameSite(request, getSiteOrigin(request, url))) return done();
        if (Number(request.headers.get("content-length") ?? 0) > MAX_BYTES) return done();
        let address: string | undefined;
        try {
            address = context.clientAddress;
        } catch {
            address = undefined;
        }
        if (tooMany(visitorIp(request, address))) return done();
        const body = await request.text();
        const batch = body.length <= MAX_BYTES ? cleanBatch(body, userAgent!) : null;
        if (batch) forward(locals.apiBase, batch);
    } catch {
        // numbers only
    }
    return done();
};
