import { describe, expect, it } from "vitest";
import { hasHomeSections, homeLayoutFrom, homeSectionsFrom, homeSectionsUrl, isListingView, listingTitle } from "./home-sections";
import { productsUrl } from "./products-query";

const p = (q: string) => new URLSearchParams(q);

describe("home page layout setting", () => {
    it("is the catalog home unless the owner picked sections", () => {
        expect(homeLayoutFrom(null)).toBe("catalog");
        expect(homeLayoutFrom({})).toBe("catalog");
        expect(homeLayoutFrom({ home_layout: "grid" })).toBe("catalog");
        expect(homeLayoutFrom({ home_layout: "catalog" })).toBe("catalog");
        expect(homeLayoutFrom({ home_layout: "sections" })).toBe("sections");
    });

    it("asks for the light rows, except for the menu rows that show descriptions (Bistro)", () => {
        expect(homeSectionsUrl("grid")).toBe("v1/home-sections?card=1");
        expect(homeSectionsUrl("menu")).toBe("v1/home-sections");
    });

    it("shows the listing page for any category, offer, search, filter, page or all products", () => {
        expect(isListingView(p(""))).toBe(false);
        expect(isListingView(p("lang=en&theme_preview=souq"))).toBe(false);
        for (const q of ["category=3-x", "sub_category=4", "q=كيك", "offer=1", "view=all", "page=2", "min_price=5", "max_price=9", "sort=name", "brand=2"]) {
            expect(isListingView(p(q))).toBe(true);
        }
        expect(isListingView(p("q=%20"))).toBe(false);
    });

    it("sends offer=1 to the products API only when asked", () => {
        expect(productsUrl(p("offer=1"))).toContain("offer=1");
        expect(productsUrl(p("offer=yes"))).not.toContain("offer=");
        expect(productsUrl(p("category=3-x"))).toBe("v1/product?category_id=3&page=1&limit=10");
    });
});

describe("v1/home-sections response", () => {
    const product = (id: number) => ({ id, name: `p${id}`, price: 10 });
    const ok = (data: any) => ({ ok: true, data: { status: 200, data } });

    it("keeps the offers and the sections that have products, in order", () => {
        const data = homeSectionsFrom(ok({
            layout: "sections",
            offers: { total: 12, products: [product(1)] },
            sections: [
                { category: { id: 5, name: "مخبوزات", slug: "bread", icon: null }, total: 3, products: [product(2)] },
                { category: { id: 6, name: "فاضي" }, total: 0, products: [] },
                { category: { id: 7, name: "حلويات" }, total: 1, products: [product(3)] },
            ],
        }));
        expect(data.offers?.total).toBe(12);
        expect(data.sections.map((s) => s.category.id)).toEqual([5, 7]);
        expect(hasHomeSections(data)).toBe(true);
    });

    it("is empty for the catalog layout, a failed call or a broken body", () => {
        for (const r of [ok({ layout: "catalog", offers: null, sections: [] }), { ok: false }, null, ok(null), ok({ layout: "sections" })]) {
            const data = homeSectionsFrom(r as any);
            expect(data).toEqual({ offers: null, sections: [] });
            expect(hasHomeSections(data)).toBe(false);
        }
    });
});

describe("listing page title", () => {
    const cats = [{ id: 5, name: "مخبوزات" }];
    it("names the category, the offers, or falls back", () => {
        expect(listingTitle(p("category=5-bread"), cats, "منتجاتنا")).toBe("مخبوزات");
        expect(listingTitle(p("offer=1"), cats, "منتجاتنا")).toBe("العروض");
        expect(listingTitle(p("view=all"), cats, "منتجاتنا")).toBe("منتجاتنا");
        expect(listingTitle(p("category=99-x"), cats, "منتجاتنا")).toBe("منتجاتنا");
    });
    it("names the sub-category on its page", () => {
        const withSubs = [{ id: 5, name: "مخبوزات", subcategories: [{ id: 9, name: "كرواسون" }] }];
        expect(listingTitle(p("category=5-bread&sub_category=9-x"), withSubs, "منتجاتنا")).toBe("كرواسون");
        expect(listingTitle(p("category=5-bread&sub_category=77"), withSubs, "منتجاتنا")).toBe("مخبوزات");
    });
});
