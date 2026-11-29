// Menu layout "Vertical" (docs/menu-layout.md): the "القائمة" button sits in the store's header (owner request
// 2026-11-29), a separate island from the side panel (components/Categories/MenuDrawer.tsx). The header asks the
// panel to open with MENU_OPEN_EVENT; the panel reports its state with MENU_STATE_EVENT ({ open }) so the button's
// aria-expanded stays right. Kept apart from menu-layout.ts so the header bundle doesn't pull in the swiper.

export const MENU_OPEN_EVENT = "ct:menu-open";
export const MENU_STATE_EVENT = "ct:menu-state";
export const MENU_PANEL_ID = "ct-menupanel";
