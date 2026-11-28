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

export interface ReturnSection {
    title: string | null;
    items: string[];
}

export interface ReturnTexts {
    sections: ReturnSection[];
    note: string | null;
}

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

/** The policy sections + note in this language (Arabic when English is missing), or null to keep the old text. */
export function returnTexts(policy: ReturnsPolicy | null | undefined, lang: "ar" | "en" = "ar"): ReturnTexts | null {
    const set = policy?.texts?.[lang] ?? policy?.texts?.ar;
    if (!set || !Array.isArray(set.sections) || set.sections.length === 0) return null;
    const sections = set.sections;
    const ok = sections.every(
        (s) => s && (s.title === null || isText(s.title)) && Array.isArray(s.items) && s.items.length > 0 && s.items.every(isText),
    );
    if (!ok) return null;
    return { sections, note: isText(set.note) ? set.note : null };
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
