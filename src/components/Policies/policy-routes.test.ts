import { describe, expect, it } from "vitest";
import { readFileSync } from "node:fs";
import { fileURLToPath } from "node:url";
import { POLICY_PAGES } from "@/lib/policy-pages/strings";

const src = (path: string) => readFileSync(fileURLToPath(new URL(`../../${path}`, import.meta.url)), "utf8");

describe("policy page routes", () => {
    it("each address renders PolicyRoute with its own page, on demand", () => {
        for (const { key, path } of POLICY_PAGES) {
            const file = src(`pages${path}.astro`);
            expect(file).toContain(`await loadPolicyRoute(Astro, "${key}")`);
            expect(file).toContain("<PolicyRoute {...props} />");
            expect(file).toContain("export const prerender = false;");
        }
    });

    it("no structured data on policy pages: no JSON-LD, never Product or Offer", () => {
        const route = src("components/Policies/PolicyRoute.astro");
        expect(route).not.toMatch(/jsonLd|StructuredData|ld\+json|"Product"|"Offer"/);
        expect(route).toContain("canonical={canonical}");
        expect(route).not.toContain("noindex");
    });

    it("the shared footer (every theme, Classic included) links the three pages", () => {
        const footer = src("layouts/Footer.tsx");
        expect(footer).toContain("POLICY_PAGES.map");
        expect(footer).toContain("policyHref(key, reviewsLang)");
    });

    it("the order line sits under each final order button, once per component", () => {
        for (const file of ["components/Cart/Cart.tsx", "components/Checkout/Checkout.tsx", "components/Booking/BookingWizard.tsx"]) {
            const text = src(file);
            const count = (text.match(/<PolicyNotice\b/g) ?? []).length;
            // Cart: under the WhatsApp button, the checkout button and "pay and confirm" (only one of them is ever shown)
            expect(count, file).toBe(file.includes("Cart.tsx") ? 3 : 1);
        }
    });
});
