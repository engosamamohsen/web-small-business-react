import { describe, expect, it } from "vitest";
import { readFileSync } from "node:fs";
import { indexNowKey, indexNowKeyFile } from "@/lib/indexnow-key";
import { classifyProductResponse } from "@/lib/product-lookup";

describe("IndexNow key file (SG1)", () => {
    const KEY = "a1B2c3D4-e5F6g7H8";

    it("serves only the configured key, only at its own path", () => {
        expect(indexNowKey({ INDEXNOW_KEY: KEY })).toBe(KEY);
        expect(indexNowKeyFile(KEY, KEY)).toBe(KEY);
        expect(indexNowKeyFile("robots", KEY)).toBeNull();
        expect(indexNowKeyFile("a1B2c3D4", KEY)).toBeNull();
        expect(indexNowKeyFile(undefined, KEY)).toBeNull();
    });

    it("no or invalid key: always 404", () => {
        for (const bad of [undefined, "", "short", "has space here", "bad_char_underscore", "x".repeat(129)]) {
            const key = indexNowKey({ INDEXNOW_KEY: bad });
            expect(key).toBeNull();
            expect(indexNowKeyFile("anything", key)).toBeNull();
        }
        expect(indexNowKey(undefined)).toBeNull();
    });

    it("the route never answers on deleted stores or shipping sites", () => {
        const route = readFileSync(new URL("../pages/[indexnowKey].txt.ts", import.meta.url), "utf8");
        expect(route).toContain("locals.storeMissing");
        expect(route).toContain('locals.siteKind === "shipping"');
    });
});

describe("product page status for hidden and deleted products (SG1 / D1)", () => {
    it("hidden products answer 404, products deleted for good 410; older APIs are unchanged", () => {
        expect(classifyProductResponse({ ok: true, status: 200, data: { data: { id: 5 }, visibility: "hidden" } })).toEqual({ kind: "hidden" });
        expect(classifyProductResponse({ ok: true, status: 200, data: { data: { id: 5 }, visibility: "public" } })).toEqual({ kind: "found", product: { id: 5 } });
        expect(classifyProductResponse({ ok: true, status: 200, data: { data: { id: 5 } } })).toEqual({ kind: "found", product: { id: 5 } });
        expect(classifyProductResponse({ ok: false, status: 404, data: null, errorBody: { gone: true } })).toEqual({ kind: "gone" });
        expect(classifyProductResponse({ ok: false, status: 404, data: null, errorBody: { gone: false } })).toEqual({ kind: "missing" });
        expect(classifyProductResponse({ ok: false, status: 404, data: null, errorBody: "Not found" })).toEqual({ kind: "missing" });
        expect(classifyProductResponse({ ok: false, status: 404 })).toEqual({ kind: "missing" });
    });

    it("a product of a category switched off for the website stays found (200) but unlisted (SG1 / F4)", () => {
        expect(classifyProductResponse({ ok: true, status: 200, data: { data: { id: 5 }, visibility: "public", listed: false } }))
            .toStrictEqual({ kind: "found", product: { id: 5 }, unlisted: true });
        expect(classifyProductResponse({ ok: true, status: 200, data: { data: { id: 5 }, visibility: "public", listed: true } }))
            .toStrictEqual({ kind: "found", product: { id: 5 } });
        // Older APIs without the key: listed, exactly as before
        expect(classifyProductResponse({ ok: true, status: 200, data: { data: { id: 5 }, visibility: "public" } }))
            .toStrictEqual({ kind: "found", product: { id: 5 } });
        // Hidden still wins (404)
        expect(classifyProductResponse({ ok: true, status: 200, data: { data: { id: 5 }, visibility: "hidden", listed: false } }))
            .toStrictEqual({ kind: "hidden" });
    });

    it("the product page marks an unlisted product noindex and still renders it", () => {
        const page = readFileSync(new URL("../pages/product/[...slug].astro", import.meta.url), "utf8");
        expect(page).toContain("const unlisted = lookup.unlisted === true;");
        expect(page).toContain("noindex={unlisted}");
        // No status change or redirect for it: only missing/hidden (404), gone (410) and unavailable (503) rewrite
        expect(page).not.toMatch(/unlisted[^\n]*Astro\.(rewrite|redirect)/);
    });

    it("both product routes map hidden to 404 and gone to 410", () => {
        for (const path of ["../pages/product/[...slug].astro", "../pages/products/[slug].astro"]) {
            const page = readFileSync(new URL(path, import.meta.url), "utf8");
            expect(page).toContain('lookup.kind === "missing" || lookup.kind === "hidden"');
            expect(page).toContain('return Astro.rewrite("/gone")');
        }
        const gone = readFileSync(new URL("../pages/gone.astro", import.meta.url), "utf8");
        expect(gone).toContain("Astro.response.status = 410");
        expect(gone).toContain("noindex");
    });
});
