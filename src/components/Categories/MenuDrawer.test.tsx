import { afterEach, describe, expect, it, vi } from "vitest";
import { renderToStaticMarkup } from "react-dom/server";

vi.mock("./CategorySwiper", () => ({ scrollToProducts: () => {} }));
vi.mock("@/components/Categories/CategorySwiper", () => ({ scrollToProducts: () => {} }));
vi.mock("./SubCategories", () => ({
  default: ({ categories }: { categories: { name: string }[] }) => <div data-testid="subrow">{categories.map((c) => c.name).join(",")}</div>,
}));

import MenuDrawer from "./MenuDrawer";

afterEach(() => vi.unstubAllGlobals());

const DATA = [
  { id: 10, name: "مشويات", slug: "grills", icon: "", subcategories: [{ id: 11, name: "فراخ", slug: "chicken", icon: "" }, { id: 12, name: "لحوم", slug: null, icon: "" }] },
  { id: 20, name: "مشروبات", slug: null, icon: "", subcategories: [] },
] as any;

const render = (subDisplay: "default" | "dropdown" | "expanded", category: string | null = null, sub: string | null = null) =>
  renderToStaticMarkup(<MenuDrawer categories={DATA} subDisplay={subDisplay} initialCategory={category} initialSubCategory={sub} />);

/** The panel's links as text (the category photo or initial removed), optionally only the ones marked current. */
const links = (html: string, currentOnly = false) =>
  [...html.matchAll(/<a class="ct-menupanel__link"([^>]*)>(.*?)<\/a>/g)]
    .filter((m) => !currentOnly || m[1].includes('aria-current="true"'))
    .map((m) => m[2].replace(/<span class="ct-menupanel__initial"[^>]*>.*?<\/span>/g, "").replace(/<[^>]+>/g, "").trim());

describe("the vertical menu (server HTML)", () => {
  it("draws the panel closed, under the id the header's button points at", () => {
    const html = render("default", "10-grills");
    expect(html).toMatch(/id="ct-menupanel" class="ct-menupanel" role="dialog" aria-modal="true"/);
    expect(html).not.toMatch(/class="ct-menupanel"[^>]*data-open/);
    expect(html).toMatch(/class="ct-menupanel"[^>]*inert/);
    // The button itself lives in the header (Header.tsx), not above the products
    expect(html).not.toContain('aria-haspopup="dialog"');
  });

  it("names the category on screen above the products, only once one is picked", () => {
    expect(render("default", "10-grills")).toMatch(/class="ct-menucurrent__name">مشويات</);
    expect(render("expanded", "10", "11-chicken")).toMatch(/class="ct-menucurrent__name">مشويات · فراخ</);
    expect(render("default")).not.toContain("ct-menucurrent");
  });

  it("puts every category in the panel as a real link, All first", () => {
    const html = render("default");
    expect(links(html)).toEqual(["الكل", "مشويات", "مشروبات"]);
    expect(decodeURIComponent(html)).toContain('href="/?category=10-مشويات"');
  });

  it("as now: no sub-categories in the panel, the picked category's row under the button", () => {
    expect(render("default", "10-grills")).toContain('data-testid="subrow">فراخ,لحوم<');
    expect(render("default")).not.toContain("subrow");
    expect(render("default", "10-grills")).not.toContain("ct-menupanel__sublist");
  });

  it("show all: sub-categories always listed under their category, with no chevron", () => {
    const html = render("expanded");
    // A category with sub-categories: "الكل" (the whole category) first, then its sub-categories
    expect(links(html)).toEqual(["الكل", "مشويات", "الكل", "فراخ", "لحوم", "مشروبات"]);
    expect(html).toContain('aria-label="كل مشويات"');
    expect(html).not.toContain("ct-menupanel__toggle");
    expect(html).not.toContain("subrow");
    expect(decodeURIComponent(html)).toContain("sub_category=11-chicken");
  });

  it("dropdown: a chevron only on categories that have sub-categories, the one on screen open", () => {
    const closed = render("dropdown");
    expect((closed.match(/class="ct-menupanel__toggle"/g) ?? []).length).toBe(1);
    expect(closed).toMatch(/aria-expanded="false" aria-controls="[^"]*-subs-10"/);
    expect(closed).not.toMatch(/class="ct-collapse" data-open/);

    const open = render("dropdown", "10-grills");
    expect(open).toMatch(/aria-expanded="true" aria-controls="[^"]*-subs-10"/);
    expect(open).toMatch(/class="ct-collapse" data-open=""/);
  });

  it("dropdown: the category's name opens its list (All + sub-categories) and keeps its real link", () => {
    const html = render("dropdown");
    // The name of a category with sub-categories controls the list, like the chevron
    expect(html).toMatch(/<a class="ct-menupanel__link" href="\/\?category=10-[^"]*" aria-expanded="false" aria-controls="[^"]*-subs-10"/);
    expect(links(html)).toEqual(["الكل", "مشويات", "الكل", "فراخ", "لحوم", "مشروبات"]);
    // A category without sub-categories still filters straight away
    expect(html).not.toMatch(/href="\/\?category=20[^"]*" aria-expanded/);
  });

  it("dropdown and show all: the whole category on screen marks its All, not the name above it", () => {
    expect(links(render("dropdown", "10-grills"), true)).toEqual(["الكل"]);
    expect(render("dropdown", "10-grills")).toMatch(/aria-label="كل مشويات" aria-current="true"/);
    expect(links(render("expanded", "10", "11-chicken"), true)).toEqual(["فراخ"]);
  });

  it("marks the category or sub-category on screen", () => {
    expect(links(render("expanded", "10", "12"), true)).toEqual(["لحوم"]);
    expect(links(render("expanded", "20"), true)).toEqual(["مشروبات"]);
    expect(links(render("expanded"), true)).toEqual(["الكل"]);
  });

  it("gives the browser the same first HTML as the server (hydration)", () => {
    for (const [category, sub] of [["10-grills", "11-chicken"], ["20", null], [null, null]] as const) {
      const server = render("dropdown", category, sub);
      const search = new URLSearchParams();
      if (category) search.set("category", category);
      if (sub) search.set("sub_category", sub);
      vi.stubGlobal("window", { location: { pathname: "/", search: `?${search}` } });
      const browser = render("dropdown", category, sub);
      vi.unstubAllGlobals();
      expect(browser).toBe(server);
    }
  });

  it("on other pages (inPlace off) draws the same real links, which open the home page on that category", () => {
    const home = render("expanded");
    const elsewhere = renderToStaticMarkup(<MenuDrawer categories={DATA} subDisplay="expanded" inPlace={false} />);
    expect(elsewhere).toBe(home);
    expect(decodeURIComponent(elsewhere)).toContain('href="/?category=10-مشويات"');
  });

  it("draws nothing for a store without categories", () => {
    expect(renderToStaticMarkup(<MenuDrawer categories={[]} />)).toBe("");
  });
});
