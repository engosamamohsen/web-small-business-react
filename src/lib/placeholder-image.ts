// The platform's own "no image" pictures, sent when a store or product has none. They are not photos: the themes draw
// their own stand-in instead (the store's or product's first letter).
const PLACEHOLDER = /(^|\/)(no_image\.\w+|setting\/product_image\.svg)(\?.*)?$/i;

export function isPlaceholderImage(url?: string | null): boolean {
    return !url?.trim() || PLACEHOLDER.test(url.trim());
}
