import { describe, expect, it } from "vitest";
import { renderToStaticMarkup } from "react-dom/server";
import PolicyNotice from "./PolicyNotice";

describe("the order line (T3)", () => {
    it("Arabic by default: one sentence, two links to the pages in a new tab, no checkbox", () => {
        const html = renderToStaticMarkup(<PolicyNotice />);
        expect(html).toContain('dir="rtl"');
        expect(html).toContain('href="/terms"');
        expect(html).toContain('href="/privacy"');
        expect(html.match(/<a /g)).toHaveLength(2);
        expect(html.match(/target="_blank"/g)).toHaveLength(2);
        expect(html).not.toMatch(/<input|checkbox|required/);
        const text = html.replace(/<span class="sr-only">[^<]*<\/span>/g, "").replace(/<[^>]+>/g, "");
        expect(text).toBe("بإتمام طلبك، فإنك توافق على الشروط والأحكام وسياسة الخصوصية الخاصة بنا.");
    });

    it("English: the owner's sentence and English addresses", () => {
        const html = renderToStaticMarkup(<PolicyNotice lang="en" />);
        expect(html).toContain('dir="ltr"');
        expect(html).toContain('href="/terms?lang=en"');
        expect(html).toContain('href="/privacy?lang=en"');
        const text = html.replace(/<span class="sr-only">[^<]*<\/span>/g, "").replace(/<[^>]+>/g, "");
        expect(text).toBe("By placing your order, you agree to our Terms &amp; Conditions and Privacy Policy.");
    });

    it("booking variant: the booking sentence, same two links", () => {
        for (const [lang, sentence] of [
            ["en", "By confirming your booking, you agree to our Terms &amp; Conditions and Privacy Policy."],
            ["ar", "بتأكيد حجزك، فإنك توافق على الشروط والأحكام وسياسة الخصوصية الخاصة بنا."],
        ] as const) {
            const html = renderToStaticMarkup(<PolicyNotice lang={lang} variant="booking" />);
            expect(html).toContain('data-policy-notice="booking"');
            expect(html.match(/<a /g)).toHaveLength(2);
            const text = html.replace(/<span class="sr-only">[^<]*<\/span>/g, "").replace(/<[^>]+>/g, "");
            expect(text).toBe(sentence);
        }
        expect(renderToStaticMarkup(<PolicyNotice />)).toContain('data-policy-notice="order"');
    });
});
