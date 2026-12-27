import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { openMenu } from "./menu-events";

describe("opening the menu panel", () => {
    let open = false;
    const asked = vi.fn();
    beforeEach(() => {
        vi.useFakeTimers();
        open = false;
        asked.mockReset();
        vi.stubGlobal("document", { getElementById: () => ({ hasAttribute: () => open }) });
        vi.stubGlobal("window", { dispatchEvent: asked });
    });
    afterEach(() => {
        vi.useRealTimers();
        vi.unstubAllGlobals();
    });

    it("asks once when the panel works", async () => {
        asked.mockImplementation(() => (open = true));
        const done = openMenu();
        await vi.advanceTimersByTimeAsync(50);
        await done;
        expect(asked).toHaveBeenCalledTimes(1);
    });

    it("keeps asking until the panel's code arrives", async () => {
        const done = openMenu();
        await vi.advanceTimersByTimeAsync(900);
        asked.mockImplementation(() => (open = true));
        await vi.advanceTimersByTimeAsync(100);
        await done;
        expect(open).toBe(true);
    });

    it("gives up in the end", async () => {
        const done = openMenu(200);
        await vi.advanceTimersByTimeAsync(400);
        await done;
        expect(open).toBe(false);
        expect(vi.getTimerCount()).toBe(0);
    });
});
