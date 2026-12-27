/**
 * The menu tab on pages without the menu panel (cart, reviews…): the panel opens over the page, so a shopper who closes it
 * is still in the cart (owner, 2026-12-27; it used to open the home page first). Nothing is loaded before the tab is
 * touched. When the categories can't be loaded the tab does what its link says: the home page with the menu open.
 */
import { MENU_OPEN_EVENT, MENU_PANEL_ID } from "./menu-events";
import { startProgress, stopProgress } from "@/lib/nav-progress";

/** Longer than this and the home page is the quicker way. */
export const MENU_WAIT_MS = 6_000;

/** Loads the categories and the panel's code; the answer draws the panel, closed. */
async function loadMenu(): Promise<() => void> {
    const [answer, panel] = await Promise.all([fetch("/api/menu-categories"), import("@/components/Categories/MenuHere")]);
    if (!answer.ok) throw new Error(`menu-categories ${answer.status}`);
    const { categories, subDisplay } = await answer.json();
    return () => panel.drawMenu(categories, subDisplay);
}

const inTime = <T>(work: Promise<T>) =>
    Promise.race([work, new Promise<never>((_, reject) => setTimeout(() => reject(new Error("menu too slow")), MENU_WAIT_MS))]);

export function installMenuHere(tab: HTMLAnchorElement, load = loadMenu, go = (url: string) => window.location.assign(url)): void {
    const drawn = () => document.getElementById(MENU_PANEL_ID);
    let loading: Promise<() => void> | null = null;
    let opening = false;
    const start = () => {
        if (!loading) {
            loading = load();
            loading.catch(() => (loading = null)); // the next tap tries again
        }
        return loading;
    };

    // The finger is down: the wait starts now, not when it lifts
    tab.addEventListener("pointerdown", () => {
        if (!drawn()) void start();
    });
    // Once drawn, ShopTabBar.astro hands the tab to the panel as on the home page
    tab.addEventListener("click", async (e) => {
        if (e.defaultPrevented || e.ctrlKey || e.metaKey || e.shiftKey || drawn()) return;
        e.preventDefault();
        if (opening) return;
        opening = true;
        startProgress(tab.href, tab);
        try {
            const draw = await inTime(start());
            // Another link was tapped while waiting: that page is on its way
            if (!tab.hasAttribute("data-going-tab")) return;
            draw();
            stopProgress();
            window.dispatchEvent(new CustomEvent(MENU_OPEN_EVENT));
        } catch {
            if (tab.hasAttribute("data-going-tab")) go(tab.href);
        } finally {
            opening = false;
        }
    });
}
