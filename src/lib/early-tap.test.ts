import { describe, expect, it, vi } from "vitest";
import { EARLY_TAP_MS, EARLY_TAP_SCRIPT, takeEarlyTap } from "./early-tap";

type Taps = NonNullable<Parameters<typeof takeEarlyTap>[1]>;

/** Runs the page's script and returns the taps it keeps, and a way to tap. */
function page() {
    const win = {} as { __ctTaps: Taps };
    let onClick: (e: unknown) => void = () => {};
    const doc = { addEventListener: (_: string, fn: typeof onClick) => (onClick = fn) };
    new Function("window", "document", EARLY_TAP_SCRIPT)(win, doc);
    const cancel = vi.fn();
    const button = { disabled: false, getAttribute: () => "", animate: vi.fn(() => ({ cancel })) } as unknown as HTMLButtonElement;
    return { taps: win.__ctTaps, button, cancel, tap: (b: Element | null = button, preventDefault = () => {}) => onClick({ target: { closest: () => b }, preventDefault }) };
}

describe("a tap before the button works", () => {
    it("is kept once, however many times it was tapped, and shown on the button", () => {
        const { taps, button, cancel, tap } = page();
        tap();
        tap();
        expect(button.animate).toHaveBeenCalledTimes(1);
        expect(takeEarlyTap(button, taps)).toBe(true);
        expect(cancel).toHaveBeenCalled();
        expect(takeEarlyTap(button, taps)).toBe(false);
    });

    it("is not kept once the button works, so a normal tap never counts twice", () => {
        const { taps, button, tap } = page();
        expect(takeEarlyTap(button, taps)).toBe(false);
        tap();
        expect(taps.waiting.size).toBe(0);
    });

    it("is dropped when it is too old", () => {
        const { taps, button, tap } = page();
        tap();
        expect(takeEarlyTap(button, taps, Date.now() + EARLY_TAP_MS + 1)).toBe(false);
    });

    it("ignores other taps, sold-out buttons and pages without the script", () => {
        const { taps, button, tap } = page();
        tap(null);
        (button as { disabled: boolean }).disabled = true;
        tap();
        expect(taps.waiting.size).toBe(0);
        expect(takeEarlyTap(button, undefined)).toBe(false);
    });

    it("holds back a form's send button every time, and leaves it alone once it works", () => {
        const { taps, tap } = page();
        const send = { disabled: false, type: "submit", form: {}, getAttribute: () => "" } as unknown as HTMLButtonElement;
        const held = vi.fn();
        tap(send, held);
        tap(send, held);
        expect(held).toHaveBeenCalledTimes(2);
        expect(takeEarlyTap(send, taps)).toBe(true);
        tap(send, held);
        expect(held).toHaveBeenCalledTimes(2);
    });

    it("keeps only the last of the choices that share a name", () => {
        const { taps, tap } = page();
        const choice = (name: string) => ({ disabled: false, getAttribute: () => name }) as unknown as HTMLButtonElement;
        const [small, large, red] = [choice("size"), choice("size"), choice("color")];
        [small, red, large].forEach((b) => tap(b));
        expect([small, large, red].map((b) => takeEarlyTap(b, taps))).toEqual([false, true, true]);
        [large, small].forEach((b) => tap(b));
        expect(taps.waiting.size).toBe(0);
    });
});
