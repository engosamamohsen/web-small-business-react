// ─── Product ratings and comments (docs/product-reviews.md in the Laravel repo, step P2) ─────────────────────
//
// Laravel routes/tenant-api.php → v1/product-reviews. Anyone may rate a product (name + mobile + 1-5 stars +
// comment); a rating shows only after the store owner shows it. GET lists only shown ratings (never the mobile),
// POST sends one (saved hidden). The product API carries `rating: {average, count}` of shown ratings only.
// Works on the server (pass Astro.locals.apiBase) and in the browser (pass getApiUrl()).

import {
    call,
    cleanPhone,
    parseReviewError,
    parseReviewsPage,
    url,
    validateReview,
    type ReviewInput,
    type ReviewsPage,
} from "@/lib/reviews/api";
import type { ReviewsLang } from "@/lib/reviews/strings";

export type { ReviewsPage as ProductReviewsPage } from "@/lib/reviews/api";
export { ReviewApiError } from "@/lib/reviews/api";

/** Shown ratings of one product; null when it has none (then no stars are drawn anywhere, Classic included). */
export interface ProductRating {
    average: number;
    count: number;
}

/** Ratings on a product page's first load; more come with "Show more". */
export const FIRST_PAGE = 5;
/** The product page waits at most this long for its ratings; slower = the list loads in the browser. */
export const PAGE_TIMEOUT_MS = 3_000;

/** Reads the product API's `rating` field. Anything missing, malformed or with no shown rating gives null. */
export function productRating(value: unknown): ProductRating | null {
    if (!value || typeof value !== "object") return null;
    const v = value as Record<string, unknown>;
    const count = Math.trunc(Number(v.count));
    const average = Number(v.average);
    if (!Number.isFinite(count) || count < 1 || !Number.isFinite(average) || average <= 0) return null;
    return { count, average: Math.min(5, Math.round(average * 10) / 10) };
}

/** "4.5" (one decimal, a whole number stays "4"). Western digits, like the prices. */
export function formatAverage(average: number): string {
    const rounded = Math.round(average * 10) / 10;
    return Number.isInteger(rounded) ? String(rounded) : rounded.toFixed(1);
}

/** How much of the five stars is filled, 0-100 (for the star bar's width). */
export function starsPercent(average: number): number {
    return Math.min(100, Math.max(0, Math.round((average / 5) * 1000) / 10));
}

/** The product's shown ratings, newest first; `limit` 1-20. Throws on any answer but 200 (the caller keeps going without). */
export async function getProductReviews(base: string, productId: number, page = 1, limit = FIRST_PAGE, timeoutMs?: number): Promise<ReviewsPage> {
    const params = {
        product_id: String(Math.trunc(productId)),
        page: String(Math.max(1, Math.trunc(page))),
        limit: String(Math.min(20, Math.max(1, Math.trunc(limit)))),
    };
    const { status, body } = await call(url(base, "v1/product-reviews", params), { method: "GET" }, timeoutMs);
    if (status !== 200) throw new Error(`product reviews ${status}`);
    return parseReviewsPage(body);
}

export type ProductReviewInput = Omit<ReviewInput, "branch_id">;

/** The same rules as the server (shared with the store reviews form). */
export function validateProductReview(input: ProductReviewInput) {
    return validateReview(input, false);
}

/** Sends one rating; resolves with the server's thank-you, or throws a ReviewApiError. */
export async function sendProductReview(
    base: string,
    productId: number,
    input: ProductReviewInput,
    lang: ReviewsLang,
    fallback: { network: string; unknown: string; tooMany: string; closed: string },
): Promise<string> {
    const payload = {
        product_id: Math.trunc(productId),
        name: input.name.trim(),
        phone: cleanPhone(input.phone),
        rating: input.rating,
        message: input.message.trim(),
        website: input.website ?? "",
        lang,
    };
    const { status, body } = await call(url(base, "v1/product-reviews", { lang }), {
        method: "POST",
        body: JSON.stringify(payload),
        headers: { "Accept-Language": lang },
    });
    if (status === 201) {
        const message = (body as { message?: unknown } | null)?.message;
        return typeof message === "string" ? message : "";
    }
    throw parseReviewError(status, body, fallback);
}

const AR_MONTHS = ["يناير", "فبراير", "مارس", "أبريل", "مايو", "يونيو", "يوليو", "أغسطس", "سبتمبر", "أكتوبر", "نوفمبر", "ديسمبر"];
const EN_MONTHS = ["January", "February", "March", "April", "May", "June", "July", "August", "September", "October", "November", "December"];

/**
 * "14 ديسمبر 2026" from the API's date. Built by hand, not with toLocaleDateString, so the server and the browser
 * render the same text (no hydration mismatch). Empty for a missing or odd date.
 */
export function reviewDate(value: string | null | undefined, lang: ReviewsLang): string {
    const m = typeof value === "string" ? /^(\d{4})-(\d{2})-(\d{2})/.exec(value) : null;
    if (!m) return "";
    const month = Number(m[2]);
    if (month < 1 || month > 12) return "";
    const day = Number(m[3]);
    return lang === "en" ? `${day} ${EN_MONTHS[month - 1]} ${m[1]}` : `${day} ${AR_MONTHS[month - 1]} ${m[1]}`;
}
