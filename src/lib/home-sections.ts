// Home page layout (dashboard → Website settings → Home page layout; Laravel App\Support\Storefront\HomeLayout,
// docs/home-layout.md, owner decisions 2026-11-29). Every theme, Classic included (H1) and Salon (its rows sit in
// its own home page), only when the owner picks "sections"; anything missing or unknown means the catalog home as before.
//
//  • catalog (default): the category row and the paginated products, unchanged.
//  • sections: GET v1/home-sections → an Offers row (H2: sections only) and one row per chosen category, up to 10
//    products each, with "More" opening the listing page (/?category=…, /?offer=1, /?view=all). The listing page has
//    a categories dropdown, the filters and the paginated products.

import type { ProductType } from "@/lib/types";
import { categoryPagePath } from "@/lib/category/category-param";

export type HomeLayout = "catalog" | "sections";

export interface HomeCategory {
    id: number;
    name: string;
    slug?: string | null;
    icon?: string | null;
}

export interface HomeRow {
    total: number;
    products: ProductType[];
}

export interface HomeSection extends HomeRow {
    category: HomeCategory;
}

export interface HomeSectionsData {
    offers: HomeRow | null;
    sections: HomeSection[];
}

/**
 * The rows' address. card=1: without the texts only the product page shows (an older API ignores it and sends all).
 * The Bistro menu rows show each product's description, so they ask for the full answer.
 */
export const homeSectionsUrl = (productsLayout: string): string =>
    productsLayout === "menu" ? "v1/home-sections" : "v1/home-sections?card=1";
export const OFFERS_PATH = "/?offer=1";
export const ALL_PRODUCTS_PATH = "/?view=all";

/** The layout from the setting-profile data; unknown or missing values give the catalog home page. */
export function homeLayoutFrom(settings: { home_layout?: unknown } | null | undefined): HomeLayout {
    return settings?.home_layout === "sections" ? "sections" : "catalog";
}

/**
 * True when the page shows a product list instead of the sections: a category, an offer, a search, a filter, a
 * page number or "all products" is in the URL.
 */
export function isListingView(params: URLSearchParams): boolean {
    return ["category", "sub_category", "q", "offer", "view", "page", "min_price", "max_price", "sort", "brand"].some(
        (key) => (params.get(key) ?? "").trim() !== "",
    );
}

function row(value: any): HomeRow | null {
    if (!value || !Array.isArray(value.products) || value.products.length === 0) return null;
    return { total: Number(value.total) || value.products.length, products: value.products };
}

/** The rows from a GET v1/home-sections response ({data: {layout, offers, sections}}); empty on any failure. */
export function homeSectionsFrom(response: { ok?: boolean; data?: any } | null | undefined): HomeSectionsData {
    const data = response?.ok ? response?.data?.data : null;
    if (!data || data.layout !== "sections") return { offers: null, sections: [] };
    const sections: HomeSection[] = (Array.isArray(data.sections) ? data.sections : [])
        .map((s: any) => {
            const r = row(s);
            const id = Number(s?.category?.id);
            return r && id && s?.category?.name ? { ...r, category: { ...s.category, id } } : null;
        })
        .filter(Boolean) as HomeSection[];
    return { offers: row(data.offers), sections };
}

export function hasHomeSections(data: HomeSectionsData): boolean {
    return Boolean(data.offers) || data.sections.length > 0;
}

export const sectionPath = (category: HomeCategory) => categoryPagePath(category);

/** The listing page's title: the picked category, the offers, a search or all products. */
export function listingTitle(
    params: URLSearchParams,
    categories: { id?: number | string; name?: string }[],
    fallback: string,
): string {
    const id = params.get("category")?.match(/^(\d+)/)?.[1];
    const category = id ? categories.find((c) => String(c.id) === id) : undefined;
    const subId = params.get("sub_category")?.match(/^(\d+)/)?.[1];
    const sub = subId ? (category as { subcategories?: { id?: number | string; name?: string }[] } | undefined)?.subcategories?.find((s) => String(s.id) === subId) : undefined;
    if (sub?.name) return sub.name;
    if (category?.name) return category.name;
    if (params.get("offer") === "1") return HOME_STRINGS.offers;
    return fallback;
}

export const HOME_STRINGS = {
    offers: "العروض",
    more: "المزيد",
    moreLabel: (name: string) => `كل منتجات ${name}`,
    allProducts: "كل المنتجات",
    browseAll: "تصفّح كل المنتجات",
    prevLabel: (name: string) => `منتجات ${name} السابقة`,
    nextLabel: (name: string) => `منتجات ${name} التالية`,
    pickCategory: "القسم",
    subCategories: "الأقسام الفرعية",
    home: "الرئيسية",
} as const;
