// ─── Plus-plan guest order (basket/guest-buy) ────────────────────────────────
//
// Plus-tier stores replace the WhatsApp checkout with a real server order. The
// cart (local for BASIC store mode) is sent directly to the basket/guest-buy
// endpoint together with the customer's name / address / phone and the chosen
// payment method — no authentication / account required (it's a guest order).
//
// Request shape (mirrors the backend contract):
//   {
//     items: [{ note, product_id, quantity, variations?: [{ main_variation_id, choices:[id] }] }],
//     payment_method: 1 | 2,   // 1 = cash on delivery, 2 = online
//     order_type: "delivery" | "takeaway",
//     full_name, full_address, phone, notes
//   }

import { $api } from "@/client";
import type { CartItemType } from "@/types/types";
import { orderSource } from "@/lib/visitors/source";
import { orderPlaced } from "@/lib/visitors/online-purchase";

/** 1 = cash on delivery, 2 = online payment. */
export type GuestPaymentMethod = 1 | 2;

/**
 * How the order is fulfilled. Plus stores collect a delivery address →
 * `"delivery"`; Basic stores have no address form → `"takeaway"`.
 */
export type GuestOrderType = "delivery" | "takeaway";

export interface GuestOrderVariation {
    main_variation_id: number;
    choices: number[];
}

export interface GuestOrderItem {
    note: string;
    product_id: number;
    quantity: number;
    variations?: GuestOrderVariation[];
}

export interface GuestOrderPayload {
    items: GuestOrderItem[];
    payment_method: GuestPaymentMethod;
    order_type: GuestOrderType;
    full_name: string;
    full_address: string;
    phone: string;
    notes: string;
    /** "whatsapp": the order is sent as a WhatsApp message; the store accepts it once it arrives. */
    channel?: "whatsapp";
}

/**
 * Map cart items (local or basket-API shape) to the `items` array guest-buy
 * expects. The cart's rich variation shape
 * (`{ main_variation_id, main_variation_name, choices: [{ id, name, price }] }`)
 * is normalized back to the API's `{ main_variation_id, choices: [id] }` — the
 * same normalization the basket/add path uses (see hooks/cart/cart.ts).
 */
export function buildGuestOrderItems(items: CartItemType[]): GuestOrderItem[] {
    return items.map((item) => {
        const entry: GuestOrderItem = {
            note: item.product_note ?? "",
            product_id: Number(item.product_id),
            quantity: Number(item.qty) || 1,
        };

        const variations = (item.variations ?? [])
            .filter((variation) => variation?.choices?.length)
            .map((variation) => ({
                main_variation_id: Number(variation.main_variation_id),
                choices: variation.choices.map((choice) =>
                    choice && typeof choice === "object"
                        ? Number(choice.id)
                        : Number(choice),
                ),
            }));

        if (variations.length) entry.variations = variations;
        return entry;
    });
}

/**
 * POST the guest order. Returns the parsed response body (the backend may
 * include a payment URL for online orders). Throws on network / API error so
 * the caller can surface a message and keep the cart intact.
 */
export async function submitGuestOrder(payload: GuestOrderPayload) {
    const { data } = await $api.post("v1/basket/guest-buy", { ...payload, ...orderSource() });
    orderPlaced(data?.order, paymentStep(data), data?.track_url);
    return data;
}

/** What the cashier received from a table (docs/table-qr.md). */
export interface PlacedTableOrder {
    table: string;
    number: number | string | null;
    total: number;
}

/**
 * Send the cart to the cashier for a scanned table. `ref` is one per order: the same order sent again is not a second
 * one. Throws on network / API error; the cart stays.
 */
export async function submitTableOrder(code: string, ref: string, items: CartItemType[], name: string, notes: string): Promise<PlacedTableOrder> {
    const { data } = await $api.post(`v1/table-qr/${code}/order`, {
        items: buildGuestOrderItems(items),
        full_name: name,
        notes,
        client_ref: ref,
        ...orderSource(),
    });
    orderPlaced(data?.order, null, null);
    return { table: String(data?.table ?? ""), number: data?.order?.order_number ?? null, total: Number(data?.order?.total) || 0 };
}

/** A random id for submitTableOrder (crypto.randomUUID is missing on older phones). */
export function orderRef(): string {
    const b = crypto.getRandomValues(new Uint8Array(16));
    b[6] = (b[6] & 15) | 64;
    b[8] = (b[8] & 63) | 128;
    const hex = Array.from(b, (x) => x.toString(16).padStart(2, "0")).join("");
    return hex.replace(/^(.{8})(.{4})(.{4})(.{4})(.{12})$/, "$1-$2-$3-$4-$5");
}

/**
 * Where to send the customer when the order must be paid online first: the payment page, or the order's own page when
 * the payment page couldn't be opened. Null when nothing is due (the order went through as usual).
 */
export function paymentStep(response: unknown): string | null {
    const body = response as { redirect?: unknown; track_url?: unknown } | null | undefined;
    if (body?.redirect === true) {
        const url = extractPaymentUrl(response);
        if (url) return url;
    }
    return typeof body?.track_url === "string" && /^https?:\/\//i.test(body.track_url) ? body.track_url : null;
}

/** Products in the cart that can't be ordered now, and the store's message about them. */
export interface CartStockCheck {
    unavailableIds: number[];
    message: string | null;
}

/**
 * Ask the store which cart products can't be ordered right now (products made from
 * a recipe stop when one of their items runs out). Throws on network / API error;
 * callers treat that as "unknown" and let the order endpoint decide.
 */
export async function checkCartStock(items: CartItemType[]): Promise<CartStockCheck> {
    const { data } = await $api.post("v1/basket/check-stock", {
        items: buildGuestOrderItems(items).map(({ product_id, quantity }) => ({ product_id, quantity })),
    });
    return {
        unavailableIds: (data?.unavailable_product_ids ?? []).map(Number),
        message: data?.message ?? null,
    };
}

/** The 422 a guest order gets when a product can't be made now, else null. */
export function stockRefusal(error: any): CartStockCheck | null {
    const body = error?.response?.data;
    if (error?.response?.status !== 422 || !Array.isArray(body?.unavailable_product_ids)) return null;
    return { unavailableIds: body.unavailable_product_ids.map(Number), message: body.message ?? null };
}

/** The store's answer when an order arrives outside its opening hours. */
export interface ClosedRefusal {
    code: "store_closed" | "last_orders_closed";
    message: string | null;
    nextOpenAt: string | null;
    closesAt: string | null;
}

/**
 * The 422 an order gets outside opening hours (basket/guest-buy, basket/buy,
 * basket/whatsapp-order), else null. Final: the order must stop there — no WhatsApp
 * text, no image share — and the cart stays as it is.
 */
export function closedRefusal(error: any): ClosedRefusal | null {
    const body = error?.response?.data;
    const code = body?.error_code;
    if (error?.response?.status !== 422 || (code !== "store_closed" && code !== "last_orders_closed")) return null;
    return {
        code,
        message: typeof body.message === "string" && body.message ? body.message : null,
        nextOpenAt: body.next_open_at ?? null,
        closesAt: body.closes_at ?? null,
    };
}

/**
 * Best-effort extraction of a gateway redirect URL from the guest-buy response
 * (online payment). The exact field name isn't part of a stable contract yet,
 * so we check the common shapes and return the first usable absolute URL.
 */
export function extractPaymentUrl(response: unknown): string | null {
    if (!response || typeof response !== "object") return null;
    const root = response as Record<string, any>;
    const candidates = [
        root.payment_url,
        root.url,
        root.redirect_url,
        root.invoice_url,
        root.data?.payment_url,
        root.data?.url,
        root.data?.redirect_url,
        root.data?.invoice_url,
    ];
    for (const value of candidates) {
        if (typeof value === "string" && /^https?:\/\//i.test(value)) {
            return value;
        }
    }
    return null;
}
