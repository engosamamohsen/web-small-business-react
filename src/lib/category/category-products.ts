// ─── Does a category have products? (SEO round 3, phase 4) ─────────────────────────────────────────────────────
//
// v1/categories used to send every category with its full `products_active` list (2 MB for a store with thousands
// of products), only so the storefront could tell which categories have products. `?lite=1` makes the API send
// `has_products` (true/false) instead. A server that does not know lite=1 yet answers as before, so both answers
// are read the same way here and the storefront works with either.

/** The categories address the storefront asks for. */
export const CATEGORIES_URL = "v1/categories?lite=1";

/** Does this category have active products? (lite answer: has_products; old answer: products_active) */
export function categoryHasProducts(category: { has_products?: unknown; products_active?: unknown } | null | undefined): boolean {
    if (typeof category?.has_products === "boolean") return category.has_products;
    return Array.isArray(category?.products_active) && category.products_active.length > 0;
}

/**
 * The category without the product fields, for the pages and islands (they never needed them). Its sub-categories lose
 * their picture address: no menu shows one, and it is printed once per sub-category.
 */
export function withoutProductFields<T extends Record<string, any>>(category: T): Omit<T, "has_products" | "products_active"> {
    const { has_products: _hasProducts, products_active: _products, ...rest } = category;
    if (!Array.isArray(rest.subcategories)) return rest;
    return { ...rest, subcategories: rest.subcategories.map(({ icon: _icon, ...sub }: Record<string, any>) => sub) };
}
