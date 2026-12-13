import { describe, it, expect } from "vitest";
import { renderToStaticMarkup } from "react-dom/server";
import { readFileSync } from "node:fs";
import { StorePolicies, type StorePoliciesProps } from "./StorePolicies";
import { codPolicyFrom, codTexts, returnTexts, returnsPolicyFrom, shippingPolicyFrom, shippingTerms, shippingTexts } from "@/lib/store-policies";

// The fixtures were rendered from DetailPage's hard-coded policy block BEFORE the 2026-11-29 change, so these
// tests prove the old page and the backend's default payload render exactly the same markup.
const fixture = (name: string) => readFileSync(new URL(`./__fixtures__/${name}`, import.meta.url), "utf8");
const LEGACY = fixture("store-policies.legacy.html");
const LEGACY_NO_CONTACTS = fixture("store-policies.legacy-nocontacts.html");
const DEFAULT_PAYLOAD = JSON.parse(fixture("store-policies.default-payload.json"));

const contacts: StorePoliciesProps = {
    contactEmail: "store@example.com",
    phone: "01000000000",
    whatsappNumber: "01011111111",
    whatsappContactLink: "https://wa.me/201011111111",
};

const render = (props: StorePoliciesProps) => renderToStaticMarkup(<StorePolicies {...props} />);

/** Props exactly as the product page builds them from a setting-profile response. */
function fromApi(response: Record<string, unknown>): StorePoliciesProps {
    const shipping = shippingPolicyFrom(response.shipping);
    return {
        ...contacts,
        shippingTexts: shippingTexts(shipping, "ar"),
        shippingTerms: shippingTerms(shipping, "ar"),
        returnTexts: returnTexts(returnsPolicyFrom(response.returns), "ar"),
        codTexts: codTexts(codPolicyFrom(response.cod), "ar"),
    };
}

/** The text of one policy panel (by its title) with the tags stripped. */
function panelText(html: string, title: string): string {
    const start = html.indexOf(`>${title}<`);
    const end = html.indexOf('<div class="overflow-hidden rounded-2xl', start);
    return html.slice(start, end === -1 ? undefined : end).replace(/<[^>]+>/g, "|");
}

const headings = (html: string, title: string) =>
    [...panelText(html, title).matchAll(/\|([^|]+)\|/g)].map((m) => m[1]).filter((t) => /^\d+\. /.test(t));

describe("StorePolicies: no visual change", () => {
    it("an older API (no cod, no terms, no returns, no shipping) renders the old page byte for byte", () => {
        expect(render(contacts)).toBe(LEGACY);
        expect(render({})).toBe(LEGACY_NO_CONTACTS);
        expect(render(fromApi({}))).toBe(LEGACY);
    });

    it("the backend's default payload renders the old page byte for byte", () => {
        expect(render(fromApi(DEFAULT_PAYLOAD))).toBe(LEGACY);
    });

    it("empty section lists fall back to the old text, never an empty policy", () => {
        expect(render({ ...contacts, codTexts: { sections: [], note: null }, shippingTerms: [], returnTexts: { sections: [], note: null } })).toBe(LEGACY);
        const broken = { ...DEFAULT_PAYLOAD, cod: { policy: "custom", texts: { ar: { sections: [], note: null } } } };
        expect(render(fromApi(broken))).toBe(LEGACY);
    });
});

describe("StorePolicies: cash on delivery", () => {
    it("custom COD lines replace the default sections as one bullet list without a heading", () => {
        const html = render({ ...contacts, codTexts: { sections: [{ title: null, items: ["الدفع نقدًا فقط.", "لا توجد رسوم إضافية."] }], note: null } });
        const cod = panelText(html, "سياسة الدفع عند التسليم");
        expect(cod).toContain("الدفع نقدًا فقط.");
        expect(cod).toContain("لا توجد رسوم إضافية.");
        expect(cod).not.toContain("تعريف الخدمة");
        expect(html).toContain('<section><ul class="space-y-1.5 text-slate-600"><li class="flex gap-2"><span>•</span><span>الدفع نقدًا فقط.</span></li>');
        // The other two policies keep the old text.
        expect(panelText(html, "سياسة العائدات")).toContain("يمكن للعملاء طلب إرجاع المنتج خلال 14 يومًا من تاريخ استلام الطلب.");
        expect(headings(html, "سياسة الشحن")).toEqual(["1. مناطق الشحن", "2. مدة تجهيز الطلب", "3. مدة الشحن والتوصيل", "4. رسوم الشحن", "5. تأكيد الطلب", "6. في حالة تأخر الشحن", "7. استلام الطلب", "8. التواصل معنا"]);
    });

    it("a COD note shows under «شروط إضافية»", () => {
        const html = render({ codTexts: { sections: [{ title: "x", items: ["y"] }], note: "ملاحظة المتجر" } });
        expect(panelText(html, "سياسة الدفع عند التسليم")).toContain("|شروط إضافية|");
        expect(html).toContain('<p class="whitespace-pre-line text-slate-600">ملاحظة المتجر</p>');
    });
});

describe("StorePolicies: shipping terms", () => {
    it("custom terms are «5. شروط إضافية» as a list, and the contacts become 6", () => {
        const html = render({ ...contacts, shippingTerms: [{ title: null, items: ["الشحن يوم السبت فقط.", "المعاينة قبل الاستلام."] }] });
        expect(headings(html, "سياسة الشحن")).toEqual(["1. مناطق الشحن", "2. مدة تجهيز الطلب", "3. مدة الشحن والتوصيل", "4. رسوم الشحن", "5. شروط إضافية", "6. التواصل معنا"]);
        const ship = panelText(html, "سياسة الشحن");
        expect(ship).toContain("الشحن يوم السبت فقط.");
        expect(ship).not.toContain("|5. تأكيد الطلب|");
        expect(ship).not.toContain("استلام الطلب|");
        expect(html).toContain('<h3 class="mb-2 font-bold text-slate-700">5. شروط إضافية</h3><ul class="space-y-1.5 text-slate-600"><li class="flex gap-2"><span>•</span><span>الشحن يوم السبت فقط.</span></li>');
        // The store contacts stay, after the terms.
        expect(ship.indexOf("6. التواصل معنا")).toBeGreaterThan(ship.indexOf("المعاينة قبل الاستلام."));
        expect(html).toContain('href="mailto:store@example.com"');
        expect(html).toContain('href="https://wa.me/201011111111"');
        expect(html).toContain('href="tel:01000000000"');
    });

    it("titled terms are numbered from 5; a titled term with several lines is a list", () => {
        const html = render({
            shippingTerms: [
                { title: "التغليف", items: ["تغليف آمن."] },
                { title: "المرتجعات", items: ["سطر أول.", "سطر ثان."] },
            ],
        });
        expect(headings(html, "سياسة الشحن").slice(4)).toEqual(["5. التغليف", "6. المرتجعات", "7. التواصل معنا"]);
        expect(html).toContain('<h3 class="mb-2 font-bold text-slate-700">5. التغليف</h3><p class="text-slate-600">تغليف آمن.</p>');
        expect(html).toContain('<h3 class="mb-2 font-bold text-slate-700">6. المرتجعات</h3><ul');
    });
});

describe("page wiring", () => {
    const read = (path: string) => readFileSync(new URL(path, import.meta.url), "utf8");

    it("the product page passes the COD texts and shipping terms to DetailPage, which renders StorePolicies", () => {
        const page = read("../../../pages/product/[...slug].astro");
        expect(page).toContain('const codPolicyTexts = codTexts(settingsResponse?.cod, "ar");');
        expect(page).toContain('const shippingPolicyTerms = shippingTerms(settingsResponse?.shipping, "ar");');
        expect(page).toContain("codTexts={codPolicyTexts}");
        expect(page).toContain("shippingTerms={shippingPolicyTerms}");
        const detail = read("../DetailPage.tsx");
        expect(detail).toContain("codTexts={codTexts}");
        expect(detail).toContain("shippingTerms={shippingTerms}");
    });
});

describe("links to the full policy pages (owner 2026-12-13)", () => {
    it("off by default: the old markup stays exactly as pinned above", () => {
        expect(render(contacts)).not.toContain("data-full-policy");
    });

    it("on: Return Policy panel links /return-policy, COD and shipping panels link /terms, once each", () => {
        const html = render({ ...fromApi(DEFAULT_PAYLOAD), fullPolicyLinks: true });
        const links = [...html.matchAll(/<a href="([^"]+)" data-full-policy="([^"]+)"[^>]*>([^<]+)<\/a>/g)].map((m) => [m[1], m[2], m[3]]);
        expect(links).toEqual([
            ["/return-policy", "return_policy", "اقرأ سياسة الاسترجاع كاملة"],
            ["/terms", "terms", "اقرأ الشروط والأحكام كاملة"],
            ["/terms", "terms", "اقرأ الشروط والأحكام كاملة"],
        ]);
        // each link sits inside its own panel
        expect(panelText(html, "سياسة العائدات")).toContain("اقرأ سياسة الاسترجاع كاملة");
        expect(panelText(html, "سياسة الدفع عند التسليم")).toContain("اقرأ الشروط والأحكام كاملة");
        expect(panelText(html, "سياسة الشحن")).toContain("اقرأ الشروط والأحكام كاملة");
        // still in the HTML when every panel is closed (CSS fold only), so search engines see it
        expect(html).toContain('aria-expanded="false"');
    });

    it("on, older API with no texts: the links still show", () => {
        const html = render({ ...contacts, fullPolicyLinks: true });
        expect(html.match(/data-full-policy=/g)).toHaveLength(3);
    });

    it("English links carry ?lang=en", () => {
        const html = render({ ...contacts, fullPolicyLinks: true, lang: "en" });
        expect(html).toContain('href="/return-policy?lang=en"');
        expect(html).toContain("Read the full Terms &amp; Conditions");
    });

    it("the links are dark and underlined, never the theme colour (contrast, QC F2)", () => {
        const html = render({ ...contacts, fullPolicyLinks: true });
        const links = [...html.matchAll(/<a [^>]*data-full-policy="[^"]+"[^>]*>/g)].map((m) => m[0]);
        expect(links).toHaveLength(3);
        for (const a of links) {
            expect(a).toContain("text-slate-800");
            expect(a).toMatch(/class="[^"]*\bunderline\b/);
            expect(a).not.toContain("--main-color");
        }
    });

    it("the product page turns the links on", () => {
        const page = readFileSync(new URL("../DetailPage.tsx", import.meta.url), "utf8");
        expect(page).toMatch(/<StorePolicies[\s\S]*?fullPolicyLinks[\s\S]*?\/>/);
    });
});

