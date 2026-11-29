// Home page "sections" layout (docs/home-layout.md): the Offers row, then one row per category, each with up to 10
// products that scroll sideways. Title on the start side (right in Arabic), "More" on the end side. Rendered on the
// server (crawlable links), hydrated for the add-to-cart buttons. Classic uses its own card, the themes the themed one.
import { Product } from "@/components/Product/Product";
import { ThemedCard } from "@/components/Themed/ThemedProducts";
import { ChevronLeft } from "lucide-react";
import {
    ALL_PRODUCTS_PATH,
    HOME_STRINGS,
    OFFERS_PATH,
    sectionPath,
    type HomeRow,
    type HomeSectionsData,
} from "@/lib/home-sections";
import type { ProductType } from "@/lib/types";

function Row({
    id,
    title,
    href,
    row,
    classic,
    defaultImage,
    offers = false,
}: {
    id: string;
    title: string;
    href: string;
    row: HomeRow;
    classic: boolean;
    defaultImage?: string;
    offers?: boolean;
}) {
    const headingId = `${id}-title`;
    return (
        <section className={`ct-homesec${offers ? " ct-homesec--offers" : ""}`} aria-labelledby={headingId}>
            <div className="ct-homesec__head">
                <h2 className="ct-homesec__title" id={headingId}>
                    <a href={href}>{title}</a>
                </h2>
                <a className="ct-homesec__more" href={href} aria-label={HOME_STRINGS.moreLabel(title)}>
                    <span>{HOME_STRINGS.more}</span>
                    {row.total > row.products.length && <span className="ct-homesec__count">({row.total})</span>}
                    <ChevronLeft size={18} aria-hidden="true" />
                </a>
            </div>
            <ul className="ct-homesec__strip" role="list">
                {row.products.map((product: ProductType) => (
                    <li className="ct-homesec__item" key={product.id}>
                        {classic ? (
                            <Product product={product} defaultImage={defaultImage} />
                        ) : (
                            <ThemedCard product={product} defaultImage={defaultImage} cascade={null} />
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
