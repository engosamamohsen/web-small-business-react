"use client";

import { useState } from "react";
import Link from "@/components/common/Link";
import { productLinkFrom } from "@/lib/product-url";
import { MotionProvider, useFirstRender } from "@/components/motion/Reveal";
import { motionPreset } from "@/components/motion/presets";
import type { ThemeMotion } from "@/themes/registry";
import { m } from "motion/react";
import "./themed.css";
import { isBrokenImage, storeImageProps } from "@/lib/responsive-image";

export interface HeroSlide {
  id?: number | string;
  title?: string;
  desc?: string;
  image?: string;
  type?: string;
  product_id?: number | string | null;
  category_id?: number | string | null;
  slug?: string;
  link?: string | null;
}

// Same destinations as the classic banner (src/components/Hero/HeroContent.tsx).
export function bannerHref(slide: HeroSlide): string {
  if (slide?.type === "product") {
    // product_id, or the id inside a legacy banner's slug; never the old /products/{slug} address
    const href = productLinkFrom({ id: slide.product_id, slug: slide.slug });
    if (href) return href;
  }
  if (slide?.type === "category" && slide.category_id != null) {
    return `/?category=${slide.category_id}#products`;
  }
  if (slide?.link) return slide.link;
  return "#products";
}

/**
 * Banners for every theme but Classic and the ones that draw their own home page. The HTML is the same for all;
 * each theme lays the words and the photo out its own way (themed.css → Hero). With no banners it becomes the store
 * intro: the store's name and about text with a button to the products. A banner whose photo fails to load is drawn
 * as words only.
 */
export default function ThemedHero({
  slides,
  storeName,
  about,
  cta,
  motion,
  headingLevel = "h1",
}: {
  slides: HeroSlide[];
  storeName?: string;
  about?: string;
  cta: string;
  motion?: ThemeMotion;
  /** "h2" on a category page, whose own <h1> is the category's name (SEO round 3, D1). */
  headingLevel?: "h1" | "h2";
}) {
  const Title = headingLevel;
  const [index, setIndex] = useState(0);
  // The first slide is server HTML and gets the CSS entrance (themed.css); slides the
  // visitor switches to enter with the theme's motion preset.
  const preset = motionPreset(motion);
  const switched = !useFirstRender();
  const enter = preset && switched ? preset.from : false;

  const [failed, setFailed] = useState<string[]>([]);
  // A photo-only banner whose photo is gone has nothing left to show
  const shown = slides.filter((s) => s.title || s.desc || (s.image && !failed.includes(s.image)));
  const items: HeroSlide[] = slides.length
    ? shown
    : [{ title: storeName, desc: about?.replace(/\s+/g, " ").trim() }];
  const current = Math.min(index, items.length - 1);
  const slide: HeroSlide = items[current] ?? {};
  const isIntro = slides.length === 0;
  const href = isIntro ? "#products" : bannerHref(slide);
  const hasMedia = Boolean(slide.image) && !failed.includes(slide.image!);

  if (!slide.title && !slide.desc && !hasMedia) return null;

  return (
    <MotionProvider>
      <section
        className="ct-hero"
        aria-label={isIntro ? storeName : "العروض"}
      >
        <div
          className={hasMedia ? "ct-hero__frame has-media" : "ct-hero__frame"}
        >
          <m.div
            key={`text-${index}`}
            className="ct-hero__text"
            initial={enter}
            animate={{ opacity: 1, x: 0, y: 0, scale: 1 }}
            transition={preset?.transition}
          >
            {/* The page's one h1: the store's name, or the banner on screen (Classic does the same); an h2 on a
                category page, where the category's name is the h1 */}
            {slide.title && <Title className="ct-hero__title">{slide.title}</Title>}
            {slide.desc && <p className="ct-hero__desc">{slide.desc}</p>}
            <Link href={href} className="ct-btn">
              {cta}
            </Link>
          </m.div>
          {hasMedia && (
            <m.div
              key={`media-${index}`}
              className="ct-hero__media"
              initial={preset && switched ? { opacity: 0, scale: 1.04 } : false}
              animate={{ opacity: 1, scale: 1 }}
              transition={{ duration: 0.7, ease: "easeOut" }}
            >
              <img
                {...storeImageProps(slide.image, "100vw", 1600)}
                alt={slide.title ? `صورة إعلان ${slide.title}` : "صورة إعلانية"}
                loading={index === 0 ? "eager" : "lazy"}
                fetchPriority={index === 0 ? "high" : undefined}
                decoding="async"
                ref={(node) => { if (node && slide.image && isBrokenImage(node)) setFailed((list) => [...list, slide.image!]); }}
                onError={(e) => { if (slide.image && isBrokenImage(e.currentTarget)) setFailed((list) => [...list, slide.image!]); }}
              />
            </m.div>
          )}
        </div>

        {items.length > 1 && (
          <div className="ct-hero__nav">
            {items.map((item, i) => (
              <button
                key={item.id ?? i}
                type="button"
                className="ct-hero__dot"
                aria-label={`الإعلان ${i + 1}${item.title ? `: ${item.title}` : ""}`}
                aria-current={i === current}
                onClick={() => setIndex(i)}
              />
            ))}
          </div>
        )}
      </section>
    </MotionProvider>
  );
}
