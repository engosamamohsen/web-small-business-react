// Home page "sections" layout (docs/home-layout.md): the Offers row, then one row per category, each with up to 10
// products that scroll sideways. Title on the start side (right in Arabic), "More" on the end side. Rendered on the
// server (crawlable links), hydrated for the add-to-cart buttons. Classic uses its own card, the themes the themed one.
import { Product } from "@/components/Product/Product";
import { ThemedCard, ThemedMenuRow } from "@/components/Themed/ThemedProducts";
import { ChevronLeft, ChevronRight } from "lucide-react";
import { useCallback, useEffect, useRef, useState } from "react";
import {
    ALL_PRODUCTS_PATH,
    HOME_STRINGS,
    OFFERS_PATH,
    sectionPath,
    type HomeRow,
    type HomeSectionsData,
} from "@/lib/home-sections";
import type { ProductType } from "@/lib/types";
import type { ThemeLayout } from "@/themes/registry";

function Row({
    id,
    title,
    href,
    row,
    classic,
    defaultImage,
    offers = false,
    layout = "grid",
    eagerCards = 0,
}: {
    id: string;
    title: string;
    href: string;
    row: HomeRow;
    classic: boolean;
    defaultImage?: string;
    offers?: boolean;
    /** "menu" (Bistro): the row is a printed menu section, not a strip of cards that scrolls sideways. */
    layout?: ThemeLayout["products"];
    /** The first row: its first cards are on a phone's first screen, so their photos don't wait. */
    eagerCards?: number;
}) {
    const menu = !classic && layout === "menu";
    const headingId = `${id}-title`;
    const strip = useRef<HTMLUListElement>(null);
    // Arrows for a mouse (touch screens swipe): shown only once the row is wider than the page, each one
    // disabled at its end. RTL: scrollLeft runs from 0 down to minus the overflow.
    const [ends, setEnds] = useState<{ overflow: boolean; atStart: boolean; atEnd: boolean }>({ overflow: false, atStart: true, atEnd: true });
    const measure = useCallback(() => {
        const el = strip.current;
        if (!el) return;
        const max = el.scrollWidth - el.clientWidth;
        const pos = Math.abs(el.scrollLeft);
        setEnds({ overflow: max > 4, atStart: pos <= 4, atEnd: pos >= max - 4 });
    }, []);
    useEffect(() => {
        const el = strip.current;
        if (!el) return;
        measure();
        el.addEventListener("scroll", measure, { passive: true });
        const resize = typeof ResizeObserver !== "undefined" ? new ResizeObserver(measure) : null;
        resize?.observe(el);
        return () => {
            el.removeEventListener("scroll", measure);
            resize?.disconnect();
        };
    }, [measure]);
    const page = (toEnd: boolean) => {
        const el = strip.current;
        if (!el) return;
        const rtl = getComputedStyle(el).direction === "rtl";
        const step = Math.max(el.clientWidth * 0.85, 200) * (toEnd ? 1 : -1) * (rtl ? -1 : 1);
        el.scrollBy({ left: step });
    };
    return (
        <section className={`ct-homesec${offers ? " ct-homesec--offers" : ""}`} aria-labelledby={headingId}>
            <div className="ct-homesec__head">
                <h2 className="ct-homesec__title" id={headingId}>
                    <a href={href}>{title}</a>
                </h2>
                {ends.overflow && (
                    <div className="ct-homesec__nav">
                        <button type="button" className="ct-homesec__arrow" onClick={() => page(false)} disabled={ends.atStart} aria-label={HOME_STRINGS.prevLabel(title)} aria-controls={`${id}-strip`}>
                            <ChevronRight size={20} aria-hidden="true" />
                        </button>
                        <button type="button" className="ct-homesec__arrow" onClick={() => page(true)} disabled={ends.atEnd} aria-label={HOME_STRINGS.nextLabel(title)} aria-controls={`${id}-strip`}>
                            <ChevronLeft size={20} aria-hidden="true" />
                        </button>
                    </div>
                )}
                <a className="ct-homesec__more" href={href} aria-label={HOME_STRINGS.moreLabel(title)}>
                    <span>{HOME_STRINGS.more}</span>
                    {row.total > row.products.length && <span className="ct-homesec__count">({row.total})</span>}
                    <ChevronLeft size={18} aria-hidden="true" />
                </a>
            </div>
            <ul className={menu ? "ct-menu__list" : "ct-homesec__strip"} role="list" id={`${id}-strip`} ref={strip}>
                {row.products.map((product: ProductType, i) => (
                    <li className="ct-homesec__item" key={product.id}>
                        {classic ? (
                            <Product product={product} defaultImage={defaultImage} />
                        ) : menu ? (
                            <ThemedMenuRow product={product} defaultImage={defaultImage} cascade={null} />
                        ) : (
                            <ThemedCard product={product} defaultImage={defaultImage} cascade={null} eager={i < eagerCards} />
                        )}
                    </li>
                ))}
            </ul>
        </section>
    );
}

export default function HomeSections({
    data,
    classic,
    defaultImage,
}: {
    data: HomeSectionsData;
    classic: boolean;
    defaultImage?: string;
}) {
    return (
        <div className={`ct-homesecs${classic ? " ct-homesecs--classic container relative mx-auto px-4 sm:px-6 lg:px-8" : " ct-wrap"}`}>
            {data.offers && (
                <Row id="home-offers" title={HOME_STRINGS.offers} href={OFFERS_PATH} row={data.offers} classic={classic} defaultImage={defaultImage} offers />
            )}
            {data.sections.map((section) => (
                <Row
                    key={section.category.id}
                    id={`home-cat-${section.category.id}`}
                    title={section.category.name}
                    href={sectionPath(section.category)}
                    row={section}
                    classic={classic}
                    defaultImage={defaultImage}
                />
            ))}
            <div className="ct-homesecs__all">
                <a href={ALL_PRODUCTS_PATH} className="ct-homesecs__allbtn">
                    {HOME_STRINGS.browseAll}
                </a>
            </div>
        </div>
    );
}

/** One row, for pages that render each row as its own island (src/components/Home/HomeRows.astro). */
export { Row as HomeSectionRow };
