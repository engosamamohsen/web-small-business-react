// Page links under the themed product list (every theme but Classic, whose ProductsSection has its own).
// Plain links built by src/lib/pager.ts: every page works without JavaScript and search engines can reach every
// product. Rendered by ThemedProducts, so it follows the list when a category is picked in place.
import { buildPager } from "@/lib/pager";
import "./pager.css";

const Back = () => (
    <svg viewBox="0 0 24 24" width="18" height="18" aria-hidden="true">
        <path d="M9 6l6 6-6 6" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" />
    </svg>
);
const Forward = () => (
    <svg viewBox="0 0 24 24" width="18" height="18" aria-hidden="true">
        <path d="M15 6l-6 6 6 6" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" />
    </svg>
);

export default function ThemedPager({ params, last }: { params: URLSearchParams; last: number }) {
    const pager = buildPager(params, Number(params.get("page")) || 1, last);
    if (!pager) return null;
    return (
        <nav className="ct-pager" aria-label="صفحات المنتجات">
            {pager.prev ? (
                <a className="ct-pager__step" href={pager.prev} rel="prev">
                    <Back />
                    <span>السابق</span>
                </a>
            ) : (
                <span className="ct-pager__step" aria-disabled="true">
                    <Back />
                    <span>السابق</span>
                </span>
            )}
            <ol className="ct-pager__pages">
                {pager.items.map((item) =>
                    item.kind === "gap" ? (
                        <li key={item.key} className="ct-pager__gap" aria-hidden="true">
                            …
                        </li>
                    ) : (
                        <li key={item.page}>
                            <a
                                className="ct-pager__page"
                                href={item.href}
                                aria-current={item.current ? "page" : undefined}
                                aria-label={`صفحة ${item.page}`}
                            >
                                {item.page}
                            </a>
                        </li>
                    ),
                )}
            </ol>
            {pager.next ? (
                <a className="ct-pager__step" href={pager.next} rel="next">
                    <span>التالي</span>
                    <Forward />
                </a>
            ) : (
                <span className="ct-pager__step" aria-disabled="true">
                    <span>التالي</span>
                    <Forward />
                </span>
            )}
        </nav>
    );
}
