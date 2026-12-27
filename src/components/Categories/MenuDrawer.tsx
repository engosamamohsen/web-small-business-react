"use client";

// Vertical menu layout (docs/menu-layout.md, owner decisions 2026-11-29): the "القائمة" button in the store's
// header (Header.tsx, owner request: in the top bar) opens a side panel (from the right in Arabic) listing every
// category, like a printed menu. Picking a category or sub-category filters in place and closes the panel. Esc,
// the backdrop and the close button close it too; focus stays inside while it is open and returns to the button.
// Above the products, a slim line names the category on screen (with "عرض الكل") once one is picked.
// Every item is a real link (search engines follow them, owner decision 2026-11-23), always in the HTML.
// A category with sub-categories lists "الكل" (the whole category) first, then its sub-categories (owner request
// 2026-11-29); in "dropdown" mode tapping the category's name opens that list instead of filtering.
// Used by every theme, Classic included, only when the store owner picked "Vertical".

import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { ChevronDown, LayoutGrid, X } from "lucide-react";
import type { CategoryType } from "@/lib/types";
import { useSearchParams } from "@/lib/navigation";
import { categoryPagePath, inPlaceClick, isSelectedCategory } from "@/lib/category/category-param";
import {
  selectSubCategory,
  showCategory,
  subCategoryHref,
  subcategoriesOf,
  type SubcategoryDisplay,
} from "@/lib/category/menu-layout";
import { MENU_OPEN_EVENT, MENU_PANEL_ID, MENU_STATE_EVENT } from "@/lib/category/menu-events";
import SubCategories from "./SubCategoriesLazy";
import { storeImageProps } from "@/lib/responsive-image";

const FOCUSABLE = 'a[href], button:not([disabled]), [tabindex]:not([tabindex="-1"])';

export default function MenuDrawer({
  categories,
  subDisplay = "default",
  initialCategory = null,
  initialSubCategory = null,
  inPlace = true,
}: {
  categories: CategoryType[];
  subDisplay?: SubcategoryDisplay;
  /**
   * true (home page): a pick filters the products in place. false (other pages, e.g. a product page): the links
   * simply open the home page on that category; the panel closes.
   */
  inPlace?: boolean;
  /** The page's ?category= / ?sub_category= values: the server can't read the browser URL. */
  initialCategory?: string | null;
  initialSubCategory?: string | null;
}) {
  const searchParams = useSearchParams();
  const selectedParam = typeof window === "undefined" ? initialCategory : searchParams.get("category");
  const selectedSubParam = typeof window === "undefined" ? initialSubCategory : searchParams.get("sub_category");
  const selected = useMemo(
    () => categories.find((c) => isSelectedCategory(selectedParam, c)) ?? null,
    [categories, selectedParam],
  );
  const selectedSub = useMemo(
    () => subcategoriesOf(selected).find((s) => isSelectedCategory(selectedSubParam, s)) ?? null,
    [selected, selectedSubParam],
  );

  const [open, setOpen] = useState(false);
  const [opened, setOpened] = useState(false); // at least once: the category icons load from then on (menu.css)
  // Dropdown mode: which categories show their sub-categories (the one on screen starts open)
  const [expanded, setExpanded] = useState<Set<number>>(() => new Set(selected ? [selected.id] : []));
  const panelRef = useRef<HTMLDivElement | null>(null);
  // One menu per page: the header's button points at this id (aria-controls)
  const panelId = MENU_PANEL_ID;
  const titleId = `${MENU_PANEL_ID}-title`;

  /** Back to the header's "القائمة" button (the phone tab on pages without it), so keyboard users continue where they were. */
  const focusTrigger = () =>
    (document.querySelector<HTMLElement>("[data-ct-menu-trigger]") ??
      document.querySelector<HTMLElement>('.ct-tab[data-tab="categories"]'))?.focus({ preventScroll: true });

  const close = useCallback(() => {
    setOpen(false);
    focusTrigger();
  }, []);

  // The header's button opens the panel; the button learns whether the panel is open (aria-expanded)
  useEffect(() => {
    const onOpen = () => {
      setOpen(true);
      setOpened(true);
    };
    window.addEventListener(MENU_OPEN_EVENT, onOpen);
    if (window.location.hash === "#categories") onOpen(); // the phone tab bar's link from another page
    return () => window.removeEventListener(MENU_OPEN_EVENT, onOpen);
  }, []);
  useEffect(() => {
    window.dispatchEvent(new CustomEvent(MENU_STATE_EVENT, { detail: { open } }));
  }, [open]);

  // While open: Esc closes, Tab stays inside the panel, the page behind doesn't scroll
  useEffect(() => {
    if (!open) return;
    const panel = panelRef.current;
    panel?.querySelector<HTMLElement>(".ct-menupanel__close")?.focus({ preventScroll: true });
    const onKey = (e: KeyboardEvent) => {
      if (e.key === "Escape") {
        e.preventDefault();
        close();
        return;
      }
      if (e.key !== "Tab" || !panel) return;
      const items = Array.from(panel.querySelectorAll<HTMLElement>(FOCUSABLE)).filter((el) => el.offsetParent !== null);
      if (!items.length) return;
      const first = items[0];
      const last = items[items.length - 1];
      if (e.shiftKey && document.activeElement === first) {
        e.preventDefault();
        last.focus();
      } else if (!e.shiftKey && document.activeElement === last) {
        e.preventDefault();
        first.focus();
      }
    };
    document.addEventListener("keydown", onKey);
    const overflow = document.body.style.overflow;
    document.body.style.overflow = "hidden";
    return () => {
      document.removeEventListener("keydown", onKey);
      document.body.style.overflow = overflow;
    };
  }, [open, close]);

  if (!categories.length) return null;

  /** onClick of a menu link: filter in place on the home page; elsewhere let the link open the home page. */
  const pick = (action: () => void) =>
    inPlace
      ? inPlaceClick(() => {
          action();
          setOpen(false);
          focusTrigger();
        })
      : () => setOpen(false);

  const toggleSubs = (id: number) =>
    setExpanded((prev) => {
      const next = new Set(prev);
      if (next.has(id)) next.delete(id);
      else next.add(id);
      return next;
    });

  const current = selectedSub ? `${selected?.name} · ${selectedSub.name}` : selected?.name ?? null;
  const rowSubs = subDisplay === "default" ? subcategoriesOf(selected) : [];

  return (
    <>
      {/* The category on screen, once one is picked (the button itself is in the header) */}
      {/* Not with plain links: the sections home layout's listing page names the category in its own bar */}
      {current && inPlace && (
        <div className="container ct-menucurrent">
          <span className="ct-menucurrent__label">القسم:</span>
          <strong className="ct-menucurrent__name">{current}</strong>
          <a className="ct-menucurrent__all" href="/" onClick={inPlaceClick(() => showCategory(null))}>
            عرض الكل
          </a>
        </div>
      )}
      {/* "As now": the selected category's sub-category row, as before */}
      {rowSubs.length > 0 && (
        <div className="container ct-menubar__subs">
          <SubCategories categories={rowSubs} initialSubCategory={initialSubCategory} />
        </div>
      )}

      <div className="ct-menupanel__backdrop" data-open={open ? "" : undefined} onClick={close} aria-hidden="true" />
      <div
        ref={panelRef}
        id={panelId}
        className="ct-menupanel"
        role="dialog"
        aria-modal="true"
        aria-labelledby={titleId}
        data-open={open ? "" : undefined}
        data-opened={opened ? "" : undefined}
        inert={!open}
      >
        <div className="ct-menupanel__head">
          <h2 className="ct-menupanel__title" id={titleId}>القائمة</h2>
          <button type="button" className="ct-menupanel__close" aria-label="إغلاق القائمة" onClick={close}>
            <X aria-hidden="true" />
          </button>
        </div>
        <ul className="ct-menupanel__list">
          <li>
            <div className="ct-menupanel__row">
              <a
                className="ct-menupanel__link"
                href="/"
                aria-current={!selected ? "true" : undefined}
                onClick={pick(() => showCategory(null))}
              >
                <span className="ct-menupanel__initial"><LayoutGrid className="h-4 w-4" aria-hidden="true" /></span>
                الكل
              </a>
            </div>
          </li>
          {categories.map((category) => {
            const subs = subDisplay === "default" ? [] : subcategoriesOf(category);
            const isOpen = subDisplay === "expanded" || expanded.has(category.id);
            const subListId = `${panelId}-subs-${category.id}`;
            const opensList = subDisplay === "dropdown" && subs.length > 0;
            const subList = (
              <ul className="ct-menupanel__sublist" id={subListId}>
                <li>
                  <a
                    className="ct-menupanel__link"
                    href={categoryPagePath(category)}
                    aria-label={`كل ${category.name}`}
                    aria-current={selected?.id === category.id && !selectedSub ? "true" : undefined}
                    onClick={pick(() => showCategory(category))}
                  >
                    الكل
                  </a>
                </li>
                {subs.map((sub) => (
                  <li key={sub.id}>
                    <a
                      className="ct-menupanel__link"
                      href={subCategoryHref(category, sub)}
                      aria-current={selected?.id === category.id && selectedSub?.id === sub.id ? "true" : undefined}
                      onClick={pick(() => selectSubCategory(category, sub))}
                    >
                      {sub.name}
                    </a>
                  </li>
                ))}
              </ul>
            );
            return (
              <li key={category.id}>
                <div className="ct-menupanel__row">
                  <a
                    className="ct-menupanel__link"
                    href={categoryPagePath(category)}
                    // With its sub-categories listed under it, "الكل" there marks the whole category instead
                    aria-current={selected?.id === category.id && !selectedSub && subs.length === 0 ? "true" : undefined}
                    aria-expanded={opensList ? isOpen : undefined}
                    aria-controls={opensList ? subListId : undefined}
                    onClick={
                      opensList
                        ? (e) => {
                            // Ctrl/Cmd/Shift/middle click still opens the category page
                            if (e.button !== 0 || e.metaKey || e.ctrlKey || e.shiftKey || e.altKey) return;
                            e.preventDefault();
                            toggleSubs(category.id);
                          }
                        : pick(() => showCategory(category))
                    }
                  >
                    {category.icon ? (
                      <img {...storeImageProps(category.icon, "32px", 32)} alt="" width={32} height={32} loading="lazy" decoding="async" />
                    ) : (
                      <span className="ct-menupanel__initial" aria-hidden="true">{category.name?.charAt(0)}</span>
                    )}
                    {category.name}
                  </a>
                  {opensList && (
                    <button
                      type="button"
                      className="ct-menupanel__toggle"
                      aria-expanded={isOpen}
                      aria-controls={subListId}
                      aria-label={`الأقسام الفرعية في ${category.name}`}
                      onClick={() => toggleSubs(category.id)}
                    >
                      <ChevronDown className="h-5 w-5" aria-hidden="true" />
                    </button>
                  )}
                </div>
                {subs.length > 0 &&
                  (subDisplay === "dropdown" ? (
                    <div className="ct-collapse" data-open={isOpen ? "" : undefined} inert={!isOpen}>
                      {subList}
                    </div>
                  ) : (
                    subList
                  ))}
              </li>
            );
          })}
        </ul>
      </div>
    </>
  );
}
