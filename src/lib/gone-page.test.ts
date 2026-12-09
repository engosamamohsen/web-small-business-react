import { describe, expect, it } from "vitest";
import { readFileSync } from "node:fs";
import { GONE_DESCRIPTION, GONE_TEXT, GONE_TITLE } from "@/lib/gone-page";

describe("410 page text (SG1 F9)", () => {
    it("has Arabic and English, each with its own direction", () => {
        expect(GONE_TEXT.ar).toMatchObject({ lang: "ar", dir: "rtl" });
        expect(GONE_TEXT.en).toMatchObject({ lang: "en", dir: "ltr" });
        for (const t of Object.values(GONE_TEXT)) {
            expect(t.heading.trim()).not.toBe("");
            expect(t.home.trim()).not.toBe("");
        }
        expect(GONE_TEXT.ar.heading).toMatch(/[\u0600-\u06FF]/);
        expect(GONE_TEXT.en.heading).toMatch(/^[\x20-\x7E]+$/);
    });

    it("title and description carry both languages, Arabic first", () => {
        for (const text of [GONE_TITLE, GONE_DESCRIPTION]) {
            expect(text).toMatch(/[\u0600-\u06FF]/);
            expect(text).toMatch(/[A-Za-z]{4,}/);
            expect(text.search(/[\u0600-\u06FF]/)).toBeLessThan(text.search(/[A-Za-z]{4,}/));
        }
    });

    it("the page renders both languages and still answers 410, noindex", () => {
        const page = readFileSync(new URL("../pages/gone.astro", import.meta.url), "utf8");
        expect(page).toContain("Astro.response.status = 410");
        expect(page).toContain("GONE_TEXT.ar");
        expect(page).toContain("GONE_TEXT.en");
        expect(page).toMatch(/\bnoindex\b/);
    });

    it("sets its own sizes and a readable button (Tailwind never builds classes used only in .astro files)", () => {
        const page = readFileSync(new URL("../pages/gone.astro", import.meta.url), "utf8").replace(/\r/g, "");
        expect(page).toMatch(/\.gone-code \{[^}]*font-size: 6rem/);
        expect(page).toMatch(/\.gone-code \{[^}]*color: color-mix\(in srgb, var\(--main-color, #0d7a73\) 55%, #000\)/);
        expect(page).toMatch(/\.gone-home \{[^}]*padding-inline: 2rem/);
        expect(page).toMatch(/\.gone-home \{[^}]*color-mix\(in srgb, var\(--main-color, #0d7a73\) 55%, #000\)/);
        expect(page).toMatch(/\.gone-home \{[^}]*font-weight: 700/);
        expect(page).toContain('class="gone-home ');
    });
});
