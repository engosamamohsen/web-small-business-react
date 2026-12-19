// Menu layout (dashboard → Website settings → Menu layout; Laravel App\Support\Storefront\MenuLayout,
// docs/menu-layout.md, owner decisions 2026-11-29). The setting-profile API sends `menu_layout` and
// `subcategory_display`; anything missing or unknown means "as before", so stores that never chose (and an
// older API) render exactly the original category row.
//
//  • layout: "horizontal" = the theme's own row (unchanged) | "vertical" = a Menu button that opens a side panel.
//  • sub-categories: "default" = the row of sub-categories after a category is picked (as before) |
//    "dropdown" = a chevron opens them under their parent | "expanded" = always listed with their parent.

import type { CategoryType } from "@/lib/types";
import { currentSearch } from "@/lib/privacy/current-search";
import { categoryPagePath, categoryParam, isSelectedCategory } from "@/lib/category/category-param";
import { categoryHasProducts, withoutProductFields } from "@/lib/category/category-products";
import { scrollToProducts } from "@/components/Categories/CategorySwiper";

export type MenuLayout = "horizontal" | "vertical";
export type SubcategoryDisplay = "default" | "dropdown" | "expanded";

export interface MenuSettings {
    layout: MenuLayout;
    subcategories: SubcategoryDisplay;
}

export { MENU_OPEN_EVENT, MENU_PANEL_ID, MENU_STATE_EVENT } from "./menu-events";

export const DEFAULT_MENU: MenuSettings = { layout: "horizontal", subcategories: "default" };

/** The menu settings from the setting-profile data; unknown or missing values give the defaults. */
export function menuSettingsFrom(settings: { menu_layout?: unknown; subcategory_display?: unknown } | null | undefined): MenuSettings {
    const layout = settings?.menu_layout === "vertical" ? "vertical" : "horizontal";
    const sub = settings?.subcategory_display;
    const subcategories: SubcategoryDisplay = sub === "dropdown" || sub === "expanded" ? sub : "default";
    return { layout, subcategories };
}

/**
 * The categories a menu lists, from a v1/categories response ({data: {data: [...]}}): only those with active products,
 * without the heavy products payload. The same rule as the home page (src/pages/index.astro).
 */
export function menuCategoriesFrom(response: { ok?: boolean; data?: any } | null | undefined): CategoryType[] {
    const rows = response?.ok && Array.isArray(response?.data?.data?.data) ? response.data.data.data : [];
    return rows
        .filter((category: any) => categoryHasProducts(category))
        .map((category: any) => withoutProductFields(category) as CategoryType);
}

/** The active sub-categories of a category (the API may send null or leave the key out). */
export function subcategoriesOf(category: CategoryType | null | undefined): CategoryType[] {
    return Array.isArray(category?.subcategories) ? (category!.subcategories as CategoryType[]) : [];
}

/** The real address of a sub-category: its parent's page filtered to it (search engines can follow it). */
export function subCategoryHref(parent: CategoryType, sub: CategoryType): string {
    const param = categoryParam(sub);
    const base = categoryPagePath(parent);
    return param ? `${base}${base.includes("?") ? "&" : "?"}sub_category=${encodeURIComponent(param)}` : base;
}

/**
 * Shows one category (or every product for null) in place, from the vertical Menu panel. Unlike the row's
 * chips it never toggles: picking the category already shown keeps it, as a printed menu would.
 */
export function showCategory(category: CategoryType | null, scrollTop = 140): void {
    const sp = new URLSearchParams(currentSearch());
    const next = category ? categoryParam(category) : "";
    sp.delete("sub_category");
    sp.set("page", "1");
    if (next) sp.set("category", next);
    else sp.delete("category");
    window.history.pushState({}, "", `${window.location.pathname}?${sp}`);
    scrollToProducts({ elementId: "products", top: scrollTop });
}

/**
 * Filters the products to one sub-category in place (pushState, no reload), with its parent as the category,
 * the same mechanics as the sub-category row (SubCategories.tsx). Picking the selected one again clears it.
 */
export function selectSubCategory(parent: CategoryType, sub: CategoryType, scrollTop = 140): void {
    const sp = new URLSearchParams(currentSearch());
    const parentParam = categoryParam(parent);
    const subParam = categoryParam(sub);
    sp.set("page", "1");
    if (isSelectedCategory(sp.get("sub_category"), sub) && isSelectedCategory(sp.get("category"), parent)) {
        sp.delete("sub_category");
    } else {
        if (parentParam) sp.set("category", parentParam);
        if (subParam) sp.set("sub_category", subParam);
    }
    window.history.pushState({}, "", `${window.location.pathname}?${sp}`);
    scrollToProducts({ elementId: "products", top: scrollTop });
}
