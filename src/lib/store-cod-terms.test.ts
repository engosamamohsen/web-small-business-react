import { describe, it, expect } from "vitest";
import { codPolicyFrom, codTexts, returnTexts, returnsPolicyFrom, shippingPolicyFrom, shippingTerms, shippingTexts } from "@/lib/store-policies";

// Cash on delivery policy + extra shipping terms (2026-11-29): the parsers behind «سياسة الدفع عند التسليم» and
// the shipping sections 5… on the product page. Null always means "keep the old text".

const arCod = { sections: [{ title: "تعريف الخدمة", items: ["سطر."] }], note: null };
const enCod = { sections: [{ title: "About the service", items: ["Line."] }], note: null };
const customCod = { sections: [{ title: null, items: ["الدفع نقدًا فقط.", "لا رسوم."] }], note: null };

const base = {
    coverage: "نقوم بالشحن.",
    prep: "تجهيز.",
    transit: "توصيل.",
    fees: "رسوم.",
};
const arTerms = { sections: [{ title: "تأكيد الطلب", items: ["تأكيد."] }] };
const enTerms = { sections: [{ title: "Order confirmation", items: ["Confirm."] }] };

describe("codPolicyFrom / codTexts", () => {
    it("missing or malformed → null (older APIs keep the old text)", () => {
        expect(codPolicyFrom(undefined)).toBeNull();
        expect(codPolicyFrom(null)).toBeNull();
        expect(codPolicyFrom("x")).toBeNull();
        expect(codTexts(null)).toBeNull();
        expect(codTexts(codPolicyFrom({}))).toBeNull();
        expect(codTexts(codPolicyFrom({ texts: "x" }))).toBeNull();
        expect(codTexts(codPolicyFrom({ texts: { ar: { sections: [], note: null } } }))).toBeNull();
        expect(codTexts(codPolicyFrom({ texts: { ar: { sections: "x", note: null } } }))).toBeNull();
        expect(codTexts(codPolicyFrom({ texts: { ar: { sections: [{ title: "x", items: [] }], note: null } } }))).toBeNull();
        expect(codTexts(codPolicyFrom({ texts: { ar: { sections: [{ title: "x", items: ["  "] }], note: null } } }))).toBeNull();
        expect(codTexts(codPolicyFrom({ texts: { ar: { sections: [{ title: "", items: ["a"] }], note: null } } }))).toBeNull();
        expect(codTexts(codPolicyFrom({ texts: { ar: { sections: [{ title: 5, items: ["a"] }], note: null } } }))).toBeNull();
        expect(codTexts(codPolicyFrom({ texts: { ar: { sections: [null], note: null } } }))).toBeNull();
    });

    it("reads the default and the custom shapes", () => {
        const p = codPolicyFrom({ policy: "default", is_default: true, texts: { ar: arCod, en: enCod } });
        expect(p?.policy).toBe("default");
        expect(p?.is_default).toBe(true);
        expect(codTexts(p, "ar")).toEqual(arCod);
        expect(codTexts(p, "en")).toEqual(enCod);
        const c = codPolicyFrom({ policy: "custom", is_default: false, texts: { ar: customCod } });
        expect(c?.policy).toBe("custom");
        expect(codTexts(c)).toEqual(customCod);
        expect(codPolicyFrom({ policy: "other", is_default: "yes" })).toEqual({ policy: undefined, is_default: undefined, texts: undefined });
    });

    it("English falls back to Arabic; a blank note is no note", () => {
        expect(codTexts(codPolicyFrom({ texts: { ar: arCod } }), "en")).toEqual(arCod);
        expect(codTexts(codPolicyFrom({ texts: { ar: { ...arCod, note: "  " } } }))?.note).toBeNull();
        expect(codTexts(codPolicyFrom({ texts: { ar: { ...arCod, note: "ملاحظة" } } }))?.note).toBe("ملاحظة");
    });

    it("returnTexts still validates the same way after the shared helper", () => {
        expect(returnTexts(returnsPolicyFrom({ google: null, texts: { ar: customCod } }))).toEqual(customCod);
        expect(returnTexts(returnsPolicyFrom({ google: null, texts: { ar: { sections: [], note: null } } }))).toBeNull();
    });
});

describe("shippingTerms", () => {
    it("missing or malformed → null (older APIs keep the old sections 5–7)", () => {
        expect(shippingTerms(null)).toBeNull();
        expect(shippingTerms(shippingPolicyFrom({ google: null, texts: { ar: base } }))).toBeNull();
        expect(shippingTerms(shippingPolicyFrom({ google: null, texts: { ar: { ...base, terms: { sections: [] } } } }))).toBeNull();
        expect(shippingTerms(shippingPolicyFrom({ google: null, texts: { ar: { ...base, terms: "x" } } }))).toBeNull();
        expect(shippingTerms(shippingPolicyFrom({ google: null, texts: { ar: { ...base, terms: { sections: [{ title: null, items: [""] }] } } } }))).toBeNull();
    });

    it("reads the terms sections, default and custom", () => {
        expect(shippingTerms(shippingPolicyFrom({ google: null, texts: { ar: { ...base, terms: arTerms } } }))).toEqual(arTerms.sections);
        const custom = { sections: [{ title: null, items: ["سطر 1", "سطر 2"] }] };
        expect(shippingTerms(shippingPolicyFrom({ google: null, texts: { ar: { ...base, terms: custom } } }))).toEqual(custom.sections);
    });

    it("English falls back to Arabic (whole set missing, or English without terms)", () => {
        const p = shippingPolicyFrom({ google: null, texts: { ar: { ...base, terms: arTerms }, en: { ...base, terms: enTerms } } });
        expect(shippingTerms(p, "en")).toEqual(enTerms.sections);
        expect(shippingTerms(shippingPolicyFrom({ google: null, texts: { ar: { ...base, terms: arTerms } } }), "en")).toEqual(arTerms.sections);
        expect(shippingTerms(shippingPolicyFrom({ google: null, texts: { ar: { ...base, terms: arTerms }, en: base } }), "en")).toEqual(arTerms.sections);
    });

    it("terms never change the four shipping lines", () => {
        const p = shippingPolicyFrom({ google: null, texts: { ar: { ...base, terms: arTerms } } });
        expect(shippingTexts(p)?.coverage).toBe(base.coverage);
        expect(shippingTexts(shippingPolicyFrom({ google: null, texts: { ar: { ...base, terms: "broken" } } }))?.fees).toBe(base.fees);
    });
});
