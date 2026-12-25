import { beforeEach, describe, expect, it, vi } from "vitest";

// Purchases (lib/visitors/online-purchase.ts): one per order, never before the money is confirmed when it must be paid
// online first, and at once for an order with nothing to pay online (cash on delivery).
const TOKEN = "Ab3dEf6hIj9K";
const TRACK = `https://shop.cashierthru.com/track/${TOKEN}`;
let answer: any;
let server: { data: any } | Error;
const post = vi.fn(async (url: string, body?: any): Promise<any> => {
    if (url === "v1/basket/guest-buy") return { data: answer };
    if (body?.done) return { data: { state: "done", purchase: null } };
    if (server instanceof Error) throw server;
    return server;
});
vi.mock("@/client", () => ({ $api: { post: (url: string, body?: any) => post(url, body) } }));
vi.mock("@/lib/visitors/source", () => ({ orderSource: () => ({}) }));
let measured = true;
const trackPurchase = vi.fn((_order: unknown, _sent?: () => void) => true);
vi.mock("@/lib/visitors/stats", () => ({ trackPurchase: (o: unknown, s?: () => void) => trackPurchase(o, s), canMeasure: () => measured }));
vi.mock("./stats", () => ({ trackPurchase: (o: unknown, s?: () => void) => trackPurchase(o, s), canMeasure: () => measured }));

const box: Record<string, string> = {};
vi.stubGlobal("localStorage", { getItem: (k: string) => box[k] ?? null, setItem: (k: string, v: string) => { box[k] = v; }, removeItem: (k: string) => { delete box[k]; } });

const order = { id: 77, total: 550, full_name: "Omar", phone: "01012345678" };
const cart = { items: [], payment_method: 1, order_type: "takeaway", full_name: "Omar", full_address: "", phone: "01012345678", notes: "" } as any;
const place = async () => (await import("@/lib/guest-order")).submitGuestOrder(cart);
const waiting = async () => (await import("./online-purchase")).waitingPurchases().map((w) => w.token);
const claims = () => post.mock.calls.filter(([url]) => String(url).includes("/purchase"));

beforeEach(() => {
    vi.resetModules();
    post.mockClear();
    trackPurchase.mockClear();
    for (const k of Object.keys(box)) delete box[k];
    measured = true;
    answer = { status: "success", order, redirect: false };
    server = { data: { state: "waiting", purchase: null } };
});

describe("cash on delivery (nothing to pay online first)", () => {
    it("is one purchase when placed, as before, and the server is not asked", async () => {
        await place();
        expect(trackPurchase).toHaveBeenCalledTimes(1);
        expect(trackPurchase.mock.calls[0][0]).toMatchObject({ id: 77, total: 550 });
        expect(claims()).toEqual([]);
        expect(await waiting()).toEqual([]);
    });
});

describe("an order that must be paid online first", () => {
    beforeEach(() => { answer = { status: "success", order, redirect: true, payment_url: "https://pay.example/x", track_url: TRACK }; });

    it("is no purchase when placed, also when the payment page couldn't be opened", async () => {
        await place();
        answer = { status: "success", order, redirect: false, track_url: TRACK };
        await place();
        expect(trackPurchase).not.toHaveBeenCalled();
        expect(await waiting()).toEqual([TOKEN]);
    });

    it("is no purchase while pending or failed, and is asked about again later", async () => {
        await place();
        const m = await import("./online-purchase");
        await m.sendPaidPurchase(TOKEN);
        await m.sendPaidPurchase(TOKEN);
        expect(claims()).toHaveLength(2);
        expect(trackPurchase).not.toHaveBeenCalled();
        expect(await waiting()).toEqual([TOKEN]);
    });

    it("is one purchase of the full order value once the server confirms it, however often the page asks", async () => {
        await place();
        server = { data: { state: "due", purchase: { id: 77, total: 550, currency: "EGP" } } };
        const m = await import("./online-purchase");
        await Promise.all([m.sendPaidPurchase(TOKEN), m.sendPaidPurchase(TOKEN)]);
        await m.sendPaidPurchase(TOKEN);
        expect(trackPurchase).toHaveBeenCalledTimes(1);
        expect(trackPurchase.mock.calls[0][0]).toEqual({ id: 77, total: 550, currency: "EGP" });

        // Google's tag ran: the server is told, and this browser forgets the order
        expect(await waiting()).toEqual([TOKEN]);
        trackPurchase.mock.calls[0][1]!();
        expect(post).toHaveBeenLastCalledWith(`v1/orders/track/${TOKEN}/purchase`, { done: 1 });
        expect(await waiting()).toEqual([]);
    });

    it("is sent on the next visit when the customer never came back; one already sent or cancelled is dropped", async () => {
        await place();
        server = { data: { state: "due", purchase: { id: 77, total: 550, currency: "EGP" } } };
        vi.resetModules();
        await (await import("./online-purchase")).sendPaidPurchases("/");
        expect(trackPurchase).toHaveBeenCalledTimes(1);

        server = { data: { state: "done", purchase: null } };
        vi.resetModules();
        await (await import("./online-purchase")).sendPaidPurchases("/");
        expect(trackPurchase).toHaveBeenCalledTimes(1);
        expect(await waiting()).toEqual([]);
    });

    it("a failed request sends nothing and is tried again; damaged storage does not break the shop", async () => {
        await place();
        server = new Error("offline");
        const m = await import("./online-purchase");
        await m.sendPaidPurchase(TOKEN);
        expect(trackPurchase).not.toHaveBeenCalled();
        expect(await waiting()).toEqual([TOKEN]);
        box.ct_waiting_purchases = "{broken";
        await expect(m.sendPaidPurchases("/")).resolves.toBeUndefined();
    });

    it("a visitor who refused, or a store that is off, saves and asks nothing", async () => {
        measured = false;
        await place();
        await (await import("./online-purchase")).sendPaidPurchase(TOKEN);
        expect(box).toEqual({});
        expect(claims()).toEqual([]);
        expect(trackPurchase).not.toHaveBeenCalled();
    });

    it("an old entry is dropped after a week", async () => {
        box.ct_waiting_purchases = JSON.stringify([{ token: TOKEN, at: Date.now() - 8 * 86400000 }, { token: "bad" }]);
        expect(await waiting()).toEqual([]);
    });
});
