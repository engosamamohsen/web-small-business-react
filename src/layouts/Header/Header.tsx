"use client";

import { ShoppingCart, ClipboardList, CalendarDays, Menu as MenuIcon, Search } from "lucide-react";
import Link from "@/components/common/Link";
import { useState, useCallback, useEffect, useRef, lazy, Suspense } from "react";
import { useRouter } from "@/lib/navigation";
import Cookies from "js-cookie";

import { useSettings } from "@/providers";
import { fetchSettings, SettingsData } from "@/hooks/fetchSettings";
import LoginButton from "./LoginButton";
import SearchBar from "./SearchBar";
import CircleLogo from "@/global/CircleLogo";
import ModeToggle from "@/components/common/ModeToggle";
import { storeConfig } from "@/lib/store-config";
import { localCartCount, LOCAL_CART_EVENT } from "@/lib/cart/local-cart";
import { loadPrimeTheme } from "@/styles/primereact-theme-lazy";
import { bookingEnabled } from "@/lib/booking/enabled";
import { t as bookingText } from "@/lib/booking/strings";
import { MENU_PANEL_ID, MENU_STATE_EVENT, openMenu } from "@/lib/category/menu-events";
import { earlyTapRef } from "@/lib/early-tap";
import { isPlaceholderImage } from "@/lib/placeholder-image";
import { isBrokenImage } from "@/lib/responsive-image";

// Lazy-loaded: AuthDialog pulls in the Firebase SDK (~287 KB). Loading it only
// when the user actually opens the login dialog keeps it out of every page's
// initial bundle (on the BASIC plan it never loads at all).
// The dialog and PrimeReact's theme load together, when it is first opened (not with the page).
const AuthDialog = lazy(() =>
  Promise.all([import("@/components/auth/AuthDialog"), loadPrimeTheme()]).then(([module]) => module),
);

interface HeaderProps {
  currentPath?: string;
  initialIsLoggedIn?: boolean;
  settingsData?: SettingsData;
  /** A salon's home page with no products (src/lib/booking/salon-home.ts): no cart, no product search. */
  hideShop?: boolean;
  /** Menu layout "Vertical" (src/lib/category/menu-layout.ts): the "القائمة" button that opens the side panel. */
  menuButton?: boolean;
}

export default function Header({ initialIsLoggedIn = false, settingsData, hideShop = false, menuButton = false }: HeaderProps) {
  const { settings: contextSettings, isLogin: contextIsLogin, cartCount: contextCartCount } = useSettings();

  const [isLoggedIn, setIsLoggedIn] = useState(initialIsLoggedIn);
  const [showAuthDialog, setShowAuthDialog] = useState(false);
  // Vertical menu: the side panel (MenuDrawer) reports whether it is open
  const [menuOpen, setMenuOpen] = useState(false);
  useEffect(() => {
    if (!menuButton) return;
    const onState = (e: Event) => setMenuOpen(Boolean((e as CustomEvent<{ open: boolean }>).detail?.open));
    window.addEventListener(MENU_STATE_EVENT, onState);
    return () => window.removeEventListener(MENU_STATE_EVENT, onState);
  }, [menuButton]);
  // Phones, every theme but Classic: the search field sits behind the header's search button (shell.css hides the
  // row until then; Classic always shows it, and Studio, a search-led shop, does too).
  const [searchOpen, setSearchOpen] = useState(false);
  const searchRow = useRef<HTMLDivElement | null>(null);
  useEffect(() => {
    if (searchOpen) searchRow.current?.querySelector("input")?.focus();
  }, [searchOpen]);
  // Stays true once the dialog is first opened so the Firebase chunk is fetched
  // on demand (not at page load) and the dialog keeps its open/close animation.
  const [authMounted, setAuthMounted] = useState(false);
  const [settings, setSettings] = useState<SettingsData | null>((settingsData as any) || (contextSettings as any) || null);
  // For BASIC plan: maintain badge count directly from localStorage so the
  // badge updates even when the Header is an isolated island (no SettingsProvider).
  const [localCount, setLocalCount] = useState(0);

  const router = useRouter();

  // Hydrate login status on client
  useEffect(() => {
    setIsLoggedIn(contextIsLogin || Boolean(Cookies.get("app_token")));
  }, [contextIsLogin]);

  // Fetch settings on client
  useEffect(() => {
    if (!settings) {
      fetchSettings().then(res => {
        if (res.ok && res.data) setSettings(res.data);
      });
    }
  }, [settings]);

  // BASIC plan: sync badge from localStorage so it updates even when the
  // Header is an isolated Astro island with no SettingsProvider above it.
  useEffect(() => {
    if (!storeConfig.usesLocalCart) return;
    const sync = () => setLocalCount(localCartCount());
    sync();
    window.addEventListener(LOCAL_CART_EVENT, sync);
    return () => window.removeEventListener(LOCAL_CART_EVENT, sync);
  }, []);

  const cartCount = storeConfig.usesLocalCart ? localCount : contextCartCount;
  // Online booking (salons / services): same answer on the server and in the browser.
  const showBooking = bookingEnabled();

  const handleLogout = useCallback(() => {
    Cookies.remove("app_token");
    setIsLoggedIn(false);
    router.push("/auth/login");
    router.refresh();
  }, [router]);

  const handleCartClick = (e: React.MouseEvent) => {
    // BASIC plan: the cart is local — always accessible, never gate on login
    if (!storeConfig.canAuthenticate) return;
    if (!isLoggedIn) {
      e.preventDefault();
      setAuthMounted(true);
      setShowAuthDialog(true);
    }
  };

  const openAuthDialog = () => {
    setAuthMounted(true);
    setShowAuthDialog(true);
  };

  // No logo yet (the platform's "no image" picture), or it failed to load: the themes draw the store's initial
  // (shell.css); Classic keeps the picture as it is.
  const [logoFailed, setLogoFailed] = useState(false);
  const noLogo = Boolean(settings?.logo) && (logoFailed || isPlaceholderImage(settings?.logo));

  // The logo link; with the vertical menu its button sits beside it (start side)
  const logoLink = (
    <Link href="/" aria-label="الذهاب للصفحة الرئيسية" className="ct-header__brand flex items-center gap-3">
      <div
        className="ct-header__logo relative flex h-11 w-11 items-center justify-center overflow-hidden rounded-full bg-white shadow-sm"
        data-initial={noLogo ? settings?.name?.trim().charAt(0) || "S" : undefined}
        onErrorCapture={(e) => { if (isBrokenImage(e.target as HTMLImageElement)) setLogoFailed(true); }}
        ref={(node) => { if (isBrokenImage(node?.querySelector("img") ?? null)) setLogoFailed(true); }}
      >
        {settings?.logo ? (
          <CircleLogo src={settings.logo} size={36} />
        ) : (
          <span className="text-sm font-bold">{settings?.name?.charAt(0) || "S"}</span>
        )}
      </div>
      {settings?.name && (
        <span
          data-long={settings.name.trim().length > 9 || undefined}
          className="ct-header__name hidden text-lg font-semibold text-[var(--main-font-color)] sm:block"
        >
          {settings.name}
        </span>
      )}
    </Link>
  );

  return (
    <>
      <header className="ct-header sticky top-0 z-40 border-b border-black/5 bg-[var(--main-background)]/90 backdrop-blur supports-[backdrop-filter]:backdrop-blur">
        <div className="ct-header__inner mx-auto max-w-7xl px-4 sm:px-6 lg:px-8">
          <div className="ct-header__bar flex h-16 items-center justify-between gap-4">
            {menuButton ? (
              // Vertical menu: its button on the start side, before the logo (right in Arabic, left in English),
              // the same side the panel slides in from (menu.css, inset-inline-start)
              <div className="ct-header__start flex items-center gap-3">
                <button
                  type="button"
                  className="ct-header__menu"
                  data-ct-menu-trigger=""
                  aria-haspopup="dialog"
                  aria-expanded={menuOpen}
                  aria-controls={MENU_PANEL_ID}
                  aria-label="القائمة"
                  title="القائمة"
                  ref={earlyTapRef}
                  data-early-tap=""
                  onClick={() => void openMenu()}
                >
                  <MenuIcon aria-hidden="true" />
                </button>
                {logoLink}
              </div>
            ) : (
              logoLink
            )}

            {/* Search */}
            {!hideShop && (
              <div className="ct-header__search hidden flex-1 md:flex md:justify-center">
                <div className="w-full max-w-md">
                  <SearchBar />
                </div>
              </div>
            )}

            {/* Right side */}
            <div className="ct-header__actions flex items-center gap-3">
              {!hideShop && (
                <button
                  type="button"
                  className="ct-header__icon ct-header__searchbtn hidden"
                  aria-label={searchOpen ? "إغلاق البحث" : "ابحث عن منتج"}
                  aria-expanded={searchOpen}
                  onClick={() => setSearchOpen((open) => !open)}
                >
                  <Search className="h-4 w-4" aria-hidden="true" />
                </button>
              )}
              {/* Dark mode for visitors: only when the store owner turned it on (src/lib/color-mode) */}
              <ModeToggle />
              {showBooking && (
                <Link
                  href="/book"
                  className="ct-header__icon ct-header__book relative flex h-9 items-center gap-1.5 rounded-full bg-white px-3 text-sm font-semibold text-[var(--second-font-color)] shadow-sm transition hover:shadow-md"
                  aria-label={bookingText.navBook}
                >
                  <CalendarDays className="h-4 w-4 shrink-0" aria-hidden="true" />
                  <span className="sm:hidden" aria-hidden="true">{bookingText.navBookShort}</span>
                  <span className="hidden sm:inline" aria-hidden="true">{bookingText.navBook}</span>
                </Link>
              )}
              {isLoggedIn && (
                <Link
                  href="/user/orders"
                  className="ct-header__icon relative flex h-9 w-9 items-center justify-center rounded-full bg-white shadow-sm transition hover:shadow-md"
                  aria-label="طلباتي"
                >
                  <ClipboardList className="h-4 w-4 text-[var(--second-font-color)]" />
                </Link>
              )}

              {!hideShop && (
                <Link
                  href={!storeConfig.canAuthenticate || isLoggedIn ? "/shop/cart" : "#"}
                  className="ct-header__icon ct-header__cart relative flex h-9 w-9 items-center justify-center rounded-full bg-white shadow-sm transition hover:shadow-md"
                  aria-label="سلة المشتريات"
                  onClick={handleCartClick}
                >
                  <ShoppingCart className="h-4 w-4 text-[var(--second-font-color)]" />
                  {cartCount > 0 && (
                    <span className="ct-header__count absolute -right-1 -top-1 flex h-4 min-w-[1rem] items-center justify-center rounded-full bg-[var(--main-color)] px-[3px] text-[10px] font-semibold text-white">
                      {cartCount > 99 ? "99+" : cartCount}
                    </span>
                  )}
                </Link>
              )}

              {storeConfig.canAuthenticate && (
                <LoginButton isLoggedIn={isLoggedIn} onLogout={handleLogout} onOpenAuthDialog={openAuthDialog} />
              )}
            </div>
          </div>

          {/* Mobile search */}
          {!hideShop && (
            <div ref={searchRow} className="ct-header__searchrow pb-3 pt-1 md:hidden" data-open={searchOpen ? "" : undefined}>
              <SearchBar />
            </div>
          )}
        </div>
      </header>

      {storeConfig.canAuthenticate && authMounted && (
        <Suspense fallback={null}>
          <AuthDialog visible={showAuthDialog} onHide={() => setShowAuthDialog(false)} initSettings={settings || {}} />
        </Suspense>
      )}
    </>
  );
}