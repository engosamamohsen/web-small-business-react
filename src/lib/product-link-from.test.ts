import { describe, expect, it, vi } from "vitest";
import { readFileSync } from "node:fs";
import { resolve } from "node:path";
import { productLinkFrom } from "./product-url";
import { bannerHref } from "@/components/Themed/ThemedHero";

vi.mock("@/components/Themed/themed.css", () => ({}));

// SEO step 1 (2026-12-13): banners and search results link to /product/{id}[/{name}], never the old /products/{slug}.
describe("product links from an id or an older slug", () => {
    it("uses the id, with the name when it is known", () => {
        expect(productLinkFrom({ id: 9, name: "فتة شاورما فراخ" })).toBe("/product/9/فتة-شاورما-فراخ");
        expect(productLinkFrom({ id: "12" })).toBe("/product/12");
    });

    it("reads the id from an older API slug", () => {
        expect(productLinkFrom({ slug: "ft-shaorma-frakh-8" })).toBe("/product/8");
        expect(productLinkFrom({ slug: "ft-shaorma-frakh-8", name: "فتة شاورما" })).toBe("/product/8/فتة-شاورما");
    });

    it("prefers the id over the slug", () => {
        expect(productLinkFrom({ id: 3, slug: "something-8" })).toBe("/product/3");
    });

    it("gives null when there is no id anywhere", () => {
        expect(productLinkFrom({ slug: "no-number" })).toBeNull();
        expect(productLinkFrom({})).toBeNull();
        expect(productLinkFrom({ id: "", slug: null })).toBeNull();
    });
});

describe("banner destinations", () => {
    it("legacy banner with only a slug goes to /product/{id}", () => {
        expect(bannerHref({ type: "product", slug: "kofta-7" })).toBe("/product/7");
    });

    it("product banner without any id falls through to the link or the products", () => {
        expect(bannerHref({ type: "product", slug: "no-number", link: "/?category=2" })).toBe("/?category=2");
        expect(bannerHref({ type: "product", slug: "no-number" })).toBe("#products");
    });

    it("no component builds the old /products/{slug} address any more", () => {
        for (const file of ["src/components/Hero/HeroContent.tsx", "src/components/Themed/ThemedHero.tsx", "src/layouts/Header/SearchBar.tsx"]) {
            expect(readFileSync(resolve(__dirname, "../..", file), "utf8")).not.toMatch(/\/products\/\$\{/);
        }
    });
});
