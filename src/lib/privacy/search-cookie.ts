// Server side of the hidden search words (docs/privacy-shield.md). The address of a search page shows only "find=1"; the
// words of this browser's last search wait in an HttpOnly cookie, so tags cannot read them and they go only to the shop's
// own server. With them Reload and Back draw the search at once.
export const SEARCH_COOKIE = "ct_search";
const MAX_WORDS = 200;

/** Pages that can show a search. */
const isListing = (url: URL) => url.pathname === "/" || url.pathname.startsWith("/products/");

/** What to write in the cookie for this request, or null. Very long words are left to the slower way. */
export function searchToRemember(url: URL): string | null {
    const words = url.searchParams.get("q");
    return words && words.length <= MAX_WORDS && isListing(url) ? words : null;
}

/** The words to draw for "/?find=1" (a reload or Back), or null. */
export function replaySearch(url: URL, cookie: string | undefined): string | null {
    if (!cookie || cookie.length > MAX_WORDS || !isListing(url)) return null;
    return !url.searchParams.get("q") && url.searchParams.get("find") === "1" ? cookie : null;
}

/** Short code of the words, to compare what the server drew with what this step of the history holds. Same as code() in shield.client.js. */
export function searchCode(words: string): string {
    let h = 5381;
    for (let i = 0; i < words.length; i++) h = ((h * 33) ^ words.charCodeAt(i)) >>> 0;
    return words ? h.toString(36) : "";
}
