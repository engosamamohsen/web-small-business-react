// ─── Store policies from the store API (S1, docs/seo-merchant-data-plan.md, 2026-11-26) ───────────────────
//
// The backend (App\Support\Storefront\StorePolicies) builds the shipping policy ONCE: the texts the product page
// shows under «سياسة الشحن» and the Product JSON-LD `offers.shippingDetails`. The storefront only checks the shape
// and renders it, so the page and Google can never disagree. Older store APIs send no `shipping`: the page keeps its
// previous text and no shippingDetails is added (nothing is invented here).

export interface ShippingTexts {
    coverage: string;
    prep: string;
    transit: string;
    fees: string;
    /**
     * The store's extra shipping terms (2026-11-29), shown after «رسوم الشحن» and before «التواصل معنا».
     * Older APIs send none: the page keeps its previous sections 5–7. Read it with `shippingTerms()`.
     */
    terms?: { sections: PolicyTextSection[] };
}

export interface ShippingPolicy {
    kind?: "food" | "online";
    coverage?: "areas" | "egypt";
    google: Record<string, unknown> | null;
    google_reason?: string | null;
    texts?: { ar?: ShippingTexts; en?: ShippingTexts };
}

const TEXT_KEYS: Array<keyof ShippingTexts> = ["coverage", "prep", "transit", "fees"];

/** The shipping policy from the setting-profile response, or null when absent or malformed. */
export function shippingPolicyFrom(raw: unknown): ShippingPolicy | null {
    if (!raw || typeof raw !== "object") return null;
    const r = raw as Record<string, unknown>;
    const google = r.google && typeof r.google === "object" ? (r.google as Record<string, unknown>) : null;
    const texts = r.texts && typeof r.texts === "object" ? (r.texts as ShippingPolicy["texts"]) : undefined;
    return {
        kind: r.kind === "food" || r.kind === "online" ? r.kind : undefined,
        coverage: r.coverage === "egypt" ? "egypt" : r.coverage === "areas" ? "areas" : undefined,
        google,
        google_reason: typeof r.google_reason === "string" ? r.google_reason : null,
        texts,
    };
}

/**
 * The extra shipping terms in this language (Arabic when English has none), or null to keep the old sections 5–7.
 * Default: three titled sections; custom: one `title: null` section with one item per line the owner wrote.
 */
export function shippingTerms(policy: ShippingPolicy | null | undefined, lang: "ar" | "en" = "ar"): PolicyTextSection[] | null {
    const terms = (set: ShippingTexts | undefined) => (set && set.terms && typeof set.terms === "object" ? validSections(set.terms.sections) : null);
    return terms(policy?.texts?.[lang]) ?? terms(policy?.texts?.ar);
}

/** The four policy lines in this language (Arabic when English is missing), or null to keep the old text. */
export function shippingTexts(policy: ShippingPolicy | null | undefined, lang: "ar" | "en" = "ar"): ShippingTexts | null {
    const set = policy?.texts?.[lang] ?? policy?.texts?.ar;
    if (!set) return null;
    return TEXT_KEYS.every((k) => typeof set[k] === "string" && set[k].trim() !== "") ? set : null;
}

const isWholeNonNegative = (v: unknown) => typeof v === "number" && Number.isInteger(v) && v >= 0;

function validTime(t: unknown): boolean {
    if (!t || typeof t !== "object") return false;
    const q = t as Record<string, unknown>;
    return isWholeNonNegative(q.minValue) && isWholeNonNegative(q.maxValue) && (q.minValue as number) <= (q.maxValue as number) && q.unitCode === "DAY";
}

/**
 * Google's OfferShippingDetails exactly as the backend built it, but only when every required part is there and
 * valid (Google: shippingRate with value XOR maxValue + currency, shippingDestination.addressCountry, deliveryTime
 * with handling/transit in whole days). Anything else → undefined, so nothing incomplete reaches Google.
 */
export function productShippingDetails(policy: ShippingPolicy | null | undefined): Record<string, unknown> | undefined {
    const g = policy?.google;
    if (!g || g["@type"] !== "OfferShippingDetails") return undefined;

    const rate = g.shippingRate as Record<string, unknown> | undefined;
    const hasValue = typeof rate?.value === "number" && (rate.value as number) >= 0;
    const hasMax = typeof rate?.maxValue === "number" && (rate.maxValue as number) >= 0;
    if (!rate || hasValue === hasMax || rate.currency !== "EGP") return undefined;

    const dest = g.shippingDestination as Record<string, unknown> | undefined;
    if (!dest || dest.addressCountry !== "EG" || "addressRegion" in dest || "postalCode" in dest) return undefined;

    const time = g.deliveryTime as Record<string, unknown> | undefined;
    if (!time || !validTime(time.handlingTime) || !validTime(time.transitTime)) return undefined;

    return g;
}

// ─── Return policy (S2, 2026-11-28) ─────────────────────────────────────────────────────────────────────────
//
// The backend (StorePolicies::returns) builds the product page's «سياسة العائدات» AND the Product JSON-LD
// `offers.hasMerchantReturnPolicy`. Older store APIs send no `returns`: the page keeps its previous text and no
// return policy is added to the JSON-LD. The owner's note is website-only and never part of `google`.

/** One titled (or untitled: `title: null`) block of policy lines, shared by returns, COD and shipping terms. */
export interface PolicyTextSection {
    title: string | null;
    items: string[];
}

/** A policy's sections plus the owner's optional free-text note. */
export interface PolicyTexts {
    sections: PolicyTextSection[];
    note: string | null;
}

export type ReturnSection = PolicyTextSection;
export type ReturnTexts = PolicyTexts;

export interface ReturnsPolicy {
    kind?: "food" | "online";
    effective?: "window" | "none";
    days?: number | null;
    google: Record<string, unknown> | null;
    texts?: { ar?: ReturnTexts; en?: ReturnTexts };
}

/** The return policy from the setting-profile response, or null when absent or malformed. */
export function returnsPolicyFrom(raw: unknown): ReturnsPolicy | null {
    if (!raw || typeof raw !== "object") return null;
    const r = raw as Record<string, unknown>;
    return {
        kind: r.kind === "food" || r.kind === "online" ? r.kind : undefined,
        effective: r.effective === "window" || r.effective === "none" ? r.effective : undefined,
        days: typeof r.days === "number" ? r.days : null,
        google: r.google && typeof r.google === "object" ? (r.google as Record<string, unknown>) : null,
        texts: r.texts && typeof r.texts === "object" ? (r.texts as ReturnsPolicy["texts"]) : undefined,
    };
}

const isText = (v: unknown): v is string => typeof v === "string" && v.trim() !== "";

/**
 * A non-empty list of sections, each with a title (non-blank text or null) and at least one non-blank item;
 * null otherwise, so the page never shows an empty or broken policy.
 */
function validSections(raw: unknown): PolicyTextSection[] | null {
    if (!Array.isArray(raw) || raw.length === 0) return null;
    const ok = raw.every(
        (s) => s && typeof s === "object" && (s.title === null || isText(s.title)) && Array.isArray(s.items) && s.items.length > 0 && s.items.every(isText),
    );
    return ok ? (raw as PolicyTextSection[]) : null;
}

/** Sections + note of one language set (Arabic when the asked language is missing), or null. */
function policyTexts(texts: { ar?: PolicyTexts; en?: PolicyTexts } | undefined, lang: "ar" | "en"): PolicyTexts | null {
    const set = texts?.[lang] ?? texts?.ar;
    if (!set || typeof set !== "object") return null;
    const sections = validSections(set.sections);
    if (!sections) return null;
    return { sections, note: isText(set.note) ? set.note : null };
}

/** The policy sections + note in this language (Arabic when English is missing), or null to keep the old text. */
export function returnTexts(policy: ReturnsPolicy | null | undefined, lang: "ar" | "en" = "ar"): ReturnTexts | null {
    return policyTexts(policy?.texts, lang);
}

const RETURN_WINDOW = "https://schema.org/MerchantReturnFiniteReturnWindow";
const RETURN_NOT_PERMITTED = "https://schema.org/MerchantReturnNotPermitted";

/**
 * Google's MerchantReturnPolicy for the store, only when it meets Google's requirements:
 * applicableCountry EG + returnPolicyCategory; a finite window also needs whole merchantReturnDays ≥ 1.
 * It is rebuilt from those fields only: no returnMethod, returnFees, refund type or note ever passes, because the
 * merchant chooses none of them (owner review 2026-11-28). Used on the Organization (src/lib/seo.ts).
 */
export function productReturnPolicy(policy: ReturnsPolicy | null | undefined): Record<string, unknown> | undefined {
    const g = policy?.google;
    if (!g || g["@type"] !== "MerchantReturnPolicy" || g.applicableCountry !== "EG") return undefined;
    if (g.returnPolicyCategory === RETURN_NOT_PERMITTED) {
        return { "@type": "MerchantReturnPolicy", applicableCountry: "EG", returnPolicyCategory: RETURN_NOT_PERMITTED };
    }
    if (g.returnPolicyCategory !== RETURN_WINDOW) return undefined;
    const days = g.merchantReturnDays;
    if (typeof days !== "number" || !Number.isInteger(days) || days < 1) return undefined;
    return {
        "@type": "MerchantReturnPolicy",
        applicableCountry: "EG",
        returnPolicyCategory: RETURN_WINDOW,
        merchantReturnDays: days,
    };
}

// ─── Cash on delivery policy (2026-11-29) ───────────────────────────────────────────────────────────────────
//
// The backend sends `cod` beside `shipping` and `returns`: the product page's «سياسة الدفع عند التسليم».
// Default = the five titled sections the page used to hard-code; custom = one `title: null` section with one item
// per line the owner wrote. Older APIs send no `cod`: the page keeps its previous text. Website only, no JSON-LD.

export interface CodPolicy {
    policy?: "default" | "custom";
    is_default?: boolean;
    texts?: { ar?: PolicyTexts; en?: PolicyTexts };
}

/** The COD policy from the setting-profile response, or null when absent or malformed. */
export function codPolicyFrom(raw: unknown): CodPolicy | null {
    if (!raw || typeof raw !== "object") return null;
    const r = raw as Record<string, unknown>;
    return {
        policy: r.policy === "default" || r.policy === "custom" ? r.policy : undefined,
        is_default: typeof r.is_default === "boolean" ? r.is_default : undefined,
        texts: r.texts && typeof r.texts === "object" ? (r.texts as CodPolicy["texts"]) : undefined,
    };
}

/** The COD sections + note in this language (Arabic when English is missing), or null to keep the old text. */
export function codTexts(policy: CodPolicy | null | undefined, lang: "ar" | "en" = "ar"): PolicyTexts | null {
    return policyTexts(policy?.texts, lang);
}
