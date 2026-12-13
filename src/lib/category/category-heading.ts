// ─── A category page's main heading (SEO round 3, owner decision D1 2026-12-13) ─────────────────────
//
// In the "catalog" home layout a category page (/?category=<id>-<name>) showed the banner's title as its <h1>
// on every category, so each category page had the same main heading. Now the category's name is the page's
// <h1> (above the products, every theme, Classic included) and the banner's title becomes an <h2>.
// The products list can switch category in the browser without a new page: the heading follows the address and
// goes back to the list's own title once the address names another category.

export type CategoryHeading = {
    /** The page's ?category= value as the server rendered it ("<id>-<name>"). */
    category: string;
    /** The category's name, shown as the page's <h1>. */
    name: string;
};

/** The heading for the server's category page, or null when there is none or the address names another. */
export function categoryHeadingFor(heading: CategoryHeading | null | undefined, params: URLSearchParams): string | null {
    if (!heading || !heading.name.trim()) return null;
    return params.get("category") === heading.category ? heading.name.trim() : null;
}

/** The value index.astro passes down: only a known (listed) category, only when it has a name. */
export function categoryHeadingFrom(
    categoryParam: string | null | undefined,
    category: { name?: string | null } | null | undefined,
): CategoryHeading | null {
    const name = (category?.name ?? "").replace(/\s+/g, " ").trim();
    return categoryParam && name ? { category: categoryParam, name } : null;
}
