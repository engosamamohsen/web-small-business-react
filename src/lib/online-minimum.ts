// The minimum a customer pays online to place an order (dashboard → Online payments, setting-profile
// `online_payment.minimum`). It is part of the order's total: the rest is collected on delivery. The server works the
// amount out again for every order (Laravel App\\Support\\Payments\\OnlineMinimum); this only shows it before ordering.

export interface OnlineMinimum {
    /** "fixed": the same amount for every order; "shipping": the order's delivery fee, `amount` when it has none. */
    type: "fixed" | "shipping";
    amount: number;
    /** When the money comes back and when it does not. */
    hint: string;
}

/** The setting from the API, or null when it is off or not usable. */
export function minimumFrom(onlinePayment: unknown): OnlineMinimum | null {
    const payment = onlinePayment as { enabled?: unknown; minimum?: unknown } | null | undefined;
    const raw = payment?.enabled ? (payment.minimum as { type?: unknown; amount?: unknown; hint?: { ar?: unknown } } | null | undefined) : null;
    if (!raw || (raw.type !== "fixed" && raw.type !== "shipping")) return null;
    const amount = Number(raw.amount);
    return {
        type: raw.type,
        amount: Number.isFinite(amount) && amount > 0 ? amount : 0,
        hint: typeof raw.hint?.ar === "string" ? raw.hint.ar : "",
    };
}

/** What this order pays online now (0 = nothing). Never more than its total. */
export function minimumDue(minimum: OnlineMinimum | null, total: number, shipping = 0): number {
    if (!minimum || !(total > 0)) return 0;
    const amount = minimum.type === "shipping" && shipping > 0 ? shipping : minimum.amount;
    return Math.round(Math.min(Math.max(0, amount), total) * 100) / 100;
}

/** This store's setting in the browser, printed by Layout.astro. */
export function storeMinimum(): OnlineMinimum | null {
    if (typeof window === "undefined") return null;
    return (window as unknown as { __CT_STORE__?: { onlineMinimum?: OnlineMinimum } }).__CT_STORE__?.onlineMinimum ?? null;
}

/** "50" or "49.50" */
export const money = (n: number) => (Number.isInteger(n) ? String(n) : n.toFixed(2));
