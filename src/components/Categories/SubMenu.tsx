"use client";

// Horizontal menu + "Dropdown" sub-categories (docs/menu-layout.md; styles in menu.css, loaded by index.astro): a chevron on each category that has
// sub-categories opens a small list under it. The list is drawn outside the scrolling row (which would clip
// it), positioned under the category and kept inside the screen. Esc or a tap outside closes it; it follows
// its category when the row scrolls, and closes once the category leaves the row.

import { useCallback, useEffect, useId, useLayoutEffect, useRef, useState } from "react";
import { ChevronDown } from "lucide-react";
import type { CategoryType } from "@/lib/types";
import { categoryPagePath, inPlaceClick, isSelectedCategory } from "@/lib/category/category-param";
import { selectSubCategory, showCategory, subCategoryHref, subcategoriesOf } from "@/lib/category/menu-layout";

interface OpenMenu {
  parent: CategoryType;
  /** The category item the list sits under (photo + name, or the chip). */
  anchor: HTMLElement;
  /** Bumped on scroll / resize so the list follows its category. */
  tick: number;
}

export function useSubMenu() {
  const wrapRef = useRef<HTMLDivElement | null>(null);
  const triggerRef = useRef<HTMLButtonElement | null>(null);
  const [open, setOpen] = useState<OpenMenu | null>(null);

  const close = useCallback((returnFocus = false) => {
    setOpen(null);
    if (returnFocus) triggerRef.current?.focus();
  }, []);

  const toggle = useCallback((parent: CategoryType, button: HTMLButtonElement) => {
    if (open?.parent.id === parent.id) {
      setOpen(null);
      return;
    }
    triggerRef.current = button;
    // Align with the whole category item (photo + name), not just the chevron
    const anchor = (button.closest("[data-menu-item]") as HTMLElement | null) ?? button;
    setOpen({ parent, anchor, tick: 0 });
  }, [open]);

  useEffect(() => {
    if (!open) return;
    const onKey = (e: KeyboardEvent) => { if (e.key === "Escape") close(true); };
    const onDown = (e: PointerEvent) => {
      const t = e.target as Node;
      if (wrapRef.current?.querySelector(".ct-submenu")?.contains(t)) return;
      if (triggerRef.current?.contains(t)) return;
      close();
    };
    // Scrolling the row (a swipe, scroll snapping after a tap) or resizing moves the category:
    // the list follows it, and closes once the category has left the visible row.
    let frame = 0;
    const follow = () => {
      cancelAnimationFrame(frame);
      frame = requestAnimationFrame(() => {
        const wrap = wrapRef.current;
        const a = open.anchor.getBoundingClientRect();
        const w = wrap?.getBoundingClientRect();
        if (!w || !open.anchor.isConnected || a.right < w.left || a.left > w.right) {
          close();
          return;
        }
        setOpen((current) => (current ? { ...current, tick: current.tick + 1 } : current));
      });
    };
    document.addEventListener("keydown", onKey);
    document.addEventListener("pointerdown", onDown);
    window.addEventListener("resize", follow);
    const wrap = wrapRef.current;
    wrap?.addEventListener("scroll", follow, { capture: true, passive: true });
    return () => {
      cancelAnimationFrame(frame);
      document.removeEventListener("keydown", onKey);
      document.removeEventListener("pointerdown", onDown);
      window.removeEventListener("resize", follow);
      wrap?.removeEventListener("scroll", follow, { capture: true } as EventListenerOptions);
    };
  }, [open?.parent.id, open?.anchor, close]); // eslint-disable-line react-hooks/exhaustive-deps

  return { wrapRef, open, toggle, close };
}

/**
 * Where the list goes, in px from the wrapper's left and top: under its category, lined up with the category's
 * start side (right in Arabic), and kept 8 px inside the screen on narrow phones.
 */
export function placeSubMenu(
  wrap: { left: number; top: number },
  anchor: { left: number; right: number; bottom: number },
  listWidth: number,
  viewportWidth: number,
  rtl: boolean,
): { left: number; top: number } {
  const margin = 8;
  let left = rtl ? anchor.right - listWidth : anchor.left; // in page (viewport) coordinates
  left = Math.min(left, viewportWidth - listWidth - margin);
  left = Math.max(left, margin);
  return { left: left - wrap.left, top: anchor.bottom - wrap.top + 6 };
}

/** The chevron button on a category that has sub-categories (none is drawn for one without). */
export function SubToggle({
  category,
  expanded,
  controls,
  onToggle,
  className,
}: {
  category: CategoryType;
  expanded: boolean;
  controls: string;
  onToggle: (button: HTMLButtonElement) => void;
  className?: string;
}) {
  if (!subcategoriesOf(category).length) return null;
  return (
    <button
      type="button"
      className={`ct-subtoggle${className ? ` ${className}` : ""}`}
      aria-expanded={expanded}
      aria-controls={controls}
      aria-label={`الأقسام الفرعية في ${category.name}`}
      onClick={(e) => {
        e.preventDefault();
        e.stopPropagation();
        onToggle(e.currentTarget);
      }}
    >
      <ChevronDown aria-hidden="true" />
    </button>
  );
}

/** The open list of one category's sub-categories, under that category. */
export function SubMenuPopover({
  id,
  open,
  selectedCategory,
  selectedSub,
  onPicked,
}: {
  id: string;
  open: OpenMenu | null;
  selectedCategory: string | null;
  selectedSub: string | null;
  onPicked: () => void;
}) {
  const listRef = useRef<HTMLDivElement | null>(null);
  const [pos, setPos] = useState<{ left: number; top: number } | null>(null);
  const parentId = open?.parent.id;

  // Measure the list, then place it under its category inside the screen (again after a scroll / resize)
  useLayoutEffect(() => {
    const el = listRef.current;
    const wrap = el?.offsetParent as HTMLElement | null;
    if (!open || !el || !wrap) {
      setPos(null);
      return;
    }
    const w = wrap.getBoundingClientRect();
    const rtl = getComputedStyle(wrap).direction === "rtl";
    setPos(placeSubMenu(w, open.anchor.getBoundingClientRect(), el.offsetWidth, document.documentElement.clientWidth, rtl));
  }, [open]);

  // Move focus into the list when it opens, so keyboard users land on the first sub-category
  useEffect(() => {
    if (parentId !== undefined) listRef.current?.querySelector("a")?.focus({ preventScroll: true });
  }, [parentId]);

  if (!open) return null;
  const parent = open.parent;
  return (
    <div
      ref={listRef}
      id={id}
      className="ct-submenu"
      role="group"
      aria-label={parent.name}
      // Hidden for the one frame before it is measured, so it never flashes in the wrong place
      style={pos ? { left: pos.left, top: pos.top } : { left: 0, top: 0, visibility: "hidden" }}
    >
      <p className="ct-submenu__title">{parent.name}</p>
      <ul>
        {/* "الكل": the whole category first, then its sub-categories (owner request 2026-11-29) */}
        <li>
          <a
            href={categoryPagePath(parent)}
            aria-label={`كل ${parent.name}`}
            aria-current={isSelectedCategory(selectedCategory, parent) && !selectedSub ? "true" : undefined}
            onClick={inPlaceClick(() => {
              showCategory(parent);
              onPicked();
            })}
          >
            الكل
          </a>
        </li>
        {subcategoriesOf(parent).map((sub) => (
          <li key={sub.id}>
            <a
              href={subCategoryHref(parent, sub)}
              aria-current={
                isSelectedCategory(selectedCategory, parent) && isSelectedCategory(selectedSub, sub) ? "true" : undefined
              }
              onClick={inPlaceClick(() => {
                selectSubCategory(parent, sub);
                onPicked();
              })}
            >
              {sub.name}
            </a>
          </li>
        ))}
      </ul>
    </div>
  );
}

/** One id for the pop-up list, shared by every chevron's aria-controls. */
export function useSubMenuId() {
  return `ct-submenu-${useId().replace(/:/g, "")}`;
}
