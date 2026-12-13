import { describe, expect, it } from "vitest";
import { categoryHeadingFor, categoryHeadingFrom } from "./category-heading";

describe("a category page's main heading", () => {
    const heading = { category: "1-الفراخ", name: "الفراخ" };

    it("is the category's name on that category's address", () => {
        expect(categoryHeadingFor(heading, new URLSearchParams("category=1-الفراخ"))).toBe("الفراخ");
        expect(categoryHeadingFor(heading, new URLSearchParams("category=1-الفراخ&page=2"))).toBe("الفراخ");
    });

    it("goes away when the visitor switches to another category or to all products", () => {
        expect(categoryHeadingFor(heading, new URLSearchParams("category=2-اللحوم"))).toBeNull();
        expect(categoryHeadingFor(heading, new URLSearchParams(""))).toBeNull();
        expect(categoryHeadingFor(null, new URLSearchParams("category=1-الفراخ"))).toBeNull();
    });

    it("exists only for a known category with a name", () => {
        expect(categoryHeadingFrom("1-الفراخ", { name: "  الفراخ " })).toEqual(heading);
        expect(categoryHeadingFrom("1-الفراخ", { name: "" })).toBeNull();
        expect(categoryHeadingFrom("1-الفراخ", null)).toBeNull();
        expect(categoryHeadingFrom(undefined, { name: "الفراخ" })).toBeNull();
    });
});
