// The listing page of the "sections" home layout (docs/home-layout.md): a categories dropdown that opens each
// category's own page (full navigation, so every category keeps its own address and Google tags), and a link back
// to the home page. The filters (search / price / sort) and the products follow it on the page.
import { ChevronLeft } from "lucide-react";
import { useEffect, useRef } from "react";
import { ALL_PRODUCTS_PATH, HOME_STRINGS, OFFERS_PATH } from "@/lib/home-sections";
import { categoryPagePath, subCategoryPagePath } from "@/lib/category/category-param";
import type { CategoryType } from "@/lib/types";

export default function ListingBar({
    categories,
    current,
    parent = null,
    subNav = [],
    offers,
    title,
}: {
    categories: CategoryType[];
    /** The page's own path: "/?category=…", OFFERS_PATH or ALL_PRODUCTS_PATH ("" when none matches). */
    current: string;
    /** On a sub-category's page: its main category, as the middle step of the breadcrumb. */
    parent?: { name: string; href: string } | null;
    /** On a department with sub-categories: "الكل" then each sub-category, as links (crawlable, no JavaScript). */
    subNav?: { label: string; href: string; current: boolean }[];
    offers: boolean;
    title: string;
}) {
    const options = [
        { value: ALL_PRODUCTS_PATH, label: HOME_STRINGS.allProducts },
        ...(offers ? [{ value: OFFERS_PATH, label: HOME_STRINGS.offers }] : []),
        // Each main category, then its sub-categories indented under it (a native select has no selectable groups)
        ...categories.flatMap((c) => [
            { value: categoryPagePath(c), label: c.name ?? "" },
            ...(c.subcategories ?? [])
                .filter((s) => s?.id !== undefined && s?.id !== null)
                .map((s) => ({ value: subCategoryPagePath(c, s), label: `\u00A0\u00A0— ${s.name ?? ""}` })),
        ]),
    ];
    const selected = options.some((o) => o.value === current) ? current : "";
    // A sub-category far along the row: bring its link into view (the row scrolls sideways on phones)
    const subsRef = useRef<HTMLUListElement>(null);
    useEffect(() => {
        const list = subsRef.current;
        const active = list?.querySelector<HTMLElement>('[aria-current="page"]');
        if (!list || !active) return;
        const box = list.getBoundingClientRect();
        const link = active.getBoundingClientRect();
        // Only when it is cut off; the start side is the right in Arabic
        if (link.left < box.left || link.right > box.right) list.scrollLeft += link.right - box.right + 16;
    }, []);

    return (
        <div className="ct-listbar container relative mx-auto px-4 sm:px-6 lg:px-8">
            <nav className="ct-listbar__crumbs" aria-label="breadcrumb">
                <a href="/">
                    {HOME_STRINGS.home}
                </a>
                <ChevronLeft size={14} aria-hidden="true" className="ct-listbar__sep" />
                {parent && (
                    <>
                        <a href={parent.href}>{parent.name}</a>
                        <ChevronLeft size={14} aria-hidden="true" className="ct-listbar__sep" />
                    </>
                )}
                {/* The listing page's main heading (SEO round 3): the hero and its <h1> are not shown here, so the
                    category / offers / search title is the page's <h1>, styled exactly like the crumb it was. */}
                <h1 aria-current="page" className="ct-listbar__title">{title}</h1>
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
            {subNav.length > 1 && (
                <nav className="ct-listbar__subs" aria-label={HOME_STRINGS.subCategories}>
                    <ul role="list" ref={subsRef}>
                        {subNav.map((item) => (
                            <li key={item.href}>
                                <a href={item.href} aria-current={item.current ? "page" : undefined}>
                                    {item.label}
                                </a>
                            </li>
                        ))}
                    </ul>
                </nav>
            )}
        </div>
    );
}
