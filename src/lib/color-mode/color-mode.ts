// Dark mode for visitors (Laravel docs/storefront-dark-mode.md, owner's decisions 2026-12-21).
//
// The store owner turns it on in Website settings → Design → Dark mode (setting-profile `storefront_dark_mode`).
// Off (the default): nothing here runs and the page is exactly as before, in every theme, Classic included.
// On: the page follows the visitor's phone setting (prefers-color-scheme), and the header's sun / moon button lets
// the visitor choose; that choice is kept in this browser for this store (localStorage, per website address).
// The colours live in src/styles/dark-mode.css under html[data-mode="dark"]: one dark set of tokens per theme.

/** The visitor's own choice, per store website (localStorage is per address). */
export const MODE_KEY = "ct_color_mode";
export type ColorMode = "light" | "dark";

/** Whether this store has dark mode on (printed by Layout.astro in window.__CT_STORE__). */
export function darkModeOn(): boolean {
    return typeof window !== "undefined" && (window as any).__CT_STORE__?.darkMode === true;
}

/** The mode to draw: the visitor's saved choice, else the phone's setting. */
export function pickMode(saved: string | null, systemDark: boolean): ColorMode {
    if (saved === "dark" || saved === "light") return saved;
    return systemDark ? "dark" : "light";
}

/**
 * Printed in <head> before anything is drawn, only when the store has dark mode on, so a dark page never flashes
 * white. Same rules as pickMode; any error leaves the page light.
 */
export const MODE_BOOT_SCRIPT =
    `(function(d){try{var s=null;try{s=localStorage.getItem("${MODE_KEY}")}catch(e){}` +
    `var dark=s==="dark"||(s!=="light"&&!!(window.matchMedia&&matchMedia("(prefers-color-scheme: dark)").matches));` +
    `if(dark)d.setAttribute("data-mode","dark")}catch(e){}})(document.documentElement);`;

export function currentMode(): ColorMode {
    return typeof document !== "undefined" && document.documentElement.getAttribute("data-mode") === "dark" ? "dark" : "light";
}

/** Draw a mode now; `remember` keeps it as the visitor's choice for this store. */
export function applyMode(mode: ColorMode, remember: boolean): void {
    const root = document.documentElement;
    if (mode === "dark") root.setAttribute("data-mode", "dark");
    else root.removeAttribute("data-mode");
    if (!remember) return;
    try {
        localStorage.setItem(MODE_KEY, mode);
    } catch {
        // storage is off: the choice lasts for this page only
    }
}

export function savedMode(): string | null {
    try {
        return localStorage.getItem(MODE_KEY);
    } catch {
        return null;
    }
}
