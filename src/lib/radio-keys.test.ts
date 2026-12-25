import { describe, expect, it } from "vitest";
import { nextRadioIndex, radioTabIndex } from "./radio-keys";

describe("nextRadioIndex", () => {
  it("moves with the arrows and wraps", () => {
    expect(nextRadioIndex("ArrowDown", 0, 3, true)).toBe(1);
    expect(nextRadioIndex("ArrowDown", 2, 3, true)).toBe(0);
    expect(nextRadioIndex("ArrowUp", 0, 3, true)).toBe(2);
  });

  it("follows the reading direction for left and right", () => {
    expect(nextRadioIndex("ArrowLeft", 0, 3, true)).toBe(1);
    expect(nextRadioIndex("ArrowRight", 0, 3, true)).toBe(2);
    expect(nextRadioIndex("ArrowRight", 0, 3, false)).toBe(1);
  });

  it("jumps with Home and End and ignores other keys", () => {
    expect(nextRadioIndex("Home", 2, 3, true)).toBe(0);
    expect(nextRadioIndex("End", 0, 3, true)).toBe(2);
    expect(nextRadioIndex("Tab", 0, 3, true)).toBeNull();
    expect(nextRadioIndex("ArrowDown", 0, 0, true)).toBeNull();
  });
});

describe("radioTabIndex", () => {
  it("leaves one Tab stop in the group", () => {
    expect([0, 1, 2].map((i) => radioTabIndex(i === 1, i === 0, true))).toEqual([-1, 0, -1]);
    expect([0, 1, 2].map((i) => radioTabIndex(false, i === 0, false))).toEqual([0, -1, -1]);
  });
});
