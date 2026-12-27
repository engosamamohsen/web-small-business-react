import { describe, expect, it, vi } from "vitest";
import { readFileSync } from "node:fs";
import { resolve } from "node:path";
import { renderToStaticMarkup } from "react-dom/server";
import WhatsAppButton from "@/components/common/WhatsAppButton";
import MealHelperFab from "@/components/MealHelper/MealHelperFab";

vi.mock("@/components/MealHelper/MealHelper", () => ({ default: () => null }));

// Mobile footer task (2026-12-13): the floating buttons covered the footer's last row (copyright, policy links) on
// phones, and phone product pages got a 288px dark padding only after the footer loaded. src/styles/floating-room.css
// keeps just enough room at the end of the page instead.
const root = resolve(__dirname, "../../..");
const read = (path: string) => readFileSync(resolve(root, path), "utf8").replace(/\r\n/g, "\n");
const css = read("src/styles/floating-room.css");
const block = (maxWidth: number) => css.match(new RegExp(`@media \\(max-width: ${maxWidth}px\\) \\{([\\s\\S]*?)\\n\\}`))?.[1] ?? "";

describe("room for the floating buttons at the end of every page", () => {
    it("both floating buttons carry the hooks the styles look for", () => {
        expect(renderToStaticMarkup(<WhatsAppButton phone="01012345678" />)).toContain('data-floating-whatsapp=""');
        expect(renderToStaticMarkup(<MealHelperFab />)).toContain('data-floating-helper=""');
    });

    it("every width: the footer leaves 104px (56px button + 32px offset + 16px gap) when a button is there", () => {
        // not inside a media query: on wide screens the buttons sat on the copyright and version at the corners
        expect(css).toMatch(/^body:has\(\[data-floating-helper\], \[data-floating-whatsapp\]\) footer\.ct-footer \{ padding-bottom: 104px; \}/m);
    });

    it("phone product pages: the space under the footer clears the buy bar (113px) and the lifted helper (168px)", () => {
        const phone = block(767);
        expect(phone).toMatch(/\.ct-buybar-space \{ display: block; height: 120px; \}/);
        expect(phone).toMatch(/body:has\(\[data-floating-helper\]\) \.ct-buybar-space \{ height: 184px; \}/);
        expect(phone).toMatch(/body:has\(\.ct-buybar-space\) footer\.ct-footer \{ padding-bottom: 0; \}/);
        expect(css).toMatch(/^\.ct-buybar-space \{ display: none; \}/m);
    });

    it("is loaded on every page, and the product page keeps its space element", () => {
        expect(read("src/layouts/Layout.astro")).toContain('import "../styles/floating-room.css";');
        expect(read("src/pages/product/[...slug].astro")).toContain('<div class="ct-buybar-space" aria-hidden="true"></div>');
    });

    it("the helper button steps aside while the cart panel is open, and is not on the cart and checkout pages", () => {
        expect(css).toMatch(/^body:has\(\[data-cart-panel="open"\]\) \[data-floating-helper\] \{ visibility: hidden; pointer-events: none; \}/m);
        expect(read("src/components/Cart/CartPanel.tsx")).toContain('data-cart-panel={isOpen ? "open" : "closed"}');
        const rule = read("src/layouts/Layout.astro").match(/!\/(.+)\/\.test\(path\)/)?.[1] ?? "";
        const hidden = new RegExp(rule);
        for (const path of ["/shop/cart", "/shop/cart/", "/shop/checkout"]) expect(hidden.test(path)).toBe(true);
        for (const path of ["/", "/product/78/x", "/products/shop", "/book"]) expect(hidden.test(path)).toBe(false);
    });

    it("the footer no longer adds the late 288px padding on product pages", () => {
        const footer = read("src/layouts/Footer.tsx");
        expect(footer).not.toContain("pb-72");
        expect(footer).not.toContain("usePathname");
    });
});
