import { describe, expect, it } from "vitest";
import fixtures from "./seo-urls.fixtures.json";
import { slugify } from "@/utils/utils";
import { buildProductPath } from "@/lib/product-url";
import { categoryPagePath } from "@/lib/category/category-param";

// SG1: the Laravel port (app/Support/Seo/SeoUrls.php) tells IndexNow which store addresses changed. Both repos test
// the same fixtures (Laravel: tests/fixtures/seo-urls.json), so the addresses never drift apart.
describe("SG1 address parity with Laravel's SeoUrls", () => {
    it("slugify", () => {
        for (const [input, output] of fixtures.slugify as [string, string][]) expect(slugify(input)).toBe(output);
    });

    it("product and category paths", () => {
        for (const [input, output] of fixtures.productPath as [{ id: number; name: string | null }, string][]) {
            expect(buildProductPath(input)).toBe(output);
        }
        for (const [input, output] of fixtures.categoryPath as [{ id: number; name: string | null }, string][]) {
            expect(categoryPagePath(input)).toBe(output);
        }
    });

    it("encodeURI", () => {
        for (const [input, output] of fixtures.encodeUri as [string, string][]) expect(encodeURI(input)).toBe(output);
    });
});
