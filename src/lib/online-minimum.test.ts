import { describe, expect, it } from "vitest";
import { minimumDue, minimumFrom, money } from "./online-minimum";
import { isTrackToken, trackedHeadline, type TrackedOrder } from "./order-tracking";
import { paymentStep } from "./guest-order";

const setting = (over = {}) => ({ enabled: true, minimum: { type: "fixed", amount: 50, hint: { ar: "تلميح" }, ...over } });

describe("minimumFrom", () => {
    it("is off unless online payment and the minimum are both on", () => {
        expect(minimumFrom(null)).toBeNull();
        expect(minimumFrom({ enabled: true })).toBeNull();
        expect(minimumFrom({ enabled: true, minimum: null })).toBeNull();
        expect(minimumFrom({ ...setting(), enabled: false })).toBeNull();
        expect(minimumFrom(setting({ type: "other" }))).toBeNull();
        expect(minimumFrom(setting())).toEqual({ type: "fixed", amount: 50, hint: "تلميح" });
    });
});

describe("minimumDue", () => {
    const fixed = minimumFrom(setting());
    const shipping = minimumFrom(setting({ type: "shipping", amount: 40 }));
    it("matches the server's rule", () => {
        expect(minimumDue(null, 400, 60)).toBe(0);
        expect(minimumDue(fixed, 400, 60)).toBe(50);
        expect(minimumDue(fixed, 30)).toBe(30);
        expect(minimumDue(fixed, 0)).toBe(0);
        expect(minimumDue(shipping, 400, 60)).toBe(60);
        expect(minimumDue(shipping, 400)).toBe(40);
    });
    it("words amounts without empty decimals", () => {
        expect([money(50), money(49.5)]).toEqual(["50", "49.50"]);
    });
});

describe("paymentStep", () => {
    it("goes to the payment page, else the order's page, else nowhere", () => {
        expect(paymentStep({ redirect: true, payment_url: "https://pay.test/1", track_url: "https://s.test/track/a" })).toBe("https://pay.test/1");
        expect(paymentStep({ redirect: false, track_url: "https://s.test/track/a" })).toBe("https://s.test/track/a");
        expect(paymentStep({ status: "success", order: { id: 1 } })).toBeNull();
        expect(paymentStep({ redirect: true, payment_url: "javascript:alert(1)" })).toBeNull();
        expect(paymentStep(null)).toBeNull();
    });
});

describe("tracking page", () => {
    const order = (over: Partial<TrackedOrder>) => ({ status_id: 1, status: "بانتظار الموافقة", can_pay_online: false, is_minimum: true, online_paid: 0, ...over }) as TrackedOrder;
    it("accepts only order tokens", () => {
        expect(isTrackToken("Ab12Cd34Ef56")).toBe(true);
        for (const bad of [undefined, "", "short", "Ab12Cd34Ef5/", "Ab12Cd34Ef567"]) expect(isTrackToken(bad)).toBe(false);
    });
    it("says what matters first", () => {
        expect(trackedHeadline(order({ status_id: 2, can_pay_online: true })).tone).toBe("wait");
        expect(trackedHeadline(order({ online_paid: 50 })).text).toContain("تم الدفع");
        expect(trackedHeadline(order({ status_id: 6, online_paid: 50 })).tone).toBe("bad");
        expect(trackedHeadline(order({ status_id: 4, status: "جاري التوصيل", online_paid: 50 })).text).toBe("جاري التوصيل");
    });
});
