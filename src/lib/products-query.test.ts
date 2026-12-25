import { describe, expect, it } from "vitest";
import { filteredPageUrl } from "./products-query";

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
