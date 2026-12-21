// ─── Product structured data (JSON-LD) for the product page ───────────────────────────────────────
//
// Owner decision 2026-11-28 (emandbuild.com, a catalogue/inquiry store where every product is
// "price on request"): Google's Product rich results need `offers`, `review` or `aggregateRating`.
// We never invent prices, ratings or reviews, so a product without a real price sends NO Product
// object at all (a Product without offers is reported as invalid). The page itself stays indexable:
// title, description, canonical, Open Graph image and links are rendered by the page and are not
// touched here. The store Organization is still sent on every product page.
//
// It is dynamic: the decision comes from the product's current price (schemaOfferPrice), so a
// product that gets a real price later sends a full Product with its Offer on the next render.
// Shipping (S1, shippingDetails) and a product-specific return override are only ever added inside an Offer; they
// never replace a price. The store-wide return policy (S2) lives on the Organization (src/lib/seo.ts).

import { schemaOfferPrice } from "@/lib/price-display";

type PriceFields = { price?: number | string | null; discount?: number | string | null };

export type ProductSchemaInput = {
    product: (PriceFields & { name?: string | null; description?: string | null; in_stock?: boolean | null }) | null | undefined;
    canonicalUrl: string;
    images: string[];
    brandName?: string | null;
    sellerId: string;
    shippingDetails?: Record<string, unknown> | null;
    /**
     * A PRODUCT-SPECIFIC return policy that differs from the store's (none exists yet). The store-wide policy is
     * never passed here: it is the Organization's hasMerchantReturnPolicy (src/lib/seo.ts, Google's guidance).
     */
    returnPolicyOverride?: Record<string, unknown> | null;
    /** Shown ratings of the product (docs/product-reviews.md): average and count. Null or count 0 = none sent. */
    rating?: { average: number; count: number } | null;
    /** The newest shown ratings on the page (at most 5 are sent). */
    reviews?: Array<{ name: string; rating: number; message: string; created_at: string | null }>;
};

/** Ratings as Google reads them; only real, shown ratings and only those the page itself shows. */
function ratingSchema(input: ProductSchemaInput): Record<string, unknown> {
    const count = Math.trunc(Number(input.rating?.count));
    const average = Number(input.rating?.average);
    if (!(count >= 1) || !(average >= 1 && average <= 5)) return {};
    const reviews = (input.reviews ?? [])
        .filter((r) => r && r.name?.trim() && Number.isInteger(r.rating) && r.rating >= 1 && r.rating <= 5)
        .slice(0, 5)
        .map((r) => ({
            "@type": "Review",
            author: { "@type": "Person", name: r.name.trim() },
            reviewRating: { "@type": "Rating", ratingValue: r.rating, bestRating: 5, worstRating: 1 },
            ...(r.message?.trim() ? { reviewBody: r.message.trim() } : {}),
            ...(r.created_at && /^\d{4}-\d{2}-\d{2}/.test(r.created_at) ? { datePublished: r.created_at.slice(0, 10) } : {}),
        }));
    return {
        aggregateRating: {
            "@type": "AggregateRating",
            ratingValue: Math.round(average * 10) / 10,
            reviewCount: count,
            bestRating: 5,
            worstRating: 1,
        },
        ...(reviews.length ? { review: reviews } : {}),
    };
}

/** The Product JSON-LD object, or null when the product has no real price (price on request). */
export function buildProductSchema(input: ProductSchemaInput): Record<string, unknown> | null {
    const { product } = input;
    const offerPrice = schemaOfferPrice(product);
    if (!product || offerPrice === null) return null;

    return {
        "@context": "https://schema.org",
        "@type": "Product",
        name: product.name,
        description: product.description?.replace(/<[^>]*>/g, ""),
        image: input.images.length ? input.images : undefined,
        // Only a real brand (Rich Results Test 2026-12-01: emandbuild.com sent its store name as the brand of a Roca
        // basin). The caller passes the store name only for food stores, whose dishes really are the store's own.
        ...(input.brandName?.trim() ? { brand: { "@type": "Brand", name: input.brandName.trim() } } : {}),
        offers: {
            "@type": "Offer",
            url: input.canonicalUrl,
            priceCurrency: "EGP",
            // What the customer pays for the product itself (its discount applied).
            price: offerPrice,
            // Made from a recipe and an item ran out (API in_stock): tell search engines too.
            availability: product.in_stock === false ? "https://schema.org/OutOfStock" : "https://schema.org/InStock",
            seller: { "@id": input.sellerId },
            ...(input.shippingDetails ? { shippingDetails: input.shippingDetails } : {}),
            ...(input.returnPolicyOverride ? { hasMerchantReturnPolicy: input.returnPolicyOverride } : {}),
        },
        // Ratings (P2): only the store's shown ratings, never invented, never the store reviews (SEO decision 2026-11-26)
        ...ratingSchema(input),
        // No `category`: Google Merchant listings wants a Google product taxonomy value there and flags the
        // store's own category name ("Invalid value in field category", Search Console 2026-11-26).
    };
}

/** Everything the product page sends: the Product (only with a real price) and the store Organization. */
export function productPageJsonLd(input: ProductSchemaInput, storeOrganization: Record<string, unknown>): Array<Record<string, unknown>> {
    const product = buildProductSchema(input);
    return product ? [product, storeOrganization] : [storeOrganization];
}
