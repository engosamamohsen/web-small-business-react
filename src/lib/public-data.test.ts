import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

const fetchHook = vi.fn();
vi.mock("@/hooks/fetch-hook", () => ({ fetchHook: (...args: unknown[]) => fetchHook(...args) }));

import { publicData } from "./public-data";
import { forgetTenant } from "./store-status";

const A = "https://admin-a.cashierthru.com/api/";
const B = "https://admin-b.cashierthru.com/api/";
const answer = (data: unknown, ok = true) => ({ ok, status: ok ? 200 : 500, data });

beforeEach(() => {
    vi.useFakeTimers();
    fetchHook.mockReset();
    forgetTenant(A);
    forgetTenant(B);
});
afterEach(() => vi.useRealTimers());

describe("a store's public lists on the server", () => {
    it("asks once for visitors who arrive together or soon after", async () => {
        fetchHook.mockResolvedValue(answer("one"));
        await Promise.all([publicData(A, "v1/banner"), publicData(A, "v1/banner")]);
        vi.advanceTimersByTime(14_000);
        expect((await publicData(A, "v1/banner")).data).toBe("one");
        expect(fetchHook).toHaveBeenCalledTimes(1);
    });

    it("never answers one store with another's list, and sends no token", async () => {
        fetchHook.mockImplementation(async ({ baseUrl }: { baseUrl: string }) => answer(baseUrl));
        expect((await publicData(A, "v1/banner")).data).toBe(A);
        expect((await publicData(B, "v1/banner")).data).toBe(B);
        expect((await publicData(A, "v1/banner")).data).toBe(A);
        for (const [call] of fetchHook.mock.calls) expect(call).not.toHaveProperty("token");
    });

    it("never keeps anything a visitor owns: cart, orders, sign-in, bookings, wishlist", async () => {
        fetchHook.mockImplementation(async () => answer(Math.random()));
        const own = ["v1/basket", "v1/orders", "v1/order/5", "v1/profile", "v1/product/wishlist", "v1/product-details?id=1", "v1/booking/abc", "v1/setting-profile", "v1/banner/../basket"];
        for (const url of own) {
            const [first, second] = [await publicData(A, url), await publicData(A, url)];
            expect(second.data, url).not.toBe(first.data);
        }
        expect(fetchHook).toHaveBeenCalledTimes(own.length * 2);
    });

    it("refreshes in the background after 15 s and never serves anything older than 30 s", async () => {
        fetchHook.mockResolvedValueOnce(answer("old")).mockResolvedValue(answer("new"));
        await publicData(A, "v1/banner");
        vi.advanceTimersByTime(16_000);
        expect((await publicData(A, "v1/banner")).data).toBe("old");
        await vi.advanceTimersByTimeAsync(1);
        expect((await publicData(A, "v1/banner")).data).toBe("new");

        fetchHook.mockResolvedValue(answer("newest"));
        vi.advanceTimersByTime(31_000);
        expect((await publicData(A, "v1/banner")).data).toBe("newest");
    });

    it("does not keep a failure", async () => {
        fetchHook.mockResolvedValueOnce(answer(null, false)).mockResolvedValue(answer("back"));
        expect((await publicData(A, "v1/banner")).ok).toBe(false);
        expect((await publicData(A, "v1/banner")).data).toBe("back");
    });

    it("drops a store that is gone, also an answer still on its way", async () => {
        let arrive = (_: unknown) => {};
        fetchHook.mockReturnValueOnce(new Promise((resolve) => (arrive = resolve))).mockResolvedValue(answer("again"));
        const first = publicData(A, "v1/banner");
        forgetTenant(A);
        arrive(answer("late"));
        expect((await first).data).toBe("late");
        expect((await publicData(A, "v1/banner")).data).toBe("again");
    });
});
