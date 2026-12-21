// ─── Words of the product ratings (stars on product cards, section on the product page) ───────────────────
//
// Arabic first, English second; both objects have the same keys (checked by strings.test.ts). The storefront is
// Arabic today; the product page passes "ar".

import type { ReviewsLang } from "@/lib/reviews/strings";

const arCount = (n: number) => (n === 1 ? "تقييم واحد" : n === 2 ? "تقييمين" : n <= 10 ? `${n} تقييمات` : `${n} تقييم`);

const ar = {
    dir: "rtl",
    sectionTitle: "تقييمات المنتج",
    count: arCount,
    starsLabel: (n: number) => `${n} من 5 نجوم`,
    averageLabel: (average: string, n: number) => `التقييم ${average} من 5، ${arCount(n)}`,
    none: "لسه مفيش تقييمات للمنتج ده. كن أول واحد يقيّمه.",
    write: "قيّم المنتج",
    more: "عرض تقييمات أكتر",
    loading: "جاري التحميل…",
    loadFailed: "مقدرناش نحمّل التقييمات. حاول تاني.",
    retry: "حاول تاني",

    formTitle: "اكتب تقييمك",
    formLead: "تقييمك هيظهر بعد ما المتجر يراجعه. رقم موبايلك للمتجر بس، مش هيظهر لحد.",
    ratingLegend: "تقييمك",
    ratingHint: "اضغط على النجوم",
    name: "اسمك",
    namePlaceholder: "مثلاً: محمد أحمد",
    phone: "رقم الموبايل",
    phonePlaceholder: "01xxxxxxxxx",
    phoneHint: "للمتجر بس، مش هيتنشر.",
    message: "تعليقك",
    messagePlaceholder: "إيه رأيك في المنتج؟",
    send: "ابعت التقييم",
    sending: "جاري الإرسال…",
    cancel: "إلغاء",
    sentTitle: "شكرًا لتقييمك!",
    sentBody: "تقييمك وصل للمتجر، وهيظهر هنا بعد ما المتجر يراجعه.",

    errRating: "اختار عدد النجوم من 1 لـ 5.",
    errName: "اكتب اسمك (حرفين على الأقل).",
    errPhone: "اكتب رقم موبايل صحيح (من 8 لـ 15 رقم).",
    errMessage: "اكتب تعليقك (3 حروف على الأقل).",
    errTooMany: "بعت تقييمات كتير النهارده. جرّب تاني بكرة.",
    errNetwork: "مفيش اتصال بالإنترنت. حاول تاني.",
    errUnknown: "حصلت مشكلة. حاول تاني بعد شوية.",
    errClosed: "المنتج ده مش متاح للتقييم دلوقتي.",
};

type Strings = { [K in keyof typeof ar]: (typeof ar)[K] extends (...args: infer A) => string ? (...args: A) => string : string };

const enCount = (n: number) => (n === 1 ? "1 rating" : `${n} ratings`);

const en: Strings = {
    dir: "ltr",
    sectionTitle: "Product ratings",
    count: enCount,
    starsLabel: (n: number) => `${n} out of 5 stars`,
    averageLabel: (average: string, n: number) => `Rated ${average} out of 5, ${enCount(n)}`,
    none: "No ratings for this product yet. Be the first to rate it.",
    write: "Rate this product",
    more: "Show more ratings",
    loading: "Loading…",
    loadFailed: "We couldn't load the ratings. Please try again.",
    retry: "Try again",

    formTitle: "Write your rating",
    formLead: "Your rating appears after the store reviews it. Your mobile number is for the store only and never shown.",
    ratingLegend: "Your rating",
    ratingHint: "Tap the stars",
    name: "Your name",
    namePlaceholder: "e.g. Mohamed Ahmed",
    phone: "Mobile number",
    phonePlaceholder: "01xxxxxxxxx",
    phoneHint: "For the store only, never published.",
    message: "Your comment",
    messagePlaceholder: "What do you think of this product?",
    send: "Send rating",
    sending: "Sending…",
    cancel: "Cancel",
    sentTitle: "Thank you for your rating!",
    sentBody: "The store has your rating. It appears here once the store reviews it.",

    errRating: "Please choose 1 to 5 stars.",
    errName: "Please enter your name (at least 2 letters).",
    errPhone: "Please enter a valid mobile number (8 to 15 digits).",
    errMessage: "Please write your comment (at least 3 letters).",
    errTooMany: "You have sent many ratings today. Please try again tomorrow.",
    errNetwork: "No internet connection. Please try again.",
    errUnknown: "Something went wrong. Please try again shortly.",
    errClosed: "This product can't be rated right now.",
};

export type ProductReviewsStrings = Strings;

export function productReviewsStrings(lang: ReviewsLang): ProductReviewsStrings {
    return lang === "en" ? en : (ar as Strings);
}

export const __STRING_SETS = { ar: ar as Strings, en };
