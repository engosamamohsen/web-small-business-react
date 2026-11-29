import { afterEach, describe, expect, it, vi } from "vitest";

// CategorySwiper (scrollToProducts) pulls in swiper's style sheets; the unit-test config has no PostCSS
vi.mock("@/components/Categories/CategorySwiper", () => ({ scrollToProducts: () => {} }));

import { menuCategoriesFrom, menuSettingsFrom, selectSubCategory, showCategory, subCategoryHref, subcategoriesOf } from "./menu-layout";

afterEach(() => vi.unstubAllGlobals());

const parent = { id: 10, name: "مشويات", slug: "grills", icon: "", subcategories: [{ id: 11, name: "فراخ", slug: "chicken", icon: "" }] } as any;
const sub = parent.subcategories[0];

/** A browser address bar: records the last pushState address. */
function stubBrowser(search: string) {
  const pushed: string[] = [];
  vi.stubGlobal("window", {
    location: { pathname: "/", search },
    history: { pushState: (_s: unknown, _t: string, url: string) => pushed.push(url) },
  });
  return pushed;
}

describe("menu settings from the setting-profile data", () => {
  it("gives stores that never chose (or an older API) the original row", () => {
    for (const data of [null, undefined, {}, { menu_layout: null, subcategory_display: null }, { menu_layout: "diagonal", subcategory_display: "accordion" }]) {
      expect(menuSettingsFrom(data as any)).toEqual({ layout: "horizontal", subcategories: "default" });
    }
  });

  it("reads every saved choice", () => {
    expect(menuSettingsFrom({ menu_layout: "vertical", subcategory_display: "dropdown" })).toEqual({ layout: "vertical", subcategories: "dropdown" });
    expect(menuSettingsFrom({ menu_layout: "horizontal", subcategory_display: "expanded" })).toEqual({ layout: "horizontal", subcategories: "expanded" });
  });
});

describe("sub-category helpers", () => {
  it("lists sub-categories, also when the API sends null or nothing", () => {
    expect(subcategoriesOf(parent)).toHaveLength(1);
    expect(subcategoriesOf({ ...parent, subcategories: null })).toEqual([]);
    expect(subcategoriesOf(null)).toEqual([]);
  });

  it("links a sub-category to its parent's page filtered to it (a real link)", () => {
    expect(decodeURIComponent(subCategoryHref(parent, sub))).toBe("/?category=10-مشويات&sub_category=11-chicken");
    expect(subCategoryHref(parent, { id: 12, name: "x", slug: null } as any)).toMatch(/&sub_category=12$/);
  });
});

describe("picking from the menu (in place, no reload)", () => {
  it("shows a category and drops an old sub-category; All clears the filter", () => {
    const pushed = stubBrowser("?category=20&sub_category=21&page=3");
    showCategory(parent);
    showCategory(null);
    expect(pushed[0]).toBe("/?category=10-grills&page=1");
    expect(pushed[1]).toBe("/?page=1");
  });

  it("never unselects the category already shown (a printed menu doesn't toggle)", () => {
    const pushed = stubBrowser("?category=10-grills");
    showCategory(parent);
    expect(pushed[0]).toContain("category=10-grills");
  });

  it("picks a sub-category with its parent, and a second pick clears it", () => {
    const first = stubBrowser("?category=20");
    selectSubCategory(parent, sub);
    expect(first[0]).toBe("/?category=10-grills&page=1&sub_category=11-chicken");

    const again = stubBrowser("?category=10-grills&sub_category=11-chicken");
    selectSubCategory(parent, sub);
    expect(again[0]).toBe("/?category=10-grills&page=1");
  });
});

describe("the categories a menu lists", () => {
  it("keeps only categories with active products, without the products payload (like the home page)", () => {
    const res = { ok: true, data: { data: { data: [
      { id: 1, name: "a", products_active: [{ id: 9 }] },
      { id: 2, name: "b", products_active: [] },
      { id: 3, name: "c" },
    ] } } };
    expect(menuCategoriesFrom(res)).toEqual([{ id: 1, name: "a" }]);
    expect(menuCategoriesFrom(null)).toEqual([]);
    expect(menuCategoriesFrom({ ok: false })).toEqual([]);
  });
});
