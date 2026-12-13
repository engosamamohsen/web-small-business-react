"use client";

import Link from "@/components/common/Link";
import { productLinkFrom } from "@/lib/product-url";
import styles from "./style.module.css";

// headingLevel: "h2" on a category page, whose own <h1> is the category's name (SEO round 3, D1); same look.
function HeroContent({ data, headingLevel = "h1" }: { data: any; headingLevel?: "h1" | "h2" }) {
  const Title = headingLevel;
  // Banner API contract: {type, product_id, category_id, link, title, desc, image}
  const linkLocation = (() => {
    if (data?.type === "product") {
      // product_id, or the id inside a legacy banner's slug; never the old /products/{slug} address
      const href = productLinkFrom({ id: data?.product_id, slug: data?.slug });
      if (href) return href;
    }
    // Category banners filter the home products grid to that category
    if (data?.type === "category" && data?.category_id != null)
      return `/?category=${data.category_id}#products`;
    if (data?.link) return data.link;
    return "/";
  })();
  return (
    <>
      <Link
        href={linkLocation}
        aria-label={`Navigate to ${data.title}`}
        className={`${styles.textContainer} absolute inset-0 z-[999] flex flex-col items-center justify-center gap-4 px-4 text-center`}
      >
        <Title
          // style={{ color: globalData.mainBackground }}
          className={`${styles.title} w-fit text-white`}
        >
          {data.title}
        </Title>
        <p className={`${styles.desc} text-white opacity-[0.8]`}>{data.desc}</p>
      </Link>
    </>
  );
}

export default HeroContent;
