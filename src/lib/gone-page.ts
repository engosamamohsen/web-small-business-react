// SG1 / review F9: the 410 page (src/pages/gone.astro) in Arabic and English. The storefront has no language switch
// on product pages (Astro.rewrite("/gone") also drops ?lang=), so both languages are shown together: Arabic first,
// English below it, each marked with its own lang/dir for screen readers.

export type GoneLang = "ar" | "en";

export interface GoneText {
    lang: GoneLang;
    dir: "rtl" | "ltr";
    heading: string;
    home: string;
}

export const GONE_TEXT: Record<GoneLang, GoneText> = {
    ar: { lang: "ar", dir: "rtl", heading: "هذا المنتج لم يعد متاحًا في المتجر", home: "العودة للرئيسية" },
    en: { lang: "en", dir: "ltr", heading: "This product is no longer available in the store", home: "Back to the home page" },
};

/** Page <title>: both languages, Arabic first. */
export const GONE_TITLE = "410 - المنتج لم يعد متاحًا · This product is no longer available";

/** Meta description (noindex page; kept short and in both languages). */
export const GONE_DESCRIPTION =
    "المنتج ده اتشال من المتجر. ارجع للصفحة الرئيسية وشوف المنتجات المتاحة. This product was removed from the store.";
