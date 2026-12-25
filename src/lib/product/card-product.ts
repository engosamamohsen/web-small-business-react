// ─── A product as its card needs it (2026-12-25, docs/performance.md) ─────────────────────────────────────────────
//
// The product lists are React islands: what they get is printed in the page a second time, next to the cards. The
// API's product carries everything the product page shows (description, technical details, tags, steps), which was
// half of emandbuild.com's home page. Only fields no card, cart or price button reads are left out; everything else,
// also a field added later, goes through untouched. The product page is not affected.

import type { ProductType } from "@/lib/types";
import { collectProductImages } from "@/components/products/detail-components/gallery-images";

const NOT_ON_A_CARD = ["description", "description_steps", "tags", "technicalInformation", "technical_information", "sub", "sub_category"] as const;

/** The Bistro menu row shows two lines of the description; this is more than fits. */
const MENU_TEXT_MAX = 300;

export interface CardOptions {
    /** "first": the card shows one photo (the themes). "all": it has thumbnails (Classic). */
    photos: "first" | "all";
    /** Keep a short plain description (the Bistro menu row). */
    text?: boolean;
}

/** HTML from the merchant as one line of plain text. */
export function plainText(html?: string | null): string {
    return (html ?? "")
        .replace(/<[^>]*>/g, " ")
        .replace(/\s+/g, " ")
        .trim();
}

function shortText(html?: string | null): string {
    const text = plainText(html);
    if (text.length <= MENU_TEXT_MAX) return text;
    const cut = text.slice(0, MENU_TEXT_MAX);
    return `${cut.slice(0, cut.lastIndexOf(" ") > 0 ? cut.lastIndexOf(" ") : MENU_TEXT_MAX)}…`;
}

export function cardProduct(product: ProductType, { photos, text = false }: CardOptions): ProductType {
    const card: Record<string, unknown> = { ...product };
    for (const field of NOT_ON_A_CARD) delete card[field];
    if (text) card.description = shortText(product.description);
    // The card names the category; its icon and slug are the category row's business
    if (product.category) card.category = { id: product.category.id, name: product.category.name };
    if (photos === "first") {
        // collectProductImages() reads `images` first, then product_image: one address is enough
        const first = collectProductImages(product)[0];
        delete card.gallery_images;
        if (first && first === product.product_image) delete card.images;
        else card.images = first ? [first] : [];
    }
    return card as unknown as ProductType;
}

export function cardProducts(products: ProductType[] | null | undefined, options: CardOptions): ProductType[] {
    return (products ?? []).map((product) => cardProduct(product, options));
}
