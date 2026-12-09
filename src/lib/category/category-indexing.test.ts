import { describe, expect, it } from "vitest";
import { readFileSync } from "node:fs";
import { isUnlistedCategoryRequest, listedCategoryIds } from "@/lib/category/category-indexing";

// v1/categories as the storefront receives it: { status, message, data: { data: [...] } } inside fetchHook's data
const answer = (ids: number[]) => ({ ok: true, data: { status: true, data: { data: ids.map((id) => ({ id, name: `c${id}` })) } } });

describe("hidden / unknown category pages are noindex (SG1 / F4)", () => {
    it("a category the API lists keeps its tags", () => {
        expect(isUnlistedCategoryRequest("7-pizza", answer([3, 7]))).toBe(false);
        expect(isUnlistedCategoryRequest("7", answer([3, 7]))).toBe(false);
        expect(isUnlistedCategoryRequest("7-old-name", answer([7]))).toBe(false);
    });

    it("a hidden, unknown or deleted category is noindex", () => {
        expect(isUnlistedCategoryRequest("9-hidden-line", answer([3, 7]))).toBe(true);
        expect(isUnlistedCategoryRequest("999999", answer([3, 7]))).toBe(true);
        expect(isUnlistedCategoryRequest("not-an-id", answer([3, 7]))).toBe(true);
        expect(isUnlistedCategoryRequest("9", answer([]))).toBe(true);
    });

    it("no ?category=: nothing changes", () => {
        for (const param of [undefined, null, ""]) expect(isUnlistedCategoryRequest(param, answer([3]))).toBe(false);
    });

    it("an API failure never makes a category page noindex", () => {
        for (const failed of [null, undefined, { ok: false, status: 503 }, { ok: false, status: 429, data: null },
            { ok: true, data: null }, { ok: true, data: { data: null } }, { ok: true, data: { data: { data: "x" } } }]) {
            expect(isUnlistedCategoryRequest("9-anything", failed as any)).toBe(false);
            expect(listedCategoryIds(failed as any)).toBeNull();
        }
    });

    it("the home page wires it to noindex (no canonical) and keeps answering 200", () => {
        const page = readFileSync(new URL("../../pages/index.astro", import.meta.url), "utf8");
        expect(page).toContain("isUnlistedCategoryRequest(categoryParam, categoriesResponse)");
        expect(page).toMatch(/noindex=\{unlistedCategory\}/);
        expect(page).toMatch(/canonical=\{unlistedCategory \? undefined : /);
        expect(page).not.toMatch(/unlistedCategory[^\n]*(Astro\.response\.status|Astro\.rewrite|Astro\.redirect)/);
    });
});
