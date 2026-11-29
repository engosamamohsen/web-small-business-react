import { describe, expect, it } from "vitest";
import { readFileSync } from "node:fs";
import { productReturnPolicy, returnsPolicyFrom, returnTexts } from "@/lib/store-policies";
import { buildProductSchema, productPageJsonLd } from "@/lib/product-schema";
import { buildStoreOrganization } from "@/lib/seo";

// S2 (docs/seo-merchant-data-plan.md): the storefront renders the backend's return policy as is. The store-wide
// policy is the store Organization's hasMerchantReturnPolicy (Google: a policy for most or all products belongs on
// the Organization; the Offer level is only for product-specific exceptions), so it is there even when no Product
// is sent (P1: price-on-request products such as emandbuild.com).

const WINDOW = "https://schema.org/MerchantReturnFiniteReturnWindow";
const NONE = "https://schema.org/MerchantReturnNotPermitted";

// What the backend (StorePolicies::returns) sends in `google`
const windowGoogle = (days: unknown = 14, extra: Record<string, unknown> = {}) => ({
    "@type": "MerchantReturnPolicy", applicableCountry: "EG", returnPolicyCategory: WINDOW, merchantReturnDays: days, ...extra,
});
const noneGoogle = { "@type": "MerchantReturnPolicy", applicableCountry: "EG", returnPolicyCategory: NONE };

const AR_NOTE = "المنتجات المخفضة تستبدل فقط.";
const EN_NOTE = "Sale items: exchange only.";
const sections = [
    { title: "شروط العودة", items: ["يمكن للعملاء طلب إرجاع المنتج خلال 14 يومًا من تاريخ استلام الطلب.", "يجب أن يكون المنتج بحالته الأصلية."] },
    { title: "الاستثناءات", items: ["لا يتم قبول إرجاع المنتجات المعدلة أو المستعملة."] },
];
const apiReturns = (google: unknown, kind = "online", arNote: string | null = null, enNote: string | null = null) => ({
    kind, policy: "default", effective: kind === "food" ? "none" : "window", days: kind === "food" ? null : 14, is_default: true, google,
    texts: {
        ar: { sections, note: arNote },
        en: { sections: [{ title: "Return conditions", items: ["Customers can ask to return a product within 14 days of receiving the order."] }], note: enNote },
    },
});

const settings = { name: "Emand Construction" } as never;
const origin = "https://shop.test";
const base = { canonicalUrl: `${origin}/product/7/tiles`, images: [], brandName: "Shop", sellerId: `${origin}/#organization` };
const orgWith = (returns: unknown) => buildStoreOrganization(settings, origin, { returnPolicy: productReturnPolicy(returnsPolicyFrom(returns)) });

describe("store-wide return policy on the Organization (S2, owner review 2026-11-28)", () => {
    it("is on the Organization even when the product is unpriced, and the Product stays suppressed (P1)", () => {
        const org = orgWith(apiReturns(windowGoogle(14)));
        for (const price of [0, "0", null, undefined, -5]) {
            const ld = productPageJsonLd({ ...base, product: { name: "Tiles", price } }, org);
            expect(ld).toHaveLength(1);
            expect(ld[0]["@type"]).toBe("Organization");
            expect(ld[0].hasMerchantReturnPolicy).toEqual(windowGoogle(14));
            expect(JSON.stringify(ld)).not.toMatch(/"Product"|"Offer"/);
        }
    });

    it("online store: a finite window with the days; food store: returns not permitted; country EG", () => {
        expect(orgWith(apiReturns(windowGoogle(14), "online")).hasMerchantReturnPolicy).toEqual({
            "@type": "MerchantReturnPolicy", applicableCountry: "EG", returnPolicyCategory: WINDOW, merchantReturnDays: 14,
        });
        expect(orgWith(apiReturns(windowGoogle(30), "online")).hasMerchantReturnPolicy).toMatchObject({ merchantReturnDays: 30 });
        expect(orgWith(apiReturns(noneGoogle, "food")).hasMerchantReturnPolicy).toEqual({
            "@type": "MerchantReturnPolicy", applicableCountry: "EG", returnPolicyCategory: NONE,
        });
    });

    it("never puts the Arabic or English notes, or anything the merchant did not choose, in structured data", () => {
        const returns = apiReturns(windowGoogle(14, { returnMethod: "https://schema.org/ReturnByMail", returnFees: "x", refundType: "y", note: AR_NOTE }), "online", AR_NOTE, EN_NOTE);
        const org = orgWith(returns);
        const priced = productPageJsonLd({ ...base, product: { name: "Tiles", price: 100 } }, org);
        const json = JSON.stringify(priced);
        for (const text of [AR_NOTE, EN_NOTE, "returnMethod", "returnFees", "refundType", "ReturnByMail"]) {
            expect(json).not.toContain(text);
        }
        // The notes are still there for the page text
        expect(returnTexts(returnsPolicyFrom(returns), "ar")?.note).toBe(AR_NOTE);
        expect(returnTexts(returnsPolicyFrom(returns), "en")?.note).toBe(EN_NOTE);
    });

    it("a priced product keeps its Offer, and the store policy is not repeated on the Offer", () => {
        const org = orgWith(apiReturns(windowGoogle(14)));
        const [product, organization] = productPageJsonLd({ ...base, product: { name: "Tiles", price: 100 } }, org);
        expect(product["@type"]).toBe("Product");
        expect((product.offers as Record<string, unknown>).price).toBe(100);
        expect(product.offers).not.toHaveProperty("hasMerchantReturnPolicy");
        expect(organization.hasMerchantReturnPolicy).toEqual(windowGoogle(14));
    });

    it("keeps an Offer-level slot only for a product-specific override", () => {
        const override = productReturnPolicy(returnsPolicyFrom(apiReturns(noneGoogle)))!;
        const priced = buildProductSchema({ ...base, product: { name: "Final sale", price: 50 }, returnPolicyOverride: override })!;
        expect((priced.offers as Record<string, unknown>).hasMerchantReturnPolicy).toEqual(noneGoogle);
        // Never on a price-on-request product
        expect(buildProductSchema({ ...base, product: { name: "Tiles", price: 0 }, returnPolicyOverride: override })).toBeNull();
    });

    it("an Organization without a policy from the API stays exactly as before", () => {
        expect(buildStoreOrganization(settings, origin)).not.toHaveProperty("hasMerchantReturnPolicy");
        expect(orgWith(undefined)).not.toHaveProperty("hasMerchantReturnPolicy");
        expect(orgWith(apiReturns(null))).not.toHaveProperty("hasMerchantReturnPolicy");
    });
});

describe("returns policy from the store API", () => {
    it("reads the backend block and keeps the old page text when it is missing or broken", () => {
        expect(returnsPolicyFrom(undefined)).toBeNull();
        expect(returnsPolicyFrom("x")).toBeNull();
        expect(returnTexts(null)).toBeNull();
        expect(returnTexts(returnsPolicyFrom({ google: null, texts: { ar: { sections: [], note: null } } }))).toBeNull();
        expect(returnTexts(returnsPolicyFrom({ google: null, texts: { ar: { sections: [{ title: "x", items: [""] }], note: null } } }))).toBeNull();
        expect(returnTexts(returnsPolicyFrom({ google: null, texts: { ar: { sections: [{ title: 5, items: ["a"] }], note: null } } }))).toBeNull();

        const p = returnsPolicyFrom(apiReturns(windowGoogle(), "online", "  "));
        expect(returnTexts(p, "ar")).toEqual({ sections, note: null }); // a blank note is no note
        expect(returnTexts(p, "en")?.sections[0].title).toBe("Return conditions");
        expect(returnTexts(returnsPolicyFrom({ google: null, texts: { ar: { sections: [{ title: null, items: ["لا نقبل الإرجاع."] }], note: "ملحوظة" } } }))).toEqual({
            sections: [{ title: null, items: ["لا نقبل الإرجاع."] }], note: "ملحوظة",
        });
    });

    it("passes only a valid Google return policy, rebuilt from its required fields", () => {
        expect(productReturnPolicy(returnsPolicyFrom(apiReturns(windowGoogle(30))))).toEqual(windowGoogle(30));
        expect(productReturnPolicy(returnsPolicyFrom(apiReturns(noneGoogle)))).toEqual(noneGoogle);
        expect(productReturnPolicy(returnsPolicyFrom(apiReturns({ ...noneGoogle, merchantReturnDays: 14 })))).toEqual(noneGoogle);
    });

    it("refuses anything incomplete or invented", () => {
        for (const bad of [
            null,
            { ...windowGoogle(), "@type": "Thing" },
            { ...windowGoogle(), applicableCountry: "US" },
            { ...windowGoogle(), applicableCountry: undefined },
            { ...windowGoogle(), returnPolicyCategory: "https://schema.org/MerchantReturnUnlimitedWindow" },
            windowGoogle(0),
            windowGoogle(-3),
            windowGoogle(2.5),
            windowGoogle("14"),
            { ...windowGoogle(), merchantReturnDays: undefined },
        ]) {
            expect(productReturnPolicy(returnsPolicyFrom(apiReturns(bad)))).toBeUndefined();
        }
        expect(productReturnPolicy(null)).toBeUndefined();
    });
});

describe("page wiring", () => {
    const read = (path: string) => readFileSync(new URL(path, import.meta.url), "utf8");

    it("the product page puts the store policy on the Organization, not on the Offer, and shows its text", () => {
        const page = read("../pages/product/[...slug].astro");
        expect(page).toContain("buildStoreOrganization(settingsData, siteOrigin, { returnPolicy: productReturnPolicy(settingsResponse?.returns) })");
        expect(page).not.toContain("returnPolicyOverride"); // the store policy never goes to the Offer
        expect(page).toContain("returnTexts={returnPolicyTexts}");
        const detail = read("../components/products/detail-components/StorePolicies.tsx");
        expect(detail).toContain("returnTexts && returnTexts.sections.length > 0 ? (");
        // The old static text stays for stores whose API has no `returns` yet.
        expect(detail).toContain("يمكن للعملاء طلب إرجاع المنتج خلال 14 يومًا من تاريخ استلام الطلب.");
    });

    it("the home page Organization carries the policy only when the store has products (services-only stores: none)", () => {
        const home = read("../pages/index.astro");
        expect(home).toContain("buildStoreOrganization(settingsData, siteOrigin, { returnPolicy: storeSells ? productReturnPolicy(settingsResponse?.returns) : null })");
        expect(home).toMatch(/const storeSells = storeHasProducts\(allCategories, productsData\);/);
    });
});
