import { describe, expect, it } from "vitest";
import { opensPage } from "./nav-progress";

const here = "https://shop.example.com/";
const tap = { defaultPrevented: false, button: 0, ctrlKey: false, metaKey: false, shiftKey: false, altKey: false };
const link = (href: string, extra: { target?: string; download?: boolean } = {}) =>
    ({ href, target: extra.target ?? "", hasAttribute: (name: string) => name === "download" && Boolean(extra.download) });

describe("opensPage: which taps show the loader and are never sent twice", () => {
    it("a page of this store", () => {
        expect(opensPage(link("https://shop.example.com/book"), tap, here)).toBe("https://shop.example.com/book");
        expect(opensPage(link("https://shop.example.com/#categories"), tap, "https://shop.example.com/reviews")).toBe("https://shop.example.com/#categories");
    });

    it("not another site, another tab, a download or a place on this page", () => {
        expect(opensPage(link("https://wa.me/201000000000"), tap, here)).toBeNull();
        expect(opensPage(link("tel:+201000000000"), tap, here)).toBeNull();
        expect(opensPage(link("https://shop.example.com/book", { target: "_blank" }), tap, here)).toBeNull();
        expect(opensPage(link("https://shop.example.com/a.pdf", { download: true }), tap, here)).toBeNull();
        expect(opensPage(link("https://shop.example.com/#categories"), tap, here)).toBeNull();
        expect(opensPage(link("https://shop.example.com/#"), tap, here)).toBeNull();
    });

    it("not a tap the page handled itself (menu panel, sign-in box), or one that opens a new tab", () => {
        expect(opensPage(link("https://shop.example.com/book"), { ...tap, defaultPrevented: true }, here)).toBeNull();
        expect(opensPage(link("https://shop.example.com/book"), { ...tap, ctrlKey: true }, here)).toBeNull();
        expect(opensPage(link("https://shop.example.com/book"), { ...tap, button: 1 }, here)).toBeNull();
    });
});
