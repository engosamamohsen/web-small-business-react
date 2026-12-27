import { afterEach, describe, expect, it, vi } from "vitest";
import { __stringsForTest, pickPolicyLang, POLICY_PAGES, policyHref, policyStrings } from "./strings";
import { fallbackPolicyPage, loadPolicyPage, normalizePolicyPage, policyCanonical } from "./api";

// What GET v1/store-pages/terms answers (Laravel StoreLegalPages::page), trimmed.
const apiTerms = {
    page: "terms",
    path: "/terms",
    kind: "online",
    lang: "ar",
    title: "الشروط والأحكام",
    description: "الشروط والأحكام للطلب من متجر كريم.",
    is_default: true,
    template_version: "2026-12-13.1",
    updated_at: "2026-12-13",
    summary: [],
    sections: [
        { title: "عن المتجر", items: ["متجر كريم بيبيع منتجاته من خلال الموقع ده."] },
        { title: "  ", items: ["  ", "سطر"] },
    ],
    note: null,
    collects: null,
    contact: { title: "التواصل مع المتجر", items: ["المتجر: متجر كريم"] },
    store: { name: "متجر كريم" },
    sells_products: null,
    google_returns: { "@type": "MerchantReturnPolicy" },
};

const store = { name: "متجر كريم", full_address: "شارع النيل", phone: "01000000000", whatsapp_phone: "01000000000", contact_email: "" };

afterEach(() => vi.unstubAllGlobals());

const stubFetch = (impl: (url: string) => Promise<Response>) => {
    const calls: string[] = [];
    vi.stubGlobal("fetch", vi.fn((url: string) => {
        calls.push(String(url));
        return impl(String(url));
    }));
    return calls;
};
const json = (body: unknown, status = 200) =>
    Promise.resolve(new Response(JSON.stringify(body), { status, headers: { "content-type": "application/json" } }));

describe("policy page strings", () => {
    it("Arabic and English have the same keys, and every page has a name, description and fallback", () => {
        const keys = (o: object): string[] =>
            Object.entries(o).flatMap(([k, v]) => (v && typeof v === "object" && !Array.isArray(v) ? keys(v).map((s) => `${k}.${s}`) : [k])).sort();
        expect(keys(__stringsForTest.en)).toEqual(keys(__stringsForTest.ar));
        for (const lang of ["ar", "en"] as const) {
            const t = policyStrings(lang);
            for (const { key } of POLICY_PAGES) {
                expect(t.names[key].trim()).not.toBe("");
                expect(t.fallbackLines[key].length).toBeGreaterThan(0);
                expect(t.description[key]("متجر كريم")).toContain("متجر كريم");
            }
        }
    });

    it("the order and booking lines are the owner's exact sentences", () => {
        const t = policyStrings("en");
        expect(`${t.notice.before}${t.names.terms}${t.notice.and}${t.names.privacy}${t.notice.after}`).toBe(
            "By placing your order, you agree to our Terms & Conditions and Privacy Policy.",
        );
        expect(`${t.bookingNotice.before}${t.names.terms}${t.bookingNotice.and}${t.names.privacy}${t.bookingNotice.after}`).toBe(
            "By confirming your booking, you agree to our Terms & Conditions and Privacy Policy.",
        );
        const a = policyStrings("ar");
        expect(`${a.bookingNotice.before}${a.names.terms}${a.bookingNotice.and}${a.names.privacy}${a.bookingNotice.after}`).toBe(
            "بتأكيد حجزك، فإنك توافق على الشروط والأحكام وسياسة الخصوصية الخاصة بنا.",
        );
        expect(`${a.notice.before}${a.names.terms}${a.notice.and}${a.names.privacy}${a.notice.after}`).toBe(
            "بإتمام طلبك، فإنك توافق على الشروط والأحكام وسياسة الخصوصية الخاصة بنا.",
        );
    });

    it("addresses: Arabic without a parameter, English with ?lang=en; anything else is Arabic", () => {
        expect(POLICY_PAGES.map((p) => p.path)).toEqual(["/return-policy", "/terms", "/privacy"]);
        expect(policyHref("terms", "ar")).toBe("/terms");
        expect(policyHref("privacy", "en")).toBe("/privacy?lang=en");
        expect([pickPolicyLang("en"), pickPolicyLang("fr"), pickPolicyLang(null)]).toEqual(["en", "ar", "ar"]);
        expect(policyCanonical("https://rokas.cashierthru.com", "return_policy", "en")).toBe("https://rokas.cashierthru.com/return-policy?lang=en");
    });
});

describe("the API answer", () => {
    it("keeps the texts, drops empty lines, and never carries Google or store data to the page", () => {
        const page = normalizePolicyPage(apiTerms, "terms", "ar")!;
        expect(page.fallback).toBe(false);
        expect(page.sections).toEqual([
            { title: "عن المتجر", items: ["متجر كريم بيبيع منتجاته من خلال الموقع ده."] },
            { title: null, items: ["سطر"] },
        ]);
        expect(page.updatedAt).toBe("2026-12-13");
        expect(page).not.toHaveProperty("google_returns");
        expect(JSON.stringify(page)).not.toContain("MerchantReturnPolicy");
    });

    it("refuses an answer for another page, without a title or without any text", () => {
        expect(normalizePolicyPage(apiTerms, "privacy", "ar")).toBeNull();
        expect(normalizePolicyPage({ ...apiTerms, title: "" }, "terms", "ar")).toBeNull();
        expect(normalizePolicyPage({ ...apiTerms, sections: [], summary: [] }, "terms", "ar")).toBeNull();
        expect(normalizePolicyPage(null, "terms", "ar")).toBeNull();
        expect(normalizePolicyPage({ ...apiTerms, sections: [], summary: ["مدة الاسترجاع 14 يوم"] }, "terms", "ar")).not.toBeNull();
    });
});

describe("never empty", () => {
    it("the fallback has a title, a note, lines and the contact details (WhatsApp once when it is the phone)", () => {
        for (const { key } of POLICY_PAGES) {
            for (const lang of ["ar", "en"] as const) {
                const page = fallbackPolicyPage(key, lang, store);
                expect(page.fallback).toBe(true);
                expect(page.title).toBe(policyStrings(lang).names[key]);
                expect(page.sections[0].items.length).toBeGreaterThan(0);
                expect(page.note).toBe(policyStrings(lang).fallbackNote);
                expect(page.contact.items.length).toBe(3);
            }
        }
        expect(fallbackPolicyPage("terms", "ar", store).contact.items).toEqual(["المتجر: متجر كريم", "العنوان: شارع النيل", "الهاتف: 01000000000"]);
        // nothing known about the store at all: still a page
        const bare = fallbackPolicyPage("privacy", "en", null);
        expect(bare.sections[0].items.length).toBeGreaterThan(0);
        expect(bare.contact.items).toEqual([]);
    });

    it("loads the page from v1/store-pages in the asked language", async () => {
        const calls = stubFetch(() => json({ status: true, data: apiTerms }));
        const page = await loadPolicyPage("https://admin-karim.example/api/", "terms", "ar", store);
        expect(calls).toEqual(["https://admin-karim.example/api/v1/store-pages/terms?lang=ar"]);
        expect(page.fallback).toBe(false);
        expect(page.title).toBe("الشروط والأحكام");
    });

    it("API down, an older server (404), a server error, a broken answer or a timeout: the fallback page", async () => {
        const cases: Array<() => Promise<Response>> = [
            () => Promise.reject(new TypeError("fetch failed")),
            () => json({ message: "Not Found" }, 404),
            () => json({ message: "Server Error" }, 500),
            () => json({ status: true, data: { page: "terms" } }),
            () => Promise.resolve(new Response("<html>", { status: 200, headers: { "content-type": "text/html" } })),
        ];
        for (const impl of cases) {
            stubFetch(impl);
            const page = await loadPolicyPage("https://admin-karim.example/api/", "terms", "en", store);
            expect(page.fallback).toBe(true);
            expect(page.sections[0].items.length).toBeGreaterThan(0);
        }

        stubFetch(() => new Promise((_, reject) => setTimeout(() => reject(new DOMException("aborted", "AbortError")), 30)));
        const slow = await loadPolicyPage("https://admin-karim.example/api/", "privacy", "ar", store, 10);
        expect(slow.fallback).toBe(true);
    });
});

describe("fallback contact with hidden numbers", () => {
    it("leaves out the numbers the owner hid", () => {
        const store = { phone: "01011112222", whatsapp_phone: "01093341796" };
        const items = (extra: object) => fallbackPolicyPage("terms", "ar", { ...store, ...extra }).contact.items.join(" ");
        expect(items({})).toMatch(/01011112222.*01093341796/);
        expect(items({ hide_phone: true })).not.toContain("01011112222");
        expect(items({ hide_whatsapp_button: true })).not.toContain("01093341796");
        expect(items({ hide_phone: true, hide_whatsapp_button: true })).toBe("");
    });
});
