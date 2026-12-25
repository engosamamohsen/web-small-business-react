"use client";

import { useProductsFilter } from "@/hooks/useProductsFilter";
import { useSearchParams } from "@/lib/navigation";
import { categoryHeadingFor, type CategoryHeading } from "@/lib/category/category-heading";
import ThemedPager from "./ThemedPager";
import { ProductType } from "@/lib/types";
import { buildProductPath } from "@/lib/product-url";
import { autoSelectedExtra } from "@/lib/product/variations";
import { isPriceOnRequest, PRICE_ON_REQUEST } from "@/lib/price-display";
import Link from "@/components/common/Link";
import { ButtonAddToCart } from "@/components/Product/ButtonAddToCart";
import { revealProps } from "@/components/motion/scroll-reveal";
import type { ThemeLayout } from "@/themes/registry";
import "./themed.css";
import { isBrokenImage, storeImageProps } from "@/lib/responsive-image";
import { useState } from "react";
import { collectProductImages } from "@/components/products/detail-components/gallery-images";
import { isPlaceholderImage } from "@/lib/placeholder-image";
import { plainText } from "@/lib/product/card-product";
import RatingStars from "@/components/Reviews/RatingStars";
import { productRating } from "@/lib/product-reviews/api";

// ─── Price helpers (same maths as the classic card, src/components/Product/Product.tsx) ───

function discountOf(product: ProductType): number {
  const raw = product?.discount ?? 0;
  return typeof raw === "number" ? raw : parseFloat(String(raw)) || 0;
}

function prices(product: ProductType) {
  // + the extra of a choice picked for the customer (required group, one available choice).
  // Like the server: the discount applies to the product price only, the extra at full price.
  const price = Number(product?.price) || 0;
  const extra = autoSelectedExtra(product?.variations);
  const base = price + extra;
  const discount = discountOf(product);
  const hasDiscount = price > 0 && discount > 0;
  const now = hasDiscount
    ? parseFloat((price - (price * discount) / 100 + extra).toFixed(2))
    : base;
  return { base, now, discount, hasDiscount };
}

const money = (n: number) => `${n % 1 === 0 ? n : n.toFixed(2)} ج.م`;

// The API's "no image" placeholder is not a real photo (collectProductImages drops it).
function firstImage(product: ProductType, defaultImage?: string): string {
  // The platform's own default is a placeholder too; a default the store uploaded is kept
  const storeDefault = isPlaceholderImage(defaultImage) ? "" : defaultImage!.trim();
  return collectProductImages(product)[0] || storeDefault;
}

/** No photo, or it failed to load: the product's first letter, large, on the theme's quiet ground. */
function NoPhoto({ name }: { name?: string }) {
  return (
    <span className="ct-nophoto" aria-hidden="true">
      {Array.from(name?.trim() ?? "")[0] ?? ""}
    </span>
  );
}

// ─── Grid card (every theme but Bistro) ───────────────────────────────────────

function Card({
  product,
  defaultImage,
  cascade,
  eager = false,
}: {
  product: ProductType;
  defaultImage?: string;
  /**
   * Place in its row, for the scroll-reveal cascade (src/components/motion/scroll-reveal.ts). null: no reveal (the
   * home page rows scroll sideways, where a card off to the side would wait hidden).
   */
  cascade: number | null;
  /** On the first screen: its photo is downloaded at once instead of when the page has been laid out. */
  eager?: boolean;
}) {
  const { base, now, discount, hasDiscount } = prices(product);
  const [broken, setBroken] = useState(false); // the photo failed to load: show "no image"
  const image = broken ? "" : firstImage(product, defaultImage);
  const href = buildProductPath(product);

  return (
    <article className="ct-card" {...(cascade === null ? {} : revealProps(cascade))}>
      <Link
        href={href}
        className="ct-card__img"
        aria-label={`عرض تفاصيل ${product.name}`}
      >
        {image ? (
          <img
            {...storeImageProps(image, "(min-width: 1024px) 300px, (min-width: 640px) 33vw, 50vw", 400, 160)}
            alt={`صورة المنتج ${product.name}`}
            loading={eager ? "eager" : "lazy"}
            fetchPriority={eager ? "high" : undefined}
            decoding="async"
            ref={(node) => { if (isBrokenImage(node)) setBroken(true); }}
            onError={(e) => { if (isBrokenImage(e.currentTarget)) setBroken(true); }}
          />
        ) : (
          <NoPhoto name={product.name} />
        )}
      </Link>
      {hasDiscount && (
        <span className="ct-badge">
          <span className="sr-only">خصم </span>
          {discount}%
        </span>
      )}
      <div className="ct-card__body">
        {product.brand?.name && <span className="ct-card__brand">{product.brand.name}</span>}
        {product.category?.name && (
          <span className="ct-card__cat">{product.category.name}</span>
        )}
        <Link href={href}>
          <h3 className="ct-card__name">{product.name}</h3>
        </Link>
        <RatingStars rating={productRating(product.rating)} className="ct-card__rating" />
        <div className="ct-card__foot">
          <span className="ct-price">
            {/* Price 0 = "price on request" (src/lib/price-display.ts) */}
            <span className="ct-price__now">{isPriceOnRequest(now) ? PRICE_ON_REQUEST : money(now)}</span>
            {hasDiscount && !isPriceOnRequest(now) && (
              <span className="ct-price__was">{money(base)}</span>
            )}
          </span>
          <span className="ct-add">
            <ButtonAddToCart product={product} />
          </span>
        </div>
      </div>
    </article>
  );
}

// ─── Menu row (Bistro) ─────────────────────────────────────────────────────────

function MenuRow({
  product,
  defaultImage,
  cascade,
}: {
  product: ProductType;
  defaultImage?: string;
  /** Place in its row, for the scroll-reveal cascade (src/components/motion/scroll-reveal.ts); null: no reveal. */
  cascade: number | null;
}) {
  const { base, now, discount, hasDiscount } = prices(product);
  const [broken, setBroken] = useState(false); // a photo that fails to load is hidden
  const image = broken ? "" : firstImage(product, defaultImage);
  const href = buildProductPath(product);
  const description = plainText(product.description);

  return (
    <article className="ct-row" {...(cascade === null ? {} : revealProps(cascade))}>
      <div className="ct-row__body">
        <div className="ct-row__line">
          <Link href={href}>
            <h3 className="ct-row__name">{product.name}</h3>
          </Link>
          <span className="ct-row__dots" aria-hidden="true" />
          <span className="ct-row__prices">
            {hasDiscount && !isPriceOnRequest(now) && <span className="ct-row__was">{money(base)}</span>}
            <span className="ct-row__price">{isPriceOnRequest(now) ? PRICE_ON_REQUEST : money(now)}</span>
          </span>
        </div>
        {product.brand?.name && <span className="ct-card__brand">{product.brand.name}</span>}
        {description && <p className="ct-row__desc">{description}</p>}
        <RatingStars rating={productRating(product.rating)} className="ct-row__rating" />
        {hasDiscount && <span className="ct-row__tag">خصم {discount}%</span>}
      </div>
      <div className={image ? "ct-row__side has-photo" : "ct-row__side"}>
        {image && (
          <Link
            href={href}
            className="ct-row__img"
            aria-label={`عرض تفاصيل ${product.name}`}
          >
            <img
              {...storeImageProps(image, "112px", 112)}
              width={112}
              height={112}
              alt={`صورة ${product.name}`}
              loading="lazy"
              decoding="async"
              ref={(node) => { if (isBrokenImage(node)) setBroken(true); }}
              onError={(e) => { if (isBrokenImage(e.currentTarget)) setBroken(true); }}
            />
          </Link>
        )}
        <span className="ct-add">
          <ButtonAddToCart product={product} />
        </span>
      </div>
    </article>
  );
}

/** Products keep their order; each category becomes a menu section. */
function groupByCategory(products: ProductType[]) {
  const groups: { name: string; items: ProductType[] }[] = [];
  for (const product of products) {
    const name = product.category?.name || "أصناف أخرى";
    const group = groups.find((g) => g.name === name);
    if (group) group.items.push(product);
    else groups.push({ name, items: [product] });
  }
  return groups;
}

// ─── Section ──────────────────────────────────────────────────────────────────

/** The home-page product list for the non-classic themes (grid cards or menu rows). */
export default function ThemedProducts({
  products,
  defaultImage,
  layout,
  title,
  query = "",
  categoryHeading = null,
  eagerCards = 0,
}: {
  // Same shape the classic ProductsSection gets from the page (products API items).
  products?: { data?: any[]; pagination?: any };
  defaultImage?: string;
  layout: ThemeLayout["products"];
  /** null on a listing page, whose bar already names it (ListingBar). */
  title: string | null;
  /** The page's query string from the server render (the browser reads its own address once running). */
  query?: string;
  /** On a category page (catalog layout): its name is the page's <h1> while the address shows it (SEO round 3, D1). */
  categoryHeading?: CategoryHeading | null;
  /** Cards already on a phone's first screen (a listing page, which has no hero above it). */
  eagerCards?: number;
}) {
  const {
    products: list,
    pagination,
    isLoading,
    isEmpty,
  } = useProductsFilter(products?.data, products?.pagination);
  const items: ProductType[] = list ?? [];
  // Page links: the server has no window, so it uses the query it was given; the browser follows its address
  // (a category picked in place changes it without a reload).
  const liveParams = useSearchParams();
  const params = typeof window === "undefined" ? new URLSearchParams(query) : liveParams;
  const categoryName = categoryHeadingFor(categoryHeading, params);
  const Heading = categoryName ? "h1" : "h2";

  let body;
  if (isLoading) {
    body = (
      <div className="ct-state" role="status">
        <span className="ct-spinner" aria-hidden="true" />
        جاري تحميل المنتجات...
      </div>
    );
  } else if (isEmpty || items.length === 0) {
    body = (
      <div className="ct-state">
        <strong>لا توجد منتجات هنا</strong>
        جرّب قسماً آخر.
      </div>
    );
  } else if (layout === "menu") {
    body = groupByCategory(items).map((group) => (
      <section
        key={group.name}
        className="ct-menu__group"
        aria-label={group.name}
      >
        <h3 className="ct-title ct-title--menu" {...revealProps()}>
          {group.name}
        </h3>
        <div className="ct-menu__list">
          {group.items.map((product, i) => (
            <MenuRow
              key={product.id}
              product={product}
              defaultImage={defaultImage}
              cascade={i % 2}
            />
          ))}
        </div>
      </section>
    ));
  } else {
    body = (
      <div className="ct-grid">
        {items.map((product, i) => (
          <Card
            key={product.id}
            product={product}
            defaultImage={defaultImage}
            cascade={i % 4}
            eager={i < eagerCards}
          />
        ))}
      </div>
    );
  }

  return (
    <div className="ct-products ct-wrap">
      {(categoryName ?? title) && (
        <Heading className="ct-title" {...revealProps()}>
          {categoryName ?? title}
        </Heading>
      )}
      {body}
      {!isLoading && items.length > 0 && <ThemedPager params={params} last={Number(pagination?.last_page) || 1} />}
    </div>
  );
}

/** The grid card and the menu row, also used by the home page rows (src/components/Home/HomeSections.tsx). */
export { Card as ThemedCard, MenuRow as ThemedMenuRow };
