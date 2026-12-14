// Google Merchant Center product feed: /google-merchant.xml on every store address (M1, docs/merchant-feed.md in the
// Laravel repo, 2026-12-13).
//
// The store API builds the feed live (GET v1/merchant-feed: only what the owner shows, priced products, links on the
// store's live address). This route passes it through unchanged, with three rules of its own:
// - A suspended or Testing / QA store gets a valid EMPTY feed (200, no-store): Merchant Center then removes its
//   products. The middleware lets this path through for an expired store (SEO_FILES in src/lib/indexing.ts).
// - Anything but a complete feed from the API (error, 429, timeout, cut-off body, not RSS) is a 503 with Retry-After
//   and no-store, NEVER an empty or partial feed: Merchant Center deletes every product missing from a fetched feed,
//   while a failed fetch keeps the last good products and is retried.
// - The API's 404 (store suspended there, or an older API without the route) stays a 404, no-store.

export const MERCHANT_FEED_RETRY_AFTER_SECONDS = 300;
export const MERCHANT_FEED_MAX_AGE_SECONDS = 900;
const DEFAULT_TIMEOUT_MS = 60_000; // a 10,000-product store is a few MB; Merchant Center waits much longer than this

export const EMPTY_MERCHANT_FEED =
    '<?xml version="1.0" encoding="UTF-8"?>\n<rss version="2.0" xmlns:g="http://base.google.com/ns/1.0"><channel><title></title><link></link><description></description></channel></rss>\n';

const XML = "application/xml; charset=utf-8";

export function merchantFeedTimeoutMs(env: Record<string, string | undefined> = process.env): number {
    const n = Number(env.MERCHANT_FEED_TIMEOUT_MS);
    return Number.isFinite(n) && n >= 1000 ? Math.floor(n) : DEFAULT_TIMEOUT_MS;
}

/** A valid feed with no items: a suspended or QA store sells nothing on Google. Never cached. */
export function emptyMerchantFeedResponse(): Response {
    return new Response(EMPTY_MERCHANT_FEED, { headers: { "Content-Type": XML, "Cache-Control": "no-store" } });
}

/** True when the body is a whole RSS feed (starts as XML, has the root and its closing tag). */
export function isCompleteFeed(body: string): boolean {
    const start = body.trimStart();
    return start.startsWith("<?xml") && /<rss[\s>]/.test(start) && /<\/rss>\s*$/.test(body);
}

export interface MerchantFeedRequest {
    /** The store API base from the middleware, e.g. "https://admin-emand.cashierthru.com/api/". */
    apiBase: string;
    /** The store address asked for (for the log line only). */
    origin: string;
    fetchImpl?: typeof fetch;
    timeoutMs?: number;
    log?: (line: string) => void;
}

export async function merchantFeedResponse(req: MerchantFeedRequest): Promise<Response> {
    const doFetch = req.fetchImpl ?? fetch;
    const log = req.log ?? ((line: string) => console.error(line));
    const timeoutMs = req.timeoutMs ?? merchantFeedTimeoutMs();
    const url = `${req.apiBase}v1/merchant-feed`;

    const unavailable = (step: string, status: number | null, error?: string) => {
        log(JSON.stringify({ event: "merchant_feed_failed", site: req.origin, api: req.apiBase, step, status, error: error ?? null }));
        return new Response("", {
            status: 503,
            headers: { "Cache-Control": "no-store", "Retry-After": String(MERCHANT_FEED_RETRY_AFTER_SECONDS) },
        });
    };

    const controller = new AbortController();
    let timer: ReturnType<typeof setTimeout> | undefined;
    // A hard deadline over the request AND the body read: the abort signal alone relies on the fetch honouring it.
    const deadline = new Promise<never>((_, reject) => {
        timer = setTimeout(() => {
            controller.abort();
            reject(new Error("timeout"));
        }, timeoutMs);
    });
    try {
        const attempt = (async () => {
            const res = await doFetch(url, { headers: { Accept: "application/xml" }, signal: controller.signal });
            return { res, body: res.ok ? await res.text() : "" };
        })();
        attempt.catch(() => {}); // a late failure after the deadline is already answered
        const { res, body } = await Promise.race([attempt, deadline]);
        if (res.status === 404) {
            return new Response("Not found", { status: 404, headers: { "Content-Type": "text/plain; charset=utf-8", "Cache-Control": "no-store" } });
        }
        if (!res.ok) return unavailable("api", res.status);
        if (!isCompleteFeed(body)) return unavailable("body", res.status, "incomplete or not an RSS feed");

        return new Response(body, {
            status: 200,
            headers: { "Content-Type": XML, "Cache-Control": `public, max-age=${MERCHANT_FEED_MAX_AGE_SECONDS}` },
        });
    } catch (e) {
        const timedOut = controller.signal.aborted;
        return unavailable(timedOut ? "timeout" : "fetch", null, timedOut ? `no answer in ${timeoutMs} ms` : String((e as Error)?.message ?? e));
    } finally {
        clearTimeout(timer);
    }
}
