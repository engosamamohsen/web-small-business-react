import { describe, it, expect } from "vitest";
import {
    decideIndexing,
    emptySitemapResponse,
    hidesSitemap,
    INDEXING_MAX_AGE_SECONDS,
    isSeoFile,
    pageRobots,
    QA_ROBOTS,
    robotsTxt,
    suspendedHeaders,
    withIndexingHeaders,
} from "./indexing";
import { storeUnavailableStatus } from "./store-status";
import { GET as robotsGet } from "../pages/robots.txt";
import { GET as sitemapGet } from "../pages/sitemap.xml";

const ORIGIN = "https://omohsen.cashierthru.com";

describe("decideIndexing: one ordered rule (R1 + Q1, gate G5)", () => {
    it("a missing store is missing, whatever QA mode says", () => {
        expect(decideIndexing({ access: "missing", neverIndex: true })).toBe("missing");
        expect(decideIndexing({ access: "missing", neverIndex: false })).toBe("missing");
    });

    it("suspension always wins over QA mode", () => {
        expect(decideIndexing({ access: "expired", neverIndex: true })).toBe("suspended");
        expect(decideIndexing({ access: "expired", neverIndex: false })).toBe("suspended");
    });

    it("QA mode only applies to an open store of a known tenant", () => {
        expect(decideIndexing({ access: "open", neverIndex: true })).toBe("qa");
        expect(decideIndexing({ access: "open", neverIndex: true, tenantUnknown: true })).toBe("normal");
        expect(decideIndexing({ access: "open", neverIndex: false })).toBe("normal");
        expect(decideIndexing({ access: "open" })).toBe("normal");
    });
});

describe("robots.txt (R1, Q1)", () => {
    for (const state of ["suspended", "qa"] as const) {
        it(`${state}: 200, text/plain, crawlable, no Sitemap line, never cached`, async () => {
            const res = robotsTxt(ORIGIN, state);
            const body = await res.text();
            expect(res.status).toBe(200);
            expect(res.headers.get("Content-Type")).toBe("text/plain; charset=utf-8");
            expect(res.headers.get("Cache-Control")).toBe("no-store");
            expect(body).toContain("User-agent: *");
            expect(body).not.toMatch(/^Disallow:\s*\/\s*$/m); // never "Disallow: /"
            expect(body).not.toMatch(/^Sitemap:/m);
        });
    }

    it("normal: the Sitemap line and at most 30 s of HTTP caching", async () => {
        const res = robotsTxt(ORIGIN, "normal");
        const body = await res.text();
        expect(res.status).toBe(200);
        expect(body).toContain(`Sitemap: ${ORIGIN}/sitemap.xml`);
        expect(body).not.toMatch(/^Disallow:\s*\/\s*$/m);
        expect(res.headers.get("Cache-Control")).toBe(`public, max-age=${INDEXING_MAX_AGE_SECONDS}`);
        expect(INDEXING_MAX_AGE_SECONDS).toBeLessThanOrEqual(30);
    });

    it("the robots.txt route follows the request's indexing state", async () => {
        const request = new Request(`${ORIGIN}/robots.txt`);
        const url = new URL(request.url);
        for (const [state, hasSitemap] of [["qa", false], ["suspended", false], ["normal", true]] as const) {
            const res = await (robotsGet as any)({ request, url, locals: { indexing: state } });
            expect(/^Sitemap:/m.test(await res.text())).toBe(hasSitemap);
        }
    });
});

describe("sitemap.xml (R1, Q1)", () => {
    it("is a valid empty urlset with 200, application/xml and no-store", async () => {
        const res = emptySitemapResponse();
        const body = await res.text();
        expect(res.status).toBe(200);
        expect(res.headers.get("Content-Type")).toBe("application/xml; charset=utf-8");
        expect(res.headers.get("Cache-Control")).toBe("no-store");
        expect(body.startsWith('<?xml version="1.0" encoding="UTF-8"?>')).toBe(true);
        expect(body).toContain('<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">');
        expect(body).toContain("</urlset>");
        expect(body).not.toContain("<url>");
    });

    it("the sitemap route answers empty for qa and suspended BEFORE any cache or API call", async () => {
        const request = new Request(`${ORIGIN}/sitemap.xml`);
        const url = new URL(request.url);
        for (const state of ["qa", "suspended"] as const) {
            // apiBase points nowhere: a real build would fail, so an empty 200 proves nothing was fetched or cached
            const res = await (sitemapGet as any)({ request, url, locals: { indexing: state, apiBase: "http://127.0.0.1:9/api/" } });
            expect(res.status).toBe(200);
            expect(await res.text()).not.toContain("<url>");
            expect(res.headers.get("Cache-Control")).toBe("no-store");
        }
        expect(hidesSitemap("normal")).toBe(false);
        expect(hidesSitemap(undefined)).toBe(false);
    });
});

describe("suspended pages (R1)", () => {
    it("503 for a suspended store, 404 for a missing one, 404 when opened directly on an open store", () => {
        expect(storeUnavailableStatus(false, true)).toBe(503);
        expect(storeUnavailableStatus(true, true)).toBe(404);
        expect(storeUnavailableStatus(true)).toBe(404);
        expect(storeUnavailableStatus(false)).toBe(404);
    });

    it("no-store, and Retry-After only for a known recovery time", () => {
        expect(suspendedHeaders(null)).toEqual({ "Cache-Control": "no-store" });
        expect(suspendedHeaders(undefined)).toEqual({ "Cache-Control": "no-store" });
        expect(suspendedHeaders(0)).toEqual({ "Cache-Control": "no-store" });
        expect(suspendedHeaders(3600)).toEqual({ "Cache-Control": "no-store", "Retry-After": "3600" });
    });

    it("robots.txt and sitemap.xml are the only paths that keep their own answer", () => {
        expect(isSeoFile("/robots.txt")).toBe(true);
        expect(isSeoFile("/sitemap.xml")).toBe(true);
        expect(isSeoFile("/google-merchant.xml")).toBe(true);
        expect(isSeoFile("/")).toBe(false);
        expect(isSeoFile("/product/1/x")).toBe(false);
        expect(isSeoFile("/robots.txt/x")).toBe(false);
    });
});

describe("QA pages (Q1)", () => {
    it("meta robots: noindex, nofollow for QA whatever the page asked; unchanged otherwise", () => {
        expect(pageRobots("qa", false)).toBe(QA_ROBOTS);
        expect(pageRobots("qa", true)).toBe(QA_ROBOTS);
        expect(pageRobots("normal", false)).toBe("index, follow");
        expect(pageRobots("normal", true)).toBe("noindex, follow");
        expect(pageRobots(undefined, false)).toBe("index, follow");
    });

    it("adds X-Robots-Tag and no-store to QA pages only", async () => {
        const qa = await withIndexingHeaders(new Response("<html></html>", { headers: { "Content-Type": "text/html" } }), "qa", "/product/1/x");
        expect(qa.headers.get("X-Robots-Tag")).toBe("noindex, nofollow");
        expect(qa.headers.get("Cache-Control")).toBe("no-store");

        const normal = await withIndexingHeaders(new Response("<html></html>"), "normal", "/");
        expect(normal.headers.get("X-Robots-Tag")).toBeNull();
        expect(normal.headers.get("Cache-Control")).toBeNull();

        // robots.txt / sitemap.xml set their own headers
        const robots = await withIndexingHeaders(new Response("x", { headers: { "Cache-Control": "no-store" } }), "qa", "/robots.txt");
        expect(robots.headers.get("X-Robots-Tag")).toBeNull();
    });

    it("works on responses with immutable headers (copies them)", async () => {
        const frozen = Response.redirect("https://example.com/", 301);
        const res = await withIndexingHeaders(frozen, "qa", "/");
        expect(res.status).toBe(301);
        expect(res.headers.get("X-Robots-Tag")).toBe("noindex, nofollow");
    });
});
