// The shop's own way to read the page's query (search words, filters). On stores with tracking tags the privacy shield
// (shield.client.js) takes private values out of the address and keeps them in this history entry; everywhere else this is
// exactly window.location.search. Shop code must use this, never window.location.search, on pages that carry tags.
export function currentSearch(): string {
    // "find=1" only marks a search page in the address (shield.client.js)
    const search = window.location.search.replace(/([?&])find=1(&|$)/, (_, a, b) => (b ? a : "")).replace(/^\?$/, "");
    const kept = (window.history?.state as { ctKept?: Record<string, string> } | null | undefined)?.ctKept;
    if (!kept || typeof kept !== "object" || !Object.keys(kept).length) return search;
    const params = new URLSearchParams(search);
    for (const [key, value] of Object.entries(kept)) if (!params.has(key)) params.set(key, String(value));
    const query = params.toString();
    return query ? `?${query}` : "";
}

/**
 * Opens one of the shop's own addresses. After a search the address bar may already show `target` (the words are
 * hidden), and then the browser would only scroll: the page is loaded again instead, as a new step in the history.
 */
export function openAddress(target: string): void {
    const kept = (window.history?.state as { ctKept?: Record<string, string> } | null | undefined)?.ctKept;
    const [path, query = ""] = target.split("#")[0].split("?");
    const same = path === window.location.pathname && new URLSearchParams(query).toString() === new URLSearchParams(window.location.search).toString();
    if (!same || !kept || !Object.keys(kept).length) {
        window.location.href = target;
        return;
    }
    window.history.pushState(null, "", target);
    window.location.reload();
}

// Signing in with Google or Facebook leaves the shop and comes back. The link may not name the search words, because tags
// read clicked links, so they wait in this tab only, for the way back (SocialLoginCallback removes them).
const RETURN_KEY = "ct_return";
const RETURN_MINUTES = 30;

/** The page to come back to, as it may be written in a link. */
export function signInReturn(): string {
    return window.location.pathname + window.location.search;
}

/** Called when the customer leaves to sign in. Stores nothing when the address hides nothing. */
export function rememberSearch(now = Date.now()): void {
    const full = currentSearch();
    if (new URLSearchParams(full).toString() === new URLSearchParams(window.location.search).toString()) return;
    try {
        window.sessionStorage.setItem(RETURN_KEY, JSON.stringify({ to: signInReturn(), search: full, at: now }));
    } catch {
        // storage is off: they come back to the page without the search
    }
}

/** The full address for `to`, if this tab left from it for sign-in. Used once. */
export function restoreSearch(to: string, now = Date.now()): string {
    try {
        const note = JSON.parse(window.sessionStorage.getItem(RETURN_KEY) ?? "null");
        window.sessionStorage.removeItem(RETURN_KEY);
        if (note?.to === to && typeof note.search === "string" && now - note.at < RETURN_MINUTES * 60_000) return to.split("?")[0] + note.search;
    } catch {
        // storage is off or the note is broken
    }
    return to;
}
