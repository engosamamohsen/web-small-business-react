import { afterEach, describe, expect, it, vi } from "vitest";
import { renderToStaticMarkup } from "react-dom/server";
import { createElement } from "react";
import {
    formatAverage,
    getProductReviews,
    productRating,
    reviewDate,
    ReviewApiError,
    sendProductReview,
    starsPercent,
    validateProductReview,
} from "./api";
import { __STRING_SETS, productReviewsStrings } from "./strings";
import { buildProductSchema } from "@/lib/product-schema";
import RatingStars from "@/components/Reviews/RatingStars";
import ProductReviews from "@/components/products/ProductReviews";

// Product ratings and comments, storefront step P2 (docs/product-reviews.md in the Laravel repo).

const API = "https://admin-shop.cashierthru.com/api/";
const FALLBACK = { network: "net", unknown: "unknown", tooMany: "many", closed: "closed" };

afterEach(() => vi.unstubAllGlobals());

function answer(status: number, body: unknown) {
    const fetchMock = vi.fn(async () => new Response(JSON.stringify(body), { status, headers: { "Content-Type": "application/json" } }));
    vi.stubGlobal("fetch", fetchMock);
    return fetchMock;
}

describe("the product API's rating field", () => {
    it("is null without a shown rating, so no stars are drawn (Classic stays as it was)", () => {
        for (const value of [undefined, null, {}, { average: 0, count: 0 }, { average: 4, count: 0 }, { average: "x", count: 3 }, "4.5"]) {
            expect(productRating(value)).toBeNull();
        }
    });

    it("reads average and count, rounded to one decimal and at most 5", () => {
        expect(productRating({ average: 4.46, count: 12 })).toEqual({ average: 4.5, count: 12 });
        expect(productRating({ average: "3", count: "2" })).toEqual({ average: 3, count: 2 });
        expect(productRating({ average: 7, count: 1 })).toEqual({ average: 5, count: 1 });
        expect(formatAverage(4)).toBe("4");
        expect(formatAverage(4.46)).toBe("4.5");
        expect(starsPercent(4.5)).toBe(90);
        expect(starsPercent(9)).toBe(100);
    });
});

describe("the ratings API client", () => {
    it("asks for one product's shown ratings and never keeps a phone", async () => {
        const fetchMock = answer(200, {
            status: true,
            data: [{ id: 7, product_id: 13, name: "محمد", rating: 5, message: "ممتاز", created_at: "2026-12-14T10:00:00Z", phone: "01000000000" }],
            summary: { count: 1, average: 5 },
            pagination: { current_page: 1, last_page: 1 },
        });
        const page = await getProductReviews(API, 13, 1, 5);
        const calledUrl = new URL(String((fetchMock.mock.calls[0] as unknown[])[0]));
        expect(calledUrl.pathname).toBe("/api/v1/product-reviews");
        expect(Object.fromEntries(calledUrl.searchParams)).toEqual({ product_id: "13", page: "1", limit: "5" });
        expect(page.count).toBe(1);
        expect(page.reviews).toHaveLength(1);
        expect(JSON.stringify(page)).not.toContain("01000000000");
    });

    it("throws on a hidden product (404) so the page simply shows no list", async () => {
        answer(404, { status: false });
        await expect(getProductReviews(API, 13)).rejects.toThrow();
    });

    it("sends the product id, digits-only mobile, the honeypot and the language", async () => {
        const fetchMock = answer(201, { status: true, message: "شكرًا" });
        const result = await sendProductReview(API, 13, { name: " محمد ", phone: "٠١٠ 1234-5678", rating: 4, message: " حلو ", website: "" }, "ar", FALLBACK);
        expect(result).toBe("شكرًا");
        const [target, init] = fetchMock.mock.calls[0] as unknown as [string, RequestInit];
        expect(target).toBe(`${API}v1/product-reviews?lang=ar`);
        expect(init.method).toBe("POST");
        expect(JSON.parse(String(init.body))).toEqual({ product_id: 13, name: "محمد", phone: "01012345678", rating: 4, message: "حلو", website: "", lang: "ar" });
    });

    it("turns server errors into messages: fields, too many, hidden product", async () => {
        answer(422, { status: false, message: "check", errors: { phone: ["رقم غلط"] } });
        const invalid = await sendProductReview(API, 13, { name: "محمد", phone: "0100", rating: 4, message: "حلو" }, "ar", FALLBACK).catch((e) => e);
        expect(invalid).toBeInstanceOf(ReviewApiError);
        expect(invalid.kind).toBe("invalid");
        expect(invalid.fields.phone).toBe("رقم غلط");
        answer(429, { status: false, error_code: "too_many" });
        expect((await sendProductReview(API, 13, { name: "محمد", phone: "01012345678", rating: 4, message: "حلو" }, "ar", FALLBACK).catch((e) => e)).kind).toBe("too_many");
        answer(429, { message: "Too Many Attempts." }); // Laravel's per-minute throttle: never show its English text
        expect((await sendProductReview(API, 13, { name: "محمد", phone: "01012345678", rating: 4, message: "حلو" }, "ar", FALLBACK).catch((e) => e)).message).toBe("many");
        answer(404, { status: false });
        const closed = await sendProductReview(API, 13, { name: "محمد", phone: "01012345678", rating: 4, message: "حلو" }, "ar", FALLBACK).catch((e) => e);
        expect(closed.kind).toBe("closed");
        expect(closed.message).toBe("closed");
    });

    it("checks the form like the server before sending", () => {
        expect(validateProductReview({ name: "م", phone: "123", rating: 0, message: "a" })).toEqual({ name: true, phone: true, rating: true, message: true });
        expect(validateProductReview({ name: "محمد", phone: "01012345678", rating: 5, message: "حلو" })).toEqual({});
    });

    it("writes the date the same way on the server and in the browser", () => {
        expect(reviewDate("2026-12-14T10:00:00Z", "ar")).toBe("14 ديسمبر 2026");
        expect(reviewDate("2026-01-05", "en")).toBe("5 January 2026");
        expect(reviewDate(null, "ar")).toBe("");
        expect(reviewDate("yesterday", "ar")).toBe("");
    });
});

describe("words", () => {
    it("Arabic and English have the same keys", () => {
        expect(Object.keys(__STRING_SETS.en).sort()).toEqual(Object.keys(__STRING_SETS.ar).sort());
        expect(productReviewsStrings("ar").count(1)).toBe("تقييم واحد");
        expect(productReviewsStrings("ar").count(2)).toBe("تقييمين");
        expect(productReviewsStrings("ar").count(5)).toBe("5 تقييمات");
        expect(productReviewsStrings("ar").count(25)).toBe("25 تقييم");
    });
});

describe("stars on product cards", () => {
    it("draw nothing for a product without a shown rating", () => {
        expect(renderToStaticMarkup(createElement(RatingStars, { rating: null }))).toBe("");
        expect(renderToStaticMarkup(createElement(RatingStars, { rating: { average: 0, count: 0 } }))).toBe("");
    });

    it("show the average, the count and a spoken label", () => {
        const html = renderToStaticMarkup(createElement(RatingStars, { rating: { average: 4.5, count: 12 } }));
        expect(html).toContain('aria-label="التقييم 4.5 من 5، 12 تقييم"');
        expect(html).toContain("width:90%");
        expect(html).toContain(">4.5<");
        expect(html).toContain(">(12)<");
    });
});

describe("the product page section", () => {
    const page = { reviews: [{ id: 1, name: "أحمد علي", rating: 4, message: "جودة كويسة", created_at: "2026-12-10T08:00:00Z" }], count: 3, average: 4.3, page: 1, lastPage: 2 };

    it("shows the summary, the shown ratings and 'show more', never a phone", () => {
        const html = renderToStaticMarkup(createElement(ProductReviews, { productId: 13, initial: page, rating: { average: 4.3, count: 3 } }));
        const t = productReviewsStrings("ar");
        expect(html).toContain(t.sectionTitle);
        expect(html).toContain("أحمد علي");
        expect(html).toContain("جودة كويسة");
        expect(html).toContain("10 ديسمبر 2026");
        expect(html).toContain(t.more);
        expect(html).toContain(t.write);
        expect(html).not.toContain("<form"); // the form opens on "Rate this product"
    });

    it("invites the first rating when there is none", () => {
        const html = renderToStaticMarkup(createElement(ProductReviews, { productId: 13, initial: { reviews: [], count: 0, average: 0, page: 1, lastPage: 1 }, rating: null }));
        expect(html).toContain(productReviewsStrings("ar").none);
        expect(html).not.toContain("ct-stars");
    });
});

describe("Product structured data with ratings", () => {
    const base = { canonicalUrl: "https://shop.example/product/13/x", images: [], sellerId: "https://shop.example/#org" };

    it("adds aggregateRating and the shown reviews only with a real rating and a price", () => {
        const schema = buildProductSchema({
            ...base,
            product: { name: "Tiles", price: 50 },
            rating: { average: 4.33, count: 3 },
            reviews: [{ name: "أحمد", rating: 4, message: "حلو", created_at: "2026-12-10T08:00:00Z" }],
        })!;
        expect(schema.aggregateRating).toEqual({ "@type": "AggregateRating", ratingValue: 4.3, reviewCount: 3, bestRating: 5, worstRating: 1 });
        expect(schema.review).toEqual([
            {
                "@type": "Review",
                author: { "@type": "Person", name: "أحمد" },
                reviewRating: { "@type": "Rating", ratingValue: 4, bestRating: 5, worstRating: 1 },
                reviewBody: "حلو",
                datePublished: "2026-12-10",
            },
        ]);
    });

    it("sends no rating without shown ratings, and no Product at all for price on request", () => {
        const none = buildProductSchema({ ...base, product: { name: "Tiles", price: 50 }, rating: { average: 0, count: 0 } })!;
        expect(none).not.toHaveProperty("aggregateRating");
        expect(none).not.toHaveProperty("review");
        expect(buildProductSchema({ ...base, product: { name: "Tiles", price: 0 }, rating: { average: 5, count: 9 } })).toBeNull();
    });
});
