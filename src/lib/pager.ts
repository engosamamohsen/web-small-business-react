// Page links for the themed product lists (every theme but Classic, which has its own pager).
// Plain links (?page=N), so every page works without JavaScript and search engines can follow them.
// The other parameters (category, search, price, sort, limit, offer, view) are kept.

export type PagerItem =
    | { kind: "page"; page: number; href: string; current: boolean }
    | { kind: "gap"; key: string };

export interface Pager {
    prev: string | null;
    next: string | null;
    items: PagerItem[];
}

/** The address of one page: page 1 drops the parameter, so it is the same URL as the list itself. */
export function pageHref(params: URLSearchParams, page: number, hash = "#products"): string {
    const next = new URLSearchParams(params);
    if (page <= 1) next.delete("page");
    else next.set("page", String(page));
    const query = next.toString();
    return `${query ? `/?${query}` : "/"}${hash}`;
}

/**
 * First, last, and the pages around the current one; "…" where pages are skipped. null when there is a single
 * page (no pager at all).
 */
export function buildPager(params: URLSearchParams, current: number, last: number, around = 1): Pager | null {
    const lastPage = Math.max(1, Math.floor(Number(last) || 1));
    if (lastPage <= 1) return null;
    const page = Math.min(Math.max(1, Math.floor(Number(current) || 1)), lastPage);

    const pages = new Set<number>([1, lastPage]);
    for (let p = page - around; p <= page + around; p++) if (p >= 1 && p <= lastPage) pages.add(p);
    const sorted = [...pages].sort((a, b) => a - b);

    const items: PagerItem[] = [];
    sorted.forEach((p, i) => {
        const before = sorted[i - 1];
        if (before !== undefined && p - before === 2) {
            // a single skipped page is shown, not hidden behind "…"
            items.push({ kind: "page", page: p - 1, href: pageHref(params, p - 1), current: false });
        } else if (before !== undefined && p - before > 2) {
            items.push({ kind: "gap", key: `gap-${before}` });
        }
        items.push({ kind: "page", page: p, href: pageHref(params, p), current: p === page });
    });

    return {
        prev: page > 1 ? pageHref(params, page - 1) : null,
        next: page < lastPage ? pageHref(params, page + 1) : null,
        items,
    };
}
