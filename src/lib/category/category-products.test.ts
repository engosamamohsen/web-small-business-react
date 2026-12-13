import { describe, expect, it } from "vitest";
import { CATEGORIES_URL, categoryHasProducts, withoutProductFields } from "./category-products";

describe("does a category have products", () => {
    it("asks the API for the light answer", () => {
        expect(CATEGORIES_URL).toBe("v1/categories?lite=1");
    });

    it("reads the light answer (has_products)", () => {
        expect(categoryHasProducts({ has_products: true })).toBe(true);
        expect(categoryHasProducts({ has_products: false })).toBe(false);
    });

    it("still reads the old answer (products_active), from a server that ignores lite=1", () => {
        expect(categoryHasProducts({ products_active: [{ id: 1 }] })).toBe(true);
        expect(categoryHasProducts({ products_active: [] })).toBe(false);
        expect(categoryHasProducts({ products_active: null })).toBe(false);
        expect(categoryHasProducts(null)).toBe(false);
        expect(categoryHasProducts(undefined)).toBe(false);
    });

    it("drops both product fields and keeps the rest", () => {
        expect(withoutProductFields({ id: 1, name: "الفراخ", has_products: true, subcategories: [] })).toEqual({ id: 1, name: "الفراخ", subcategories: [] });
        expect(withoutProductFields({ id: 2, name: "b", products_active: [{ id: 9 }] })).toEqual({ id: 2, name: "b" });
    });
});
