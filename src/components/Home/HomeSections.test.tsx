import { describe, expect, it, vi } from "vitest";
import { renderToStaticMarkup } from "react-dom/server";

// themed.css can't load under vitest (PostCSS config); the card itself is the theme's, tested with the themes
vi.mock("@/components/Themed/ThemedProducts", () => ({
    ThemedCard: ({ product }: { product: { id: number; name: string } }) => <article className="ct-card">{product.name}</article>,
}));
import HomeSections from "./HomeSections";
import ListingBar from "./ListingBar";

const product = (id: number) => ({ id, name: `منتج ${id}`, price: 50, discount: 0, image: "", variations: [] }) as any;
const DATA = {
    offers: { total: 14, products: [product(1), product(2)] },
    sections: [{ category: { id: 5, name: "مخبوزات", slug: "bread" }, total: 2, products: [product(3), product(4)] }],
};

describe("home sections (server HTML)", () => {
    for (const classic of [true, false]) {
        it(`draws the offers row first, then a row per category, with links (${classic ? "classic" : "themed"} card)`, () => {
            const html = renderToStaticMarkup(<HomeSections data={DATA} classic={classic} />);
            const titles = [...html.matchAll(/<h2 class="ct-homesec__title"[^>]*><a href="([^"]+)">([^<]+)<\/a>/g)].map((m) => [m[1], m[2]]);
            expect(titles).toEqual([
                ["/?offer=1", "العروض"],
                ["/?category=5-مخبوزات", "مخبوزات"],
            ]);
            // "More" on every row; the total only when the row shows fewer than there are
            expect(html.match(/class="ct-homesec__more"/g)).toHaveLength(2);
            expect(html).toContain("(14)");
            expect(html).not.toContain("(2)");
            // every product is in the HTML (crawlable), one list item each
            expect(html.match(/class="ct-homesec__item"/g)).toHaveLength(4);
            expect(html).toContain('href="/?view=all"');
        });
    }

    it("has no offers row when there is none", () => {
        const html = renderToStaticMarkup(<HomeSections data={{ ...DATA, offers: null }} classic={false} />);
        expect(html).not.toContain("ct-homesec--offers");
        expect(html).not.toContain("/?offer=1");
    });
});

describe("listing bar", () => {
    const cats = [{ id: 5, name: "مخبوزات", slug: "bread", icon: "" }, { id: 6, name: "حلويات", slug: "", icon: "" }] as any;

    it("lists all products, the offers and every category, with the current one selected", () => {
        const html = renderToStaticMarkup(<ListingBar categories={cats} current="/?category=5-مخبوزات" offers title="مخبوزات" />);
        const options = [...html.matchAll(/<option value="([^"]*)"( selected="")?>([^<]*)<\/option>/g)].map((m) => [m[1], m[3], Boolean(m[2])]);
        expect(options).toEqual([
            ["/?view=all", "كل المنتجات", false],
            ["/?offer=1", "العروض", false],
            ["/?category=5-مخبوزات", "مخبوزات", true],
            ["/?category=6-حلويات", "حلويات", false],
        ]);
        expect(html).toContain('href="/"');
        expect(html).toContain('aria-current="page"');
    });

    it("leaves the offers out when the row is off", () => {
        const html = renderToStaticMarkup(<ListingBar categories={cats} current="/?view=all" offers={false} title="كل المنتجات" />);
        expect(html).not.toContain("/?offer=1");
    });

    it("makes the page's title its one <h1> (SEO round 3: the hero is hidden on listing pages)", () => {
        const html = renderToStaticMarkup(<ListingBar categories={cats} current="/?category=5-مخبوزات" offers title="مخبوزات" />);
        expect(html.match(/<h1\b/g)).toHaveLength(1);
        expect(html).toContain('<h1 aria-current="page" class="ct-listbar__title">مخبوزات</h1>');
    });
});
