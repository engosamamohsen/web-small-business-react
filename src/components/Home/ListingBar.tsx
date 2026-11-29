// The listing page of the "sections" home layout (docs/home-layout.md): a categories dropdown that opens each
// category's own page (full navigation, so every category keeps its own address and Google tags), and a link back
// to the home page. The filters (search / price / sort) and the products follow it on the page.
import { ChevronLeft } from "lucide-react";
import { ALL_PRODUCTS_PATH, HOME_STRINGS, OFFERS_PATH } from "@/lib/home-sections";
import { categoryPagePath } from "@/lib/category/category-param";
import type { CategoryType } from "@/lib/types";

export default function ListingBar({
    categories,
    current,
    offers,
    title,
}: {
    categories: CategoryType[];
    /** The page's own path: "/?category=…", OFFERS_PATH or ALL_PRODUCTS_PATH ("" when none matches). */
    current: string;
    offers: boolean;
    title: string;
}) {
    const options = [
        { value: ALL_PRODUCTS_PATH, label: HOME_STRINGS.allProducts },
        ...(offers ? [{ value: OFFERS_PATH, label: HOME_STRINGS.offers }] : []),
        ...categories.map((c) => ({ value: categoryPagePath(c), label: c.name ?? "" })),
    ];
    const selected = options.some((o) => o.value === current) ? current : "";

    return (
        <div className="ct-listbar container relative mx-auto px-4 sm:px-6 lg:px-8">
            <nav className="ct-listbar__crumbs" aria-label="breadcrumb">
                <a href="/">
                    {HOME_STRINGS.home}
                </a>
                <ChevronLeft size={14} aria-hidden="true" className="ct-listbar__sep" />
                <span aria-current="page">{title}</span>
            </nav>
            <label className="ct-listbar__pick">
                <span className="ct-listbar__label">{HOME_STRINGS.pickCategory}</span>
                <select
                    className="ct-listbar__select"
                    value={selected}
                    onChange={(e) => {
                        if (e.target.value) window.location.assign(e.target.value);
                    }}
                >
                    {!selected && <option value="">{title}</option>}
                    {options.map((o) => (
                        <option key={o.value} value={o.value}>
                            {o.label}
                        </option>
                    ))}
                </select>
            </label>
        </div>
    );
}
