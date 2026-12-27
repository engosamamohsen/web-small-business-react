import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { installMenuHere, MENU_WAIT_MS } from "./menu-here";
import { startProgress } from "@/lib/nav-progress";

const attributes = () => {
    const set = new Set<string>();
    return { setAttribute: (n: string) => set.add(n), removeAttribute: (n: string) => set.delete(n), hasAttribute: (n: string) => set.has(n) };
};

/** The tab on a page without the panel; draw() puts the panel on it. */
function page(load: () => Promise<() => void>) {
    const on: Record<string, (e: unknown) => unknown> = {};
    const tab = { ...attributes(), href: "https://shop.example.com/#categories", addEventListener: (n: string, fn: (e: unknown) => unknown) => (on[n] = fn) };
    let panel = false;
    const opened = vi.fn();
    vi.stubGlobal("document", {
        documentElement: attributes(),
        getElementById: () => (panel ? {} : null),
        querySelectorAll: () => (tab.hasAttribute("data-going-tab") ? [tab] : []),
    });
    vi.stubGlobal("window", { dispatchEvent: opened });
    const loader = vi.fn(load);
    const go = vi.fn();
    installMenuHere(tab as unknown as HTMLAnchorElement, loader, go);
    const tap = (extra = {}) => {
        const e = { preventDefault: vi.fn(), ...extra };
        return { e, done: on.click(e) };
    };
    return { tap, down: () => on.pointerdown({}), draw: () => void (panel = true), tab, opened, loader, go };
}

describe("the menu tab on a page without the menu panel", () => {
    beforeEach(() => void vi.useFakeTimers());
    afterEach(() => {
        vi.useRealTimers();
        vi.unstubAllGlobals();
    });

    it("opens the panel over the page, once, however many times it was tapped", async () => {
        const p = page(async () => () => p.draw());
        p.down();
        const first = p.tap();
        p.tap();
        await first.done;
        expect(first.e.preventDefault).toHaveBeenCalled();
        expect(p.loader).toHaveBeenCalledTimes(1);
        expect(p.opened).toHaveBeenCalledTimes(1);
        expect(p.go).not.toHaveBeenCalled();
        expect(p.tab.hasAttribute("data-going-tab")).toBe(false);
    });

    it("leaves later taps to the panel already on the page, and Ctrl+click to the browser", async () => {
        const p = page(async () => () => p.draw());
        expect(p.tap({ ctrlKey: true }).e.preventDefault).not.toHaveBeenCalled();
        await p.tap().done;
        expect(p.tap().e.preventDefault).not.toHaveBeenCalled();
    });

    it("opens the home page when the menu can't be loaded or takes too long", async () => {
        const broken = page(() => Promise.reject(new Error("no signal")));
        await broken.tap().done;
        expect(broken.go).toHaveBeenCalledWith("https://shop.example.com/#categories");

        const slow = page(() => new Promise(() => {}));
        const { done } = slow.tap();
        await vi.advanceTimersByTimeAsync(MENU_WAIT_MS);
        await done;
        expect(slow.go).toHaveBeenCalledTimes(1);
    });

    it("does not cover the page when another link was tapped meanwhile", async () => {
        const p = page(async () => () => p.draw());
        const { done } = p.tap();
        startProgress("https://shop.example.com/reviews");
        await done;
        expect(p.opened).not.toHaveBeenCalled();
        expect(p.go).not.toHaveBeenCalled();
    });
});
