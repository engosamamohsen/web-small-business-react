// SG1 / F4 (owner 2026-12-09): a category page (/?category=<id>-<name>) whose category the store's API does not list
// is kept out of search results: switched off for the website ("Show on website"), unknown or deleted. The page still
// answers 200 (a direct link opens the store), with "noindex, follow" and no canonical; the hidden category's products
// are never shown there (v1/product already leaves them out).
//
// Only when v1/categories answered: a failed or malformed answer keeps today's tags, so a short API outage never
// turns real category pages into noindex.

type CategoriesResponse = { ok?: boolean; data?: any } | null | undefined;

/** The category ids v1/categories listed, or null when it did not answer properly. */
export function listedCategoryIds(response: CategoriesResponse): Set<string> | null {
    const list = response?.ok ? response?.data?.data?.data : undefined;
    if (!Array.isArray(list)) return null;
    return new Set(list.map((category: any) => String(category?.id ?? "")).filter(Boolean));
}

/** True when this ?category= value should be noindex: the API answered and does not list that category. */
export function isUnlistedCategoryRequest(categoryParam: string | null | undefined, response: CategoriesResponse): boolean {
    if (!categoryParam) return false;
    const listed = listedCategoryIds(response);
    if (!listed) return false;
    const id = String(categoryParam).match(/^(\d+)/)?.[1];
    return !id || !listed.has(id);
}
