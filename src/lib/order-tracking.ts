// A store order's public page (/track/<token>): the page a customer comes back to after paying online, and the link in
// the order's WhatsApp message. The token is the key to the order; the API sends no phone and no address.
import { $api } from "@/client";

export interface TrackedOrder {
    order_no: string;
    first_name: string | null;
    status_id: number;
    status: string;
    items: { name: string | null; qty: number; total: number }[];
    sub_total: number;
    shipping: number;
    tax: number;
    total: number;
    is_paid: boolean;
    payment: { status: "pending" | "paid" | "failed" | "expired" | string; label: string } | null;
    can_pay_online: boolean;
    /** What the next payment is for: the minimum, or the whole order. */
    pay_now: number;
    is_minimum: boolean;
    online_paid: number;
    amount_to_collect: number;
    refund_hint: string | null;
    refund: { amount: number; due_at: string | null; returned: boolean } | null;
}

export const isTrackToken = (value: unknown): value is string => typeof value === "string" && /^[A-Za-z0-9]{12}$/.test(value);

/** `check`: ask the payment company again first, so the page shows the real result. */
export async function getTrackedOrder(token: string, check = false): Promise<TrackedOrder> {
    const { data } = await $api.get(`v1/orders/track/${token}`, { params: { lang: "ar", ...(check ? { check: 1 } : {}) } });
    return data.data as TrackedOrder;
}

/** Open the payment page again; returns its address. */
export async function payTrackedOrder(token: string): Promise<string> {
    const { data } = await $api.post(`v1/orders/track/${token}/pay`, { lang: "ar" });
    return data.payment_url as string;
}

/** What the page says first, from the order as it is now. */
export function trackedHeadline(order: TrackedOrder): { tone: "good" | "wait" | "bad"; text: string } {
    if (order.status_id === 6) return { tone: "bad", text: "تم إلغاء الطلب" };
    if (order.can_pay_online) {
        return { tone: "wait", text: order.is_minimum ? "طلبك محفوظ وينتظر دفع مبلغ التأكيد" : "طلبك محفوظ وينتظر الدفع" };
    }
    if (order.online_paid > 0 && order.status_id < 4) return { tone: "good", text: "تم الدفع ووصل طلبك للمتجر" };
    return { tone: order.status_id === 2 ? "wait" : "good", text: order.status };
}
