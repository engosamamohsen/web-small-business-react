import { describe, expect, it } from "vitest";
import {
    EMPTY_MERCHANT_FEED,
    MERCHANT_FEED_MAX_AGE_SECONDS,
    MERCHANT_FEED_RETRY_AFTER_SECONDS,
    emptyMerchantFeedResponse,
    isCompleteFeed,
    merchantFeedResponse,
    merchantFeedTimeoutMs,
} from "@/lib/merchant-feed";

// M1 (2026-12-13): /google-merchant.xml passes the store API's live feed through, or answers 503: never an empty or
// partial feed for an open store (Merchant Center would delete every missing product).

const API = "https://admin-emand.cashierthru.com/api/";
const SITE = "https://emandbuild.com";
const FEED =
    '<?xml version="1.0" encoding="UTF-8"?>\n<rss version="2.0" xmlns:g="http://base.google.com/ns/1.0"><channel><title>إيماند</title>' +
    "<item><g:id>6480</g:id><g:title>جلبة</g:title><g:price>308.23 EGP</g:price></item></channel><!-- items: 1 --></rss>";

function fakeFetch(answer: () => Response | Promise<Response>) {
    const calls: string[] = [];
    const impl = (async (input: RequestInfo | URL) => {
        calls.push(String(input));
        return answer();
    }) as typeof fetch;
    return { impl, calls };
}

function run(answer: () => Response | Promise<Response>, extra: { timeoutMs?: number } = {}) {
    const logs: string[] = [];
    const f = fakeFetch(answer);
    const res = merchantFeedResponse({ apiBase: API, origin: SITE, fetchImpl: f.impl, log: (l) => logs.push(l), ...extra });
    return { res, logs, calls: f.calls };
}

describe("merchant feed route", () => {
    it("passes a complete feed through unchanged, as cacheable XML", async () => {
        const { res, calls, logs } = run(() => new Response(FEED, { status: 200 }));
        const r = await res;
        expect(calls).toEqual([`${API}v1/merchant-feed`]);
        expect(r.status).toBe(200);
        expect(r.headers.get("Content-Type")).toBe("application/xml; charset=utf-8");
        expect(r.headers.get("Cache-Control")).toBe(`public, max-age=${MERCHANT_FEED_MAX_AGE_SECONDS}`);
        expect(await r.text()).toBe(FEED);
        expect(logs).toEqual([]);
    });

    it.each([429, 500, 502, 503])("an API %i is a 503 with Retry-After, never an empty feed", async (status) => {
        const { res, logs } = run(() => new Response("busy", { status }));
        const r = await res;
        expect(r.status).toBe(503);
        expect(r.headers.get("Cache-Control")).toBe("no-store");
        expect(r.headers.get("Retry-After")).toBe(String(MERCHANT_FEED_RETRY_AFTER_SECONDS));
        expect(await r.text()).toBe("");
        expect(logs).toHaveLength(1);
        expect(JSON.parse(logs[0])).toMatchObject({ event: "merchant_feed_failed", site: SITE, step: "api", status });
    });

    it.each([
        ["cut off mid-way", FEED.slice(0, 120)],
        ["an HTML error page", "<!doctype html><html><body>error</body></html>"],
        ["JSON", '{"status":false}'],
        ["empty", ""],
    ])("a body that is %s is a 503", async (_, body) => {
        const { res, logs } = run(() => new Response(body, { status: 200 }));
        const r = await res;
        expect(r.status).toBe(503);
        expect(JSON.parse(logs[0])).toMatchObject({ step: "body" });
    });

    it("a network error or a timeout is a 503", async () => {
        const down = await run(() => Promise.reject(new Error("ECONNREFUSED"))).res;
        expect(down.status).toBe(503);

        const slow = run(() => new Promise<Response>(() => {}), { timeoutMs: 20 });
        // the fake never answers; the abort must still end the request
        const r = await Promise.race([slow.res, new Promise<Response>((_, no) => setTimeout(() => no(new Error("hung")), 2000))]);
        expect(r.status).toBe(503);
        expect(JSON.parse(slow.logs[0])).toMatchObject({ step: "timeout" });
    });

    it("the API's 404 (suspended store or an older API) stays a 404", async () => {
        const r = await run(() => new Response("nope", { status: 404 })).res;
        expect(r.status).toBe(404);
        expect(r.headers.get("Cache-Control")).toBe("no-store");
    });

    it("a suspended or QA store's empty feed is a valid RSS document with no items", async () => {
        const r = emptyMerchantFeedResponse();
        expect(r.status).toBe(200);
        expect(r.headers.get("Cache-Control")).toBe("no-store");
        const body = await r.text();
        expect(body).toBe(EMPTY_MERCHANT_FEED);
        expect(isCompleteFeed(body)).toBe(true);
        expect(body).not.toContain("<item>");
    });

    it("timeout setting", () => {
        expect(merchantFeedTimeoutMs({})).toBe(60_000);
        expect(merchantFeedTimeoutMs({ MERCHANT_FEED_TIMEOUT_MS: "90000" })).toBe(90_000);
        expect(merchantFeedTimeoutMs({ MERCHANT_FEED_TIMEOUT_MS: "5" })).toBe(60_000);
        expect(merchantFeedTimeoutMs({ MERCHANT_FEED_TIMEOUT_MS: "x" })).toBe(60_000);
    });
});
