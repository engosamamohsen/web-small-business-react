import { describe, expect, it, vi } from "vitest";

// A placed guest order sends one purchase event: the order's number, total and currency, nothing the customer typed.
vi.mock("@/client", () => ({
    $api: { post: vi.fn(async () => ({ data: { status: "success", order: { id: 77, total: 240, full_name: "Omar", phone: "01012345678" } } })) },
}));
vi.mock("@/lib/visitors/source", () => ({ orderSource: () => ({}) }));
const trackPurchase = vi.fn();
vi.mock("@/lib/visitors/stats", () => ({ trackPurchase: (o: unknown) => trackPurchase(o) }));

describe("a placed guest order", () => {
    it("is reported once, from the order the store saved", async () => {
        const { submitGuestOrder } = await import("@/lib/guest-order");
        await submitGuestOrder({ items: [], payment_method: 1, order_type: "takeaway", full_name: "Omar", full_address: "", phone: "01012345678", notes: "" } as any);
        expect(trackPurchase).toHaveBeenCalledTimes(1);
        expect(trackPurchase.mock.calls[0][0]).toMatchObject({ id: 77, total: 240 });
    });
});
