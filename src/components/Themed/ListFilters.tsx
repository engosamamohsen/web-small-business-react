import { useId, useState } from "react";
import { ArrowUpDown, SlidersHorizontal, X } from "lucide-react";
import { PRODUCT_SORTS, filteredPageUrl, hasActiveFilters, type BrandOption, type ProductFilters } from "@/lib/products-query";
import "./themed.css";

// Sort and price filter above the products, every theme but Classic (which keeps ProductFilters). One slim line, so
// products start high on a phone: the sort applies at once, the price range opens under it, and what is applied
// shows as buttons that remove it. Searching is the header's job; its word shows here as one of those buttons. Same
// address parameters as ProductFilters (src/lib/products-query.ts).
export default function ListFilters({
    filters = {},
    priceRange,
    total,
    brands = [],
}: {
    /** The filters in the URL, read by the page on the server (same on both sides, so hydration matches). */
    filters?: ProductFilters;
    priceRange?: { min: number | null; max: number | null } | null;
    total?: number | null;
    /** Brands of the listed products; empty = no brand filter. */
    brands?: BrandOption[];
}) {
    const [open, setOpen] = useState(false);
    const [min, setMin] = useState(filters.minPrice ?? "");
    const [max, setMax] = useState(filters.maxPrice ?? "");
    const panel = useId();
    const brandName = brands.find((b) => String(b.id) === filters.brand)?.name;
    const [brand, setBrand] = useState(brandName ? filters.brand! : "");
    const active = hasActiveFilters(filters);

    const go = (change: ProductFilters) => window.location.assign(filteredPageUrl(window.location, { ...filters, ...change }));

    const { minPrice, maxPrice } = filters;
    const price =
        minPrice && maxPrice ? `من ${minPrice} إلى ${maxPrice} ج.م` : minPrice ? `من ${minPrice} ج.م` : maxPrice ? `حتى ${maxPrice} ج.م` : "";

    return (
        <form
            className="ct-filters ct-wrap"
            role="search"
            aria-label="تصفية المنتجات"
            onSubmit={(e) => {
                e.preventDefault();
                go({ minPrice: min, maxPrice: max, brand });
            }}
        >
            <div className="ct-filters__bar">
                <p className="ct-filters__count" role="status">
                    {total == null ? "" : active && total === 0 ? "لا توجد منتجات تطابق اختيارك" : `${total} منتج`}
                </p>
                <label className="ct-filters__sort">
                    <ArrowUpDown aria-hidden="true" />
                    <span className="sr-only">الترتيب</span>
                    <select id="filter-sort" value={filters.sort ?? ""} onChange={(e) => go({ sort: e.target.value })}>
                        {PRODUCT_SORTS.map((s) => (
                            <option key={s.value} value={s.value}>
                                {s.label}
                            </option>
                        ))}
                    </select>
                </label>
                <button
                    type="button"
                    className="ct-filters__toggle"
                    aria-expanded={open}
                    aria-controls={panel}
                    onClick={() => setOpen((o) => !o)}
                >
                    <SlidersHorizontal aria-hidden="true" />
                    {brands.length > 0 ? "تصفية" : "السعر"}
                </button>
            </div>

            <div className="ct-filters__panel" id={panel} hidden={!open}>
                {brands.length > 0 && (
                    <label className="ct-filters__brand">
                        الماركة
                        <select id="filter-brand" className="ct-field" value={brand} onChange={(e) => setBrand(e.target.value)}>
                            <option value="">كل الماركات</option>
                            {brands.map((b) => (
                                <option key={b.id} value={b.id}>
                                    {b.name}
                                </option>
                            ))}
                        </select>
                    </label>
                )}
                <label>
                    السعر من
                    <input
                        id="filter-min"
                        className="ct-field"
                        type="number"
                        min={0}
                        inputMode="numeric"
                        value={min}
                        onChange={(e) => setMin(e.target.value)}
                        placeholder={String(priceRange?.min ?? 0)}
                    />
                </label>
                <label>
                    إلى
                    <input
                        id="filter-max"
                        className="ct-field"
                        type="number"
                        min={0}
                        inputMode="numeric"
                        value={max}
                        onChange={(e) => setMax(e.target.value)}
                        placeholder={priceRange?.max != null ? String(priceRange.max) : ""}
                    />
                </label>
                <button type="submit" className="ct-btn">
                    تطبيق
                </button>
            </div>

            {active && (
                <ul className="ct-filters__active" aria-label="التصفية المطبقة">
                    {filters.q && (
                        <li>
                            <button type="button" onClick={() => go({ q: "" })} aria-label={`إزالة البحث: ${filters.q}`}>
                                «{filters.q}» <X aria-hidden="true" />
                            </button>
                        </li>
                    )}
                    {filters.brand && (
                        <li>
                            <button type="button" onClick={() => go({ brand: "" })} aria-label={`إزالة الماركة: ${brandName ?? ""}`}>
                                {brandName ?? "الماركة"} <X aria-hidden="true" />
                            </button>
                        </li>
                    )}
                    {price && (
                        <li>
                            <button type="button" onClick={() => go({ minPrice: "", maxPrice: "" })} aria-label={`إزالة السعر: ${price}`}>
                                {price} <X aria-hidden="true" />
                            </button>
                        </li>
                    )}
                    <li>
                        <button type="button" className="is-clear" onClick={() => go({ q: "", minPrice: "", maxPrice: "", sort: "", brand: "" })}>
                            مسح الكل
                        </button>
                    </li>
                </ul>
            )}
        </form>
    );
}
