"use client";

import Image from "@/components/common/Image";
import { currentSearch } from "@/lib/privacy/current-search";
import { Swiper, SwiperSlide } from "swiper/react";
import { Navigation, Autoplay } from "swiper/modules";
import styles from "./style.module.css";
import "swiper/css";
import "swiper/css/navigation";
import { cn } from "@/utils/utils";
import { useSearchParams } from "@/lib/navigation";
import React from 'react';
import { LayoutGrid } from "lucide-react";
import { CategoryType } from "@/lib/types";
import { categoryPagePath, categoryParam, inPlaceClick, isSelectedCategory } from "@/lib/category/category-param";
import { selectSubCategory, subCategoryHref, subcategoriesOf, type SubcategoryDisplay } from "@/lib/category/menu-layout";
import { SubMenuPopover, SubToggle, useSubMenu, useSubMenuId } from "./SubMenu";


export default function CategorySwiper({
  categories,
  initialCategory = null,
  initialSubCategory = null,
  subDisplay = "default",
}: {
  categories: any;
  /** The page's ?category= value. The server can't read the browser URL, so it renders this. */
  initialCategory?: string | null;
  /** The page's ?sub_category= value (same reason), for the dropdown / show-all sub-categories. */
  initialSubCategory?: string | null;
  /** Menu layout → sub-categories (docs/menu-layout.md). "default" draws exactly the original row. */
  subDisplay?: SubcategoryDisplay;
}) {
  const searchParams = useSearchParams();
  // Same value on the server and in the hydrating browser (as in Themed/CategoryNav), so a direct
  // link shows its category selected in the first HTML; afterwards the URL decides.
  const selectedParam =
    typeof window === "undefined" ? initialCategory : searchParams.get("category");
  const selectedSubParam =
    typeof window === "undefined" ? initialSubCategory : searchParams.get("sub_category");
  const subMenu = useSubMenu();
  const subMenuId = useSubMenuId();

  // Only enable loop if we have enough slides (more than max slidesPerView)
  const categoryCount = categories?.categoriesData?.length || 0;
  const enableLoop = categoryCount > 14;

  const onCategoryClick = (category: CategoryType) => {
    const sp = new URLSearchParams(currentSearch());
    const current = sp.get("category");
    // Safe when the category has no slug (API slug: null): "<id>" instead of a crash
    const nextId = categoryParam(category);

    if (isSelectedCategory(current, category)) {
      // Unselect category
      sp.delete("category");
      sp.delete("sub_category");
      sp.set("page", "1");
      // Use pushState to update URL without full page reload
      window.history.pushState({}, '', `${window.location.pathname}?${sp}`);
      return;
    }

    // Switch category
    sp.delete("sub_category");
    sp.set("page", "1");
    sp.set("category", nextId);
    // alert("sp:"+window.location.pathname);

    // Use pushState to update URL without full page reload
    window.history.pushState({}, '', `${window.location.pathname}?${sp}`);
    scrollToProducts({ elementId: "products", top: 270 });
  };

  // "All" — clears the category filter (same mechanics as unselecting)
  const onAllClick = () => {
    const sp = new URLSearchParams(currentSearch());
    sp.delete("category");
    sp.delete("sub_category");
    sp.set("page", "1");
    window.history.pushState({}, '', `${window.location.pathname}?${sp}`);
    scrollToProducts({ elementId: "products", top: 270 });
  };

  return (
    <div ref={subMenu.wrapRef} className={cn("relative", styles["fade-edges"])}>
      <div className="container py-2">
        <Swiper
          modules={[Navigation, Autoplay]}
          navigation
          autoplay={
            selectedParam
              ? false
              : {
                delay: 2800,
                disableOnInteraction: true,
                pauseOnMouseEnter: true,
              }
          }
          onTouchStart={(swiper) => swiper.autoplay?.stop()}
          onClick={(swiper) => swiper.autoplay?.stop()}
          breakpoints={{
            320: { slidesPerView: 3.2, spaceBetween: 8 },
            420: { slidesPerView: 4.2, spaceBetween: 10 },
            640: { slidesPerView: 6.2, spaceBetween: 12 },
            768: { slidesPerView: 8.2, spaceBetween: 14 },
            1024: { slidesPerView: 10.2, spaceBetween: 14 },
            1280: { slidesPerView: 12.2, spaceBetween: 16 },
            1536: { slidesPerView: 14.2, spaceBetween: 18 },
          }}
          loop={enableLoop}
          className={cn(styles["categories-swiper"], "min-h-fit")}
        >
          {categoryCount > 0 && (
            <SwiperSlide key="all-categories" className="group py-3 max-md:py-2">
              <AllCategoriesBox
                isActive={!selectedParam}
                onClick={onAllClick}
              />
            </SwiperSlide>
          )}
          {categories?.categoriesData?.flatMap((category: CategoryType) => {
            const isActive = isSelectedCategory(selectedParam, category);

            if (subDisplay === "default") {
              return [
                <SwiperSlide
                  key={category.id}
                  className="group py-3 max-md:py-2"
                >
                  <CategoryBox
                    category={category}
                    isActive={isActive}
                    onClick={() => onCategoryClick(category)}
                  />
                </SwiperSlide>,
              ];
            }

            // Dropdown: a chevron opens the sub-categories under the category.
            // Show all: the sub-categories follow their category as smaller items.
            const subs = subDisplay === "expanded" ? subcategoriesOf(category) : [];
            return [
              <SwiperSlide key={category.id} className="group py-3 max-md:py-2">
                <div className="relative" data-menu-item="">
                  <CategoryBox
                    category={category}
                    isActive={isActive}
                    onClick={() => onCategoryClick(category)}
                  />
                  {subDisplay === "dropdown" && (
                    <SubToggle
                      category={category}
                      className="ct-subtoggle--swiper"
                      expanded={subMenu.open?.parent.id === category.id}
                      controls={subMenuId}
                      onToggle={(button) => subMenu.toggle(category, button)}
                    />
                  )}
                </div>
              </SwiperSlide>,
              ...subs.map((sub) => (
                <SwiperSlide key={`${category.id}-${sub.id}`} className="group py-3 max-md:py-2">
                  <CategoryBox
                    category={sub}
                    isSub
                    href={subCategoryHref(category, sub)}
                    isActive={isActive && isSelectedCategory(selectedSubParam, sub)}
                    onClick={() => selectSubCategory(category, sub, 270)}
                  />
                </SwiperSlide>
              )),
            ];
          })}
        </Swiper>
      </div>
      {subDisplay === "dropdown" && (
        <SubMenuPopover
          id={subMenuId}
          open={subMenu.open}
          selectedCategory={selectedParam}
          selectedSub={selectedSubParam}
          onPicked={() => subMenu.close()}
        />
      )}
    </div>
  );
}

// The category boxes are real links (search engines follow them to each category page,
// owner decision 2026-11-23); a plain click still filters in place without a reload (inPlaceClick).

function AllCategoriesBox({
  onClick,
  isActive,
}: {
  onClick: () => void;
  isActive: boolean;
}) {
  return (
    <a
      href="/"
      onClick={inPlaceClick(onClick)}
      className="flex w-full flex-col items-center gap-2 outline-none"
      aria-current={isActive ? "true" : undefined}
      aria-label="كل الفئات"
      suppressHydrationWarning
    >
      <div
        className={cn(
          "relative grid place-items-center rounded-full bg-white transition-all duration-200",
          "h-[68px] w-[68px] max-md:h-[56px] max-md:w-[56px]",
          "ring-1 ring-gray-200 shadow-sm",
          "group-hover:-translate-y-0.5 group-hover:shadow-md",
          isActive &&
          "ring-2 ring-[var(--main-color)] shadow-[0_6px_18px_rgba(0,0,0,0.15)] bg-orange-50/40"
        )}
        suppressHydrationWarning
      >
        <LayoutGrid
          className={cn(
            "h-6 w-6 text-gray-500 transition-colors max-md:h-5 max-md:w-5",
            isActive && "text-[var(--main-color)]"
          )}
          suppressHydrationWarning
        />
      </div>

      <span
        className={cn(
          "max-w-[88px] text-center text-[13.5px] font-semibold leading-snug text-gray-800",
          "max-md:max-w-[72px] max-md:text-[12px]",
          isActive && "text-[var(--main-color)]"
        )}
        suppressHydrationWarning
      >
        الكل
      </span>
    </a>
  );
}

function CategoryBox({
  category,
  onClick,
  isActive,
  isSub = false,
  href,
}: {
  category: CategoryType;
  onClick: () => void;
  isActive: boolean;
  /** Menu layout "show all": a sub-category drawn after its category, smaller. */
  isSub?: boolean;
  href?: string;
}) {
  return (
    <a
      href={href ?? categoryPagePath(category)}
      onClick={inPlaceClick(onClick)}
      className="flex w-full flex-col items-center gap-2 outline-none"
      aria-current={isActive ? "true" : undefined}
      aria-label={`Category ${category.name}`}
      suppressHydrationWarning
    >
      <div
        className={cn(
          "relative grid place-items-center rounded-full bg-white transition-all duration-200",
          // size responsive
          isSub ? "h-[54px] w-[54px] max-md:h-[46px] max-md:w-[46px]" : "h-[68px] w-[68px] max-md:h-[56px] max-md:w-[56px]",
          // base ring + shadow
          "ring-1 ring-gray-200 shadow-sm",
          // hover
          "group-hover:-translate-y-0.5 group-hover:shadow-md",
          // active
          isActive &&
          "ring-2 ring-[var(--main-color)] shadow-[0_6px_18px_rgba(0,0,0,0.15)] bg-orange-50/40"
        )}
        suppressHydrationWarning
      >
        <div className="relative h-[85%] w-[85%] overflow-hidden rounded-full">
          {category.icon ? (
            <Image
              src={category.icon}
              alt={`أيقونة قسم ${category.name}`}
              fill
              sizes="80px"
              style={{ width: "100px", height: "100px" }}
              className="object-cover transition duration-200 group-hover:brightness-95"
              priority={category.id === 1}
            />
          ) : (
            // v1/categories returns no icon — show the category initial instead
            <div className="grid h-full w-full place-items-center bg-orange-50 text-xl font-bold text-[var(--main-color,#f97316)]">
              {category.name?.charAt(0) ?? "؟"}
            </div>
          )}
        </div>
      </div>

      <span
        className={cn(
          "max-w-[88px] text-center text-[13.5px] font-semibold leading-snug text-gray-800",
          "max-md:max-w-[72px] max-md:text-[12px]",
          isActive && "text-[var(--main-color)]"
        )}
        suppressHydrationWarning
      >
        {category.name}
      </span>
    </a>
  );
}

export const scrollToProducts = ({
  elementId,
  top = 0,
}: {
  elementId: string;
  top?: number;
}) => {
  const element = document.getElementById(elementId);
  if (!element) return;

  const elementPosition = element.getBoundingClientRect().top + window.scrollY;
  window.scrollTo({
    top: elementPosition - top,
    behavior: "smooth",
  });
};
