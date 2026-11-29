import { describe, expect, it } from "vitest";
import { buildPager, pageHref } from "./pager";

const pages = (p: ReturnType<typeof buildPager>) =>
    p!.items.map((i) => (i.kind === "gap" ? "…" : i.current ? `[${i.page}]` : String(i.page)));

describe("pageHref", () => {
    it("keeps the other parameters and drops page 1", () => {
        const params = new URLSearchParams("category=2-x&page=3&sort=price_asc");
        expect(pageHref(params, 1)).toBe("/?category=2-x&sort=price_asc#products");
        expect(pageHref(params, 2)).toBe("/?category=2-x&page=2&sort=price_asc#products");
        expect(pageHref(new URLSearchParams(), 1)).toBe("/#products");
        // search, price, sort, limit and the listing kinds are kept
        const all = new URLSearchParams("q=شيبورد&min_price=10&max_price=90&sort=price_desc&limit=20&offer=1");
        const next = new URL(pageHref(all, 2), "https://store.test");
        expect(Object.fromEntries(next.searchParams)).toEqual({
            q: "شيبورد", min_price: "10", max_price: "90", sort: "price_desc", limit: "20", offer: "1", page: "2",
        });
    });
});

describe("buildPager", () => {
    it("is null for a single page", () => {
        expect(buildPager(new URLSearchParams(), 1, 1)).toBeNull();
        expect(buildPager(new URLSearchParams(), 1, 0)).toBeNull();
    });

    it("lists every page of a short list", () => {
        const p = buildPager(new URLSearchParams("category=2-x"), 1, 3);
        expect(pages(p)).toEqual(["[1]", "2", "3"]);
        expect(p!.prev).toBeNull();
        expect(p!.next).toBe("/?category=2-x&page=2#products");
    });

    it("skips far pages with a gap", () => {
        expect(pages(buildPager(new URLSearchParams(), 6, 12))).toEqual(["1", "…", "5", "[6]", "7", "…", "12"]);
        expect(pages(buildPager(new URLSearchParams(), 3, 12))).toEqual(["1", "2", "[3]", "4", "…", "12"]);
    });

    it("keeps the current page within range", () => {
        const p = buildPager(new URLSearchParams("page=99"), 99, 3);
        expect(pages(p)).toEqual(["1", "2", "[3]"]);
        expect(p!.next).toBeNull();
        expect(p!.prev).toBe("/?page=2#products");
    });
});
