import { createHmac } from "node:crypto";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { cleanBatch, deviceOf, forward, isBot, load, sameSite, tooMany } from "./ingest";
import { POST } from "@/pages/ct-visit";

const PHONE = "Mozilla/5.0 (Linux; Android 14; V2302) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/131.0.0.0 Mobile Safari/537.36";
const SECRET = "test-secret-test-secret-test-secret-1";
const API = "https://admin-rokas.cashierthru.com/api/";
const body = JSON.stringify({ visitor: "v", visit: "w", utm_source: "instagram", events: [{ id: "i", event: "page_view", page: "home" }] });

describe("who is counted", () => {
    it("leaves out programs", () => {
        for (const ua of [null, "", "curl/8.0", "Mozilla/5.0 (compatible; Googlebot/2.1; +http://www.google.com/bot.html)", "facebookexternalhit/1.1 (+http://www.facebook.com/)", "WhatsApp/2.23.20.0 A and more text", "Mozilla/5.0 (X11) HeadlessChrome/131.0.0.0 Safari/537.36"]) expect(isBot(ua), String(ua)).toBe(true);
        expect(isBot(PHONE)).toBe(false);
    });

    it("keeps only the kind of device", () => {
        expect(deviceOf(PHONE)).toBe("mobile");
        expect(deviceOf("Mozilla/5.0 (iPhone; CPU iPhone OS 18_0 like Mac OS X) Safari/604.1")).toBe("mobile");
        expect(deviceOf("Mozilla/5.0 (Linux; Android 13; SM-X200) AppleWebKit/537.36 Safari/537.36")).toBe("tablet");
        expect(deviceOf("Mozilla/5.0 (iPad; CPU OS 16_0 like Mac OS X)")).toBe("tablet");
        expect(deviceOf("Mozilla/5.0 (Windows NT 10.0; Win64; x64) Chrome/131.0.0.0 Safari/537.36")).toBe("desktop");
    });

    it("takes batches from the website's own pages only", () => {
        const from = (headers: Record<string, string>) => sameSite(new Request("http://localhost/ct-visit", { method: "POST", headers }), "https://rokas.cashierthru.com");
        expect(from({ "sec-fetch-site": "same-origin" })).toBe(true);
        for (const site of ["cross-site", "same-site", "none"]) expect(from({ "sec-fetch-site": site, origin: "https://rokas.cashierthru.com" }), site).toBe(false);
        expect(from({ origin: "https://rokas.cashierthru.com" })).toBe(true);
        expect(from({ origin: "https://asly.cashierthru.com" })).toBe(false);
        expect(from({})).toBe(false);
    });

    it("stops a flood from one address for a minute", () => {
        for (let i = 0; i < 300; i++) expect(tooMany("41.0.0.1", 0)).toBe(false);
        expect([tooMany("41.0.0.1", 1), tooMany("41.0.0.2", 1), tooMany("41.0.0.1", 60_000)]).toEqual([true, false, false]);
    });
});

describe("what goes to Laravel", () => {
    let calls: { url: string; init: any }[];
    let answer: () => Promise<Response>;
    beforeEach(() => {
        vi.useFakeTimers({ now: 1_780_000_000_000 });
        calls = [];
        answer = async () => new Response(null, { status: 202 });
        vi.stubEnv("ANALYTICS_INGEST_SECRET", SECRET);
        vi.stubGlobal("fetch", (url: URL, init: any) => (calls.push({ url: String(url), init }), answer()));
        vi.spyOn(console, "error").mockImplementation(() => {});
    });
    afterEach(() => {
        vi.useRealTimers();
        vi.unstubAllEnvs();
        vi.unstubAllGlobals();
        vi.restoreAllMocks();
    });

    it("drops every field it does not know", () => {
        const dirty = { ...JSON.parse(body), store: "other", store_id: "other", name: "Karim", device: "iPhone of Karim", events: [{ id: "i", event: "search", page: "home", query: "01012345678", item: "x" }] };
        expect(JSON.parse(cleanBatch(JSON.stringify(dirty), PHONE)!)).toEqual({ visitor: "v", visit: "w", device: "mobile", utm_source: "instagram", events: [{ id: "i", event: "search", page: "home" }] });
        for (const bad of ["", "null", "5", "{}", JSON.stringify({ events: [] }), JSON.stringify({ events: Array(26).fill({}) })]) expect(cleanBatch(bad, PHONE), bad).toBeNull();
    });

    it("signs the batch for this store's own address", async () => {
        forward(API, body);
        await vi.advanceTimersByTimeAsync(0);
        const { url, init } = calls[0];
        expect(url).toBe("https://admin-rokas.cashierthru.com/api/v1/analytics/events");
        expect(init.headers["X-CT-Sign"]).toBe(createHmac("sha256", SECRET).update(`1780000000|admin-rokas.cashierthru.com|${body}`).digest("hex"));
        expect([init.body, init.headers["X-CT-Time"]]).toEqual([body, "1780000000"]);
    });

    it("tries again when Laravel is down, with a new signature, then gives up quietly", async () => {
        answer = async () => { throw new Error("down"); };
        forward(API, body);
        await vi.advanceTimersByTimeAsync(0);
        expect([calls.length, load()]).toEqual([1, { sending: 0, waiting: 1 }]);
        await vi.advanceTimersByTimeAsync(5_000);
        expect(calls[1].init.headers["X-CT-Time"]).toBe("1780000005");
        answer = async () => new Response(null, { status: 503 });
        await vi.advanceTimersByTimeAsync(10 * 60_000);
        expect([calls.length, load()]).toEqual([4, { sending: 0, waiting: 0 }]);

        for (const status of [202, 403, 404, 422, 429]) {
            calls = [];
            answer = async () => new Response(null, { status });
            forward(API, body);
            await vi.advanceTimersByTimeAsync(10 * 60_000);
            expect(calls.length, String(status)).toBe(1);
        }
    });

    it("never piles up on a slow Laravel", async () => {
        answer = () => new Promise(() => {});
        for (let i = 0; i < 2000; i++) forward(API, body);
        expect(calls).toHaveLength(20);
        expect(load()).toEqual({ sending: 20, waiting: 1000 });
    });
});

describe("/ct-visit", () => {
    afterEach(() => {
        vi.unstubAllEnvs();
        vi.unstubAllGlobals();
    });

    it("answers the same empty 204 whatever was sent, and forwards good batches only, without the visitor's address", async () => {
        vi.stubEnv("ANALYTICS_INGEST_SECRET", SECRET);
        vi.resetModules();
        const { POST: post } = await import("@/pages/ct-visit");
        const sent: any[] = [];
        vi.stubGlobal("fetch", async (url: URL, init: any) => (sent.push([String(url), init]), new Response(null, { status: 202 })));
        const call = async (with_: Record<string, string>, text = body, locals: Record<string, unknown> = {}) => {
            const url = new URL("https://rokas.cashierthru.com/ct-visit");
            const request = new Request(url, { method: "POST", body: text, headers: { host: "rokas.cashierthru.com", "sec-fetch-site": "same-origin", "user-agent": PHONE, "x-real-ip": "41.33.22.11", ...with_ } });
            const res = await post({ request, url, locals: { apiBase: API, ...locals }, clientAddress: "127.0.0.1" } as any);
            expect([res.status, await res.text()]).toEqual([204, ""]);
        };
        await call({});
        expect(sent).toHaveLength(1);
        expect(JSON.stringify(sent)).not.toContain("41.33.22.11");
        await call({ "user-agent": "curl/8" });
        await call({ "sec-fetch-site": "cross-site" });
        await call({}, "x".repeat(9000));
        await call({}, "hello");
        await call({}, body, { tenantUnknown: true });
        vi.stubEnv("ANALYTICS_INGEST_SECRET", "");
        vi.spyOn(console, "error").mockImplementation(() => {});
        await call({});
        expect(sent).toHaveLength(1);
        expect(POST).toBeTypeOf("function");
    });
});
