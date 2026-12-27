// Menu layout "Vertical" (docs/menu-layout.md): the "القائمة" button sits in the store's header (owner request
// 2026-11-29), a separate island from the side panel (components/Categories/MenuDrawer.tsx). The header asks the
// panel to open with MENU_OPEN_EVENT; the panel reports its state with MENU_STATE_EVENT ({ open }) so the button's
// aria-expanded stays right. Kept apart from menu-layout.ts so the header bundle doesn't pull in the swiper.

export const MENU_OPEN_EVENT = "ct:menu-open";
export const MENU_STATE_EVENT = "ct:menu-state";
export const MENU_PANEL_ID = "ct-menupanel";

/**
 * Open the panel printed on this page. The panel is its own island: tapped before its code arrived it can't hear the event
 * yet, so ask again until it is open (or give up after `waitMs`).
 */
export function openMenu(waitMs = 6_000): Promise<void> {
    const until = Date.now() + waitMs;
    return new Promise((done) => {
        const ask = () => {
            if (document.getElementById(MENU_PANEL_ID)?.hasAttribute("data-open") || Date.now() > until) return done();
            window.dispatchEvent(new CustomEvent(MENU_OPEN_EVENT));
            setTimeout(ask, 50);
        };
        ask();
    });
}
