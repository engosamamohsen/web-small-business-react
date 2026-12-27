/**
 * What a shopper sees between the tap and the next page: the tapped tab lights up at once, a thin line runs along the top,
 * and tapping the same link again does nothing (each extra tap used to start the page over).
 * Started by ShopTabBar.astro on the pages with the tab bar, and by NavLoader.astro on the same pages of Classic (the line
 * only: it has no tabs). Styles: shell.css.
 */

/** After this long without the next page (no signal, for example) the link works again. */
export const GIVE_UP_MS = 10_000;

type Tap = Pick<MouseEvent, "defaultPrevented" | "button" | "ctrlKey" | "metaKey" | "shiftKey" | "altKey">;

/** The address this tap opens in the same tab, or null: another tab or site, a place on this page, or handled by the page itself. */
export function opensPage(link: Pick<HTMLAnchorElement, "href" | "target"> & { hasAttribute(name: string): boolean }, tap: Tap, here: string): string | null {
    if (tap.defaultPrevented || tap.button !== 0 || tap.ctrlKey || tap.metaKey || tap.shiftKey || tap.altKey) return null;
    if ((link.target && link.target !== "_self") || link.hasAttribute("download")) return null;
    let to: URL;
    try {
        to = new URL(link.href);
    } catch {
        return null;
    }
    const from = new URL(here);
    if (to.origin !== from.origin) return null;
    if (link.href.includes("#") && to.pathname === from.pathname && to.search === from.search) return null;
    return to.href;
}

let going: string | null = null;
let timer: ReturnType<typeof setTimeout> | undefined;

export function stopProgress(): void {
    clearTimeout(timer);
    going = null;
    document.documentElement.removeAttribute("data-going");
    document.querySelectorAll("[data-going-tab]").forEach((el) => el.removeAttribute("data-going-tab"));
}

export function startProgress(url: string, tab?: Element | null): void {
    stopProgress();
    going = url;
    document.documentElement.setAttribute("data-going", "");
    tab?.setAttribute("data-going-tab", "");
    timer = setTimeout(stopProgress, GIVE_UP_MS);
}

export function installNavProgress(): void {
    document.addEventListener("click", (e) => {
        const link = (e.target as Element | null)?.closest?.<HTMLAnchorElement>("a[href]");
        const url = link ? opensPage(link, e, window.location.href) : null;
        if (!link || !url) return;
        if (going === url) {
            e.preventDefault();
            return;
        }
        // The tab of the page you are on goes back to its top instead of loading it again
        if (link.matches(".ct-tab") && url === window.location.href.split("#")[0]) {
            e.preventDefault();
            window.scrollTo({ top: 0, behavior: "smooth" });
            return;
        }
        startProgress(url, link.closest(".ct-tab"));
    });
    // Back button: the browser may bring this page back exactly as it was left
    window.addEventListener("pageshow", (e) => {
        if (e.persisted) stopProgress();
    });
}
