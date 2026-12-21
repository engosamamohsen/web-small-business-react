// Stars of a product's shown ratings (docs/product-reviews.md, P2): on product cards in every theme, Classic
// included, and at the top of the product page's ratings section. Draws nothing when the product has no shown
// rating, so a store without ratings looks exactly as before. Styles: src/styles/product-rating.css (loaded by
// Layout.astro on every page, so the cards stay free of CSS imports and testable under vitest).
import { formatAverage, starsPercent, type ProductRating } from "@/lib/product-reviews/api";
import { productReviewsStrings } from "@/lib/product-reviews/strings";
import type { ReviewsLang } from "@/lib/reviews/strings";

interface Props {
    rating: ProductRating | null | undefined;
    /** "sm" on cards, "lg" in the product page summary. */
    size?: "sm" | "lg";
    /** Show "(12)" after the number. */
    showCount?: boolean;
    lang?: ReviewsLang;
    className?: string;
}

export default function RatingStars({ rating, size = "sm", showCount = true, lang = "ar", className = "" }: Props) {
    if (!rating || rating.count < 1) return null;
    const t = productReviewsStrings(lang);
    const average = formatAverage(rating.average);
    return (
        <span className={`ct-stars ct-stars--${size} ${className}`.trim()} role="img" aria-label={t.averageLabel(average, rating.count)}>
            <span className="ct-stars__bar" aria-hidden="true">
                <span className="ct-stars__off">★★★★★</span>
                <span className="ct-stars__on" style={{ width: `${starsPercent(rating.average)}%` }}>★★★★★</span>
            </span>
            <span className="ct-stars__num" aria-hidden="true">{average}</span>
            {showCount && <span className="ct-stars__count" aria-hidden="true">({rating.count})</span>}
        </span>
    );
}
