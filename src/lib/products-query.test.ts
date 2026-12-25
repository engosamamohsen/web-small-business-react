import { describe, expect, it } from "vitest";
import { filteredPageUrl, filtersFromParams, hasActiveFilters, productsUrl } from "./products-query";

const page = { pathname: "/", search: "?category=1-shoes&page=3&sort=name_asc" };

describe("filteredPageUrl", () => {
    it("keeps the category, goes back to page 1 and lands on the products", () => {
        expect(filteredPageUrl(page, { q: " حذاء ", minPrice: "100", maxPrice: "", sort: "price_asc" })).toBe(
            `/?category=1-shoes&sort=price_asc&q=${encodeURIComponent("حذاء")}&min_price=100#products`,
        );
    });

    it("clears every filter but not the category", () => {
        expect(filteredPageUrl({ pathname: "/", search: "?category=1-shoes&q=a&min_price=1&max_price=9&sort=price_asc" }, {})).toBe("/?category=1-shoes#products");
        expect(filteredPageUrl({ pathname: "/", search: "?q=a" }, {})).toBe("/#products");
    });
});

describe("brand filter", () => {
    it("goes from the page address to the API and back", () => {
        const params = new URLSearchParams("category=1-ac&brand=7");
        expect(filtersFromParams(params).brand).toBe("7");
        expect(productsUrl(params)).toBe("v1/product?category_id=1&brand_id=7&page=1&limit=10");
        expect(hasActiveFilters({ brand: "7" })).toBe(true);
        expect(filteredPageUrl({ pathname: "/", search: "?category=1-ac&page=2" }, { brand: "7" })).toBe("/?category=1-ac&brand=7#products");
        expect(filteredPageUrl({ pathname: "/", search: "?brand=7" }, {})).toBe("/#products");
    });

    it("ignores a brand that is not a number", () => {
        expect(productsUrl(new URLSearchParams("brand=<x>"))).toBe("v1/product?page=1&limit=10");
    });
});
