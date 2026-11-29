import { describe, expect, it, vi } from "vitest";

// CategorySwiper (scrollToProducts) pulls in swiper's style sheets; the unit-test config has no PostCSS
vi.mock("@/components/Categories/CategorySwiper", () => ({ scrollToProducts: () => {} }));
import { placeSubMenu } from "./SubMenu";

// The dropdown list under a category stays inside the screen (QA 2026-11-29: at 390 px it ran off the edge).
describe("placing the sub-category dropdown", () => {
  const wrap = { left: 0, top: 100 };

  it("lines up with the category's right side in Arabic, under it", () => {
    expect(placeSubMenu(wrap, { left: 200, right: 300, bottom: 180 }, 180, 1366, true)).toEqual({ left: 120, top: 86 });
  });

  it("lines up with the category's left side in English", () => {
    expect(placeSubMenu(wrap, { left: 200, right: 300, bottom: 180 }, 180, 1366, false)).toEqual({ left: 200, top: 86 });
  });

  it("stays 8 px inside a phone screen on both sides", () => {
    expect(placeSubMenu(wrap, { left: 10, right: 90, bottom: 180 }, 200, 390, true).left).toBe(8);
    expect(placeSubMenu(wrap, { left: 330, right: 380, bottom: 180 }, 200, 390, false).left).toBe(182);
  });

  it("returns coordinates relative to the row's box", () => {
    expect(placeSubMenu({ left: 16, top: 40 }, { left: 200, right: 300, bottom: 180 }, 100, 1366, false)).toEqual({ left: 184, top: 146 });
  });
});
