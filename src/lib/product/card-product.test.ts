import { describe, expect, it } from "vitest";
import { cardProduct, cardProducts, plainText } from "./card-product";
import { collectProductImages } from "@/components/products/detail-components/gallery-images";
import { buildProductPath } from "@/lib/product-url";

const IMG = "https://admin-x.cashierthru.com/image/products/1.jpg";
const product = {
    id: 7,
    name: "خلاط حوض",
    slug: "khalat",
    price: 100,
    discount: 10,
    price_after: 90,
    in_stock: true,
    rating: { average: 4.5, count: 2 },
    description: "<p>وصف   <b>طويل</b></p>",
    description_steps: ["a"],
    tags: [{ id: 1 }],
    technicalInformation: [{ id: 1, key: "k", value: "v" }],
    category: { id: 3, name: "خلاطات", slug: "mixers", icon: IMG },
    sub_category: { id: 4, name: "حوض" },
    product_image: IMG,
    images: [IMG, `${IMG}?2`],
    gallery_images: [`${IMG}?2`],
    variations: [{ id: 1, name: "لون", is_required: 1, choices: [{ id: 5, name: "أحمر", price: 5 }] }],
    max_per_order: 3, // a field this code doesn't know
} as any;

describe("a product as its card needs it", () => {
    const card = cardProduct(product, { photos: "first" }) as any;

    it("leaves out the product page's texts", () => {
        for (const key of ["description", "description_steps", "tags", "technicalInformation", "sub_category"]) {
            expect(card).not.toHaveProperty(key);
        }
        expect(card.category).toEqual({ id: 3, name: "خلاطات" });
    });

    it("keeps everything the card, the price and the cart read, and unknown fields", () => {
        for (const key of ["id", "name", "slug", "price", "discount", "price_after", "in_stock", "rating", "variations", "product_image", "max_per_order"]) {
            expect(card[key]).toEqual(product[key]);
        }
        expect(buildProductPath(card)).toBe(buildProductPath(product));
    });

    it("shows the same photos as before", () => {
        expect(collectProductImages(card)).toEqual([IMG]);
        expect(collectProductImages(cardProduct(product, { photos: "all" }))).toEqual(collectProductImages(product));
        const other = { ...product, product_image: "https://x/no_image.jpg", images: [`${IMG}?2`] };
        expect(collectProductImages(cardProduct(other, { photos: "first" }))).toEqual([`${IMG}?2`]);
        const none = { ...product, product_image: "https://x/no_image.jpg", images: [], gallery_images: [] };
        expect(collectProductImages(cardProduct(none, { photos: "first" }))).toEqual([]);
    });

    it("keeps a short plain description for the menu row", () => {
        expect(cardProduct(product, { photos: "first", text: true }).description).toBe("وصف طويل");
        const long = cardProduct({ ...product, description: "كلمة ".repeat(200) }, { photos: "first", text: true }).description;
        expect(long.length).toBeLessThanOrEqual(301);
        expect(long.endsWith("كلمة…")).toBe(true);
    });

    it("does not change the product it was given, and takes an empty list", () => {
        expect(product.description).toContain("<p>");
        expect(product.category.icon).toBe(IMG);
        expect(cardProducts(null, { photos: "all" })).toEqual([]);
        expect(plainText(null)).toBe("");
    });
});
