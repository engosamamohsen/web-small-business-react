import { describe, expect, it } from "vitest";
import { isPlaceholderImage } from "./placeholder-image";

describe("isPlaceholderImage", () => {
    it("knows the platform's own stand-ins and missing values", () => {
        for (const url of [
            null, undefined, "", "  ",
            "http://admin-a.localhost/image/no_image.png",
            "http://admin-a.localhost/image/categories/no_image.jpg",
            "http://admin-a.localhost/image/setting/product_image.svg?v=2",
        ]) expect(isPlaceholderImage(url), String(url)).toBe(true);
    });

    it("keeps every picture the store uploaded", () => {
        for (const url of [
            "http://admin-a.localhost/uploads/products/1.jpg",
            "http://admin-a.localhost/uploads/settings/product_image.jpg",
            "http://admin-a.localhost/uploads/products/my_no_image.jpg",
        ]) expect(isPlaceholderImage(url), url).toBe(false);
    });
});
