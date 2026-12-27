// ─── Store policy pages: Return Policy, Terms & Conditions, Privacy Policy (phase 5 + 5b) ──────────────────
//
// Laravel: App\Support\Storefront\StoreLegalPages + GET v1/store-pages/{page} (talent-dashboard repo,
// docs/seo-r3-and-return-policy-plan.md). Every store has the three pages, never empty. Arabic first, English
// second (?lang=en, like /reviews); both objects have the same keys (strings.test.ts).

export type PolicyLang = "ar" | "en";
export type PolicyPageKey = "return_policy" | "terms" | "privacy";

/** The three pages, in footer order, with their fixed addresses (the same paths Laravel's StoreLegalPages::PAGES uses). */
export const POLICY_PAGES: ReadonlyArray<{ key: PolicyPageKey; path: string }> = [
    { key: "return_policy", path: "/return-policy" },
    { key: "terms", path: "/terms" },
    { key: "privacy", path: "/privacy" },
];

export function policyPath(key: PolicyPageKey): string {
    return POLICY_PAGES.find((p) => p.key === key)!.path;
}

/** Arabic unless the address asks for English. */
export function pickPolicyLang(value: string | null | undefined): PolicyLang {
    return value === "en" ? "en" : "ar";
}

/** The page's address in a language (Arabic has no parameter). */
export function policyHref(key: PolicyPageKey, lang: PolicyLang): string {
    return lang === "en" ? `${policyPath(key)}?lang=en` : policyPath(key);
}

const ar = {
    dir: "rtl",
    footerNav: "سياسات المتجر",
    names: {
        return_policy: "سياسة الاسترجاع",
        terms: "الشروط والأحكام",
        privacy: "سياسة الخصوصية",
    },
    /** The order line (owner T3): "By placing your order, you agree to our Terms & Conditions and Privacy Policy." */
    notice: {
        before: "بإتمام طلبك، فإنك توافق على ",
        and: " و",
        after: " الخاصة بنا.",
    },
    /** The booking confirm line (owner 2026-12-13): "By confirming your booking, you agree to our Terms & Conditions and Privacy Policy." */
    bookingNotice: {
        before: "بتأكيد حجزك، فإنك توافق على ",
        and: " و",
        after: " الخاصة بنا.",
    },
    opensNewTab: "(يفتح في صفحة جديدة)",
    updated: "آخر تحديث:",
    backToStore: "ارجع للمتجر",
    /** The product page's policy panels link to the full pages (owner 2026-12-13). */
    fullLink: {
        return_policy: "اقرأ سياسة الاسترجاع كاملة",
        terms: "اقرأ الشروط والأحكام كاملة",
        privacy: "اقرأ سياسة الخصوصية كاملة",
    },
    /** API down or slow: the page still says something true and shows how to reach the store. */
    fallbackNote: "مش قادرين نعرض نص السياسة كامل دلوقتي. حاول تاني بعد شوية، أو تواصل مع المتجر لأي سؤال.",
    fallbackLines: {
        return_policy: [
            "لو عندك مشكلة في طلبك أو عايز تسترجع أو تلغي طلب، تواصل مع المتجر وهيوضح لك الخطوات والمدة المسموحة.",
        ],
        terms: [
            "بطلبك من الموقع ده، أنت بتطلب من المتجر مباشرة، والمتجر مسؤول عن تجهيز الطلب وتوصيله.",
            "الأسعار والمنتجات المعروضة ممكن تتغير، والسعر اللي بيتأكد هو اللي بيظهر وقت تأكيد الطلب.",
        ],
        privacy: [
            "المتجر بيستخدم البيانات اللي بتكتبها في الطلب (زي الاسم ورقم الهاتف والعنوان) عشان يجهز طلبك ويتواصل معاك بخصوصه.",
        ],
    },
    /** The visitor's own switch for the visit numbers (src/components/Policies/VisitCounting.astro) */
    counting: {
        title: "احتساب زياراتك",
        on: "زياراتك محسوبة ضمن إحصائيات هذا الموقع.",
        off: "تم الإيقاف. لا نحسب زياراتك لهذا الموقع من هذا المتصفح، وحذفنا الأرقام المحفوظة عليه.",
        browser: "متصفحك يطلب عدم التتبع، لذلك لا نحسب زياراتك.",
        stop: "أوقف احتساب زياراتي",
        start: "اسمح باحتساب زياراتي",
    },
    contactTitle: "التواصل مع المتجر",
    contact: {
        name: "المتجر:",
        address: "العنوان:",
        phone: "الهاتف:",
        whatsapp: "واتساب:",
        email: "البريد الإلكتروني:",
    },
    description: {
        return_policy: (store: string) => `سياسة الاسترجاع والإلغاء في ${store || "المتجر"}: المدة والشروط وطريقة التواصل.`,
        terms: (store: string) => `الشروط والأحكام للطلب والشراء من ${store || "المتجر"}.`,
        privacy: (store: string) => `سياسة الخصوصية في ${store || "المتجر"}: البيانات اللي الموقع بيجمعها وبيستخدمها إزاي.`,
    },
};

type Strings = typeof ar;

const en: Strings = {
    dir: "ltr",
    footerNav: "Store policies",
    names: {
        return_policy: "Return Policy",
        terms: "Terms & Conditions",
        privacy: "Privacy Policy",
    },
    notice: {
        before: "By placing your order, you agree to our ",
        and: " and ",
        after: ".",
    },
    bookingNotice: {
        before: "By confirming your booking, you agree to our ",
        and: " and ",
        after: ".",
    },
    opensNewTab: "(opens in a new tab)",
    updated: "Last updated:",
    backToStore: "Back to the store",
    fullLink: {
        return_policy: "Read the full Return Policy",
        terms: "Read the full Terms & Conditions",
        privacy: "Read the full Privacy Policy",
    },
    fallbackNote: "We can't show the full policy right now. Please try again shortly, or contact the store with any question.",
    fallbackLines: {
        return_policy: [
            "If there is a problem with your order, or you want to return or cancel one, contact the store and it will explain the steps and the time allowed.",
        ],
        terms: [
            "When you order on this website, you order directly from the store, which is responsible for preparing and delivering your order.",
            "Prices and products shown may change; the price that counts is the one shown when you confirm your order.",
        ],
        privacy: [
            "The store uses the details you enter with your order (such as your name, phone number and address) to prepare your order and contact you about it.",
        ],
    },
    counting: {
        title: "Counting your visits",
        on: "Your visits are counted in this website's numbers.",
        off: "Switched off. Your visits to this website from this browser are not counted, and the numbers saved on it were deleted.",
        browser: "Your browser asks not to be tracked, so your visits are not counted.",
        stop: "Stop counting my visits",
        start: "Allow counting my visits",
    },
    contactTitle: "Contact the store",
    contact: {
        name: "Store:",
        address: "Address:",
        phone: "Phone:",
        whatsapp: "WhatsApp:",
        email: "Email:",
    },
    description: {
        return_policy: (store: string) => `Return and cancellation policy of ${store || "the store"}: the time allowed, the conditions and how to reach the store.`,
        terms: (store: string) => `Terms & Conditions for ordering and buying from ${store || "the store"}.`,
        privacy: (store: string) => `Privacy Policy of ${store || "the store"}: the data this website collects and how it is used.`,
    },
};

export function policyStrings(lang: PolicyLang): Strings {
    return lang === "en" ? en : ar;
}

export const __stringsForTest = { ar, en };
