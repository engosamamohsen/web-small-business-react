import { describe, expect, it } from "vitest";
import { readFileSync } from "node:fs";
import { resolve } from "node:path";
import { renderToStaticMarkup } from "react-dom/server";
import PoweredBy from "@/components/common/PoweredBy";

describe("Powered by CashierThru in the store footer", () => {
    it("Arabic (default): Arabic text, right to left, links to cashierthru.com", () => {
        const html = renderToStaticMarkup(<PoweredBy />);
        expect(html).toContain("مدعوم من");
        expect(html).toContain("كاشير ثرو");
        expect(html).toContain('dir="rtl"');
        expect(html).toContain('href="https://cashierthru.com"');
    });

    it("English: English text, left to right, links to cashierthru.com/en", () => {
        const html = renderToStaticMarkup(<PoweredBy lang="en" />);
        expect(html).toContain("Powered by");
        expect(html).toContain("CashierThru");
        expect(html).toContain('dir="ltr"');
        expect(html).toContain('href="https://cashierthru.com/en"');
    });

    it("opens in a new tab, nofollow, without opener or referrer", () => {
        const html = renderToStaticMarkup(<PoweredBy />);
        expect(html).toContain('target="_blank"');
        expect(html).toContain('rel="nofollow noopener noreferrer"');
    });

    it("is in the shared footer, so every theme shows it, Classic included", () => {
        const footer = readFileSync(resolve(__dirname, "../../layouts/Footer.tsx"), "utf8");
        expect(footer).toContain("<PoweredBy lang={reviewsLang} />");
    });
});
