// The shop's side of its standard events (docs/marketing-events.md). Does nothing in a store without tracking tags.
// On a page with tags the event goes out at once (window.ctTrack, events.client.js). The cart and checkout carry no
// tags, so their events wait in this tab for the next page that does.

export type ShopEventName = "view_item" | "add_to_cart" | "remove_from_cart" | "begin_checkout" | "whatsapp_order_initiated" | "purchase";
/** Nothing about the customer belongs here: no notes, names, phones, addresses or order numbers. */
export type ShopEventItem = { id: unknown; name?: unknown; price?: unknown; qty?: unknown };

const QUEUE = "ct_events";
const CHECKOUT = "ct_checkout";
const WHATSAPP = "ct_whatsapp";
/** WhatsApp orders the store has not accepted yet: opaque keys, read by events.client.js (same name there). */
const WAITING = "ct_waiting";
export const ORDER_RECEIVED_PATH = "/order-received";
/** After a WhatsApp order whose message still has to be sent by the customer. */
export const ORDER_READY_PATH = "/order-ready";
/** After a WhatsApp order the store already has complete, with name and address (Plus): waiting to be accepted. */
export const ORDER_SAVED_PATH = "/order-saved";

type ShopWindow = Window & { __CT_STORE__?: { marketing?: boolean }; ctTrack?: (event: object) => void };
const shop = () => (typeof window === "undefined" ? undefined : (window as ShopWindow));
const marketingOn = () => Boolean(shop()?.__CT_STORE__?.marketing);

const eventId = () => {
    try {
        return crypto.randomUUID();
    } catch {
        return `${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 12)}`; // not a secure (https) page
    }
};

/** Returns false when the event could not be handed over; marketing never stops an order. */
function emit(event: { name: ShopEventName; items?: ShopEventItem[]; value?: number }): boolean {
    const w = shop();
    if (!w || !marketingOn()) return false;
    const full = { ...event, id: eventId(), at: Date.now() };
    try {
        if (w.ctTrack) w.ctTrack(full);
        else w.sessionStorage.setItem(QUEUE, JSON.stringify([...JSON.parse(w.sessionStorage.getItem(QUEUE) ?? "[]"), full].slice(-20)));
        return true;
    } catch {
        return false;
    }
}

export function trackShop(name: Exclude<ShopEventName, "purchase">, items: ShopEventItem[]): void {
    emit({ name, items: items.map((i) => ({ id: i.id, name: i.name, price: i.price, qty: i.qty })) });
}

type CartLine = { product_id?: unknown; product_name?: unknown; unit_price?: unknown; qty?: unknown };

/** "Begin checkout", once for the same cart in this tab: a reload or a second press of the button adds nothing. */
export const trackCheckout = (cart: CartLine[]): void => oncePerCart(CHECKOUT, "begin_checkout", cart);

/** "WhatsApp Order Initiated": the customer pressed the WhatsApp order button. Not a sale. Once for the same cart. */
export const trackWhatsAppStart = (cart: CartLine[]): void => oncePerCart(WHATSAPP, "whatsapp_order_initiated", cart);

function oncePerCart(mark: string, name: "begin_checkout" | "whatsapp_order_initiated", cart: CartLine[]): void {
    if (!marketingOn() || !cart.length) return;
    const key = cart.map((i) => `${i.product_id}x${i.qty}:${i.unit_price}`).join();
    try {
        if (window.sessionStorage.getItem(mark) === key) return;
        window.sessionStorage.setItem(mark, key);
    } catch {
        return;
    }
    trackShop(name, cart.map((i) => ({ id: i.product_id, name: i.product_name, price: i.unit_price, qty: i.qty })));
}

// Orders already recorded by this page. Only in memory: tags could read an order number left in the browser's storage.
// The "order received" page replaces the cart in the history and sends the event once, so Reload and Back add nothing.
const recorded = new Set<string>();

/**
 * Records the purchase of a website order (never of a WhatsApp order: awaitConfirmation below). Call it only with the order the store's server answered with: without its number nothing is
 * recorded. The event holds the total, the currency and a random number, never the order number. Returns whether the
 * customer should go on to the "order received" page (only there are tags, so only there it can be sent).
 */
export function confirmPurchase(serverOrderId: unknown, total: unknown): boolean {
    const id = String(serverOrderId ?? "").trim();
    const value = Number(total);
    if (!id || !Number.isFinite(value) || !marketingOn()) return false;
    if (recorded.has(id)) return true;
    if (!emit({ name: "purchase", value })) return false;
    recorded.add(id);
    checkoutEnded();
    return true;
}

/**
 * A WhatsApp order is a sale only after the store accepted it in CashierThru. Keeps the order's opaque key (it opens
 * nothing and names nobody); pages with tags ask the server with it and send the purchase once (events.client.js).
 * Returns whether the store has tags, so whether the customer should go on to a page that can send the waiting events.
 */
export function awaitConfirmation(key: unknown): boolean {
    if (!marketingOn()) return false;
    if (typeof key === "string" && key && key.length <= 600) {
        try {
            const list = JSON.parse(window.localStorage.getItem(WAITING) ?? "[]");
            window.localStorage.setItem(WAITING, JSON.stringify([...(Array.isArray(list) ? list : []), { k: key, at: Date.now() }].slice(-5)));
        } catch {
            // storage is off: this sale is not counted
        }
    }
    return true;
}

/** The order left the cart (saved or only sent on WhatsApp): the same products again are a new checkout. */
export function checkoutEnded(): void {
    try {
        window.sessionStorage.removeItem(CHECKOUT);
        window.sessionStorage.removeItem(WHATSAPP);
    } catch {
        // storage is off
    }
}

/**
 * Replaces the cart or checkout in the history, so Back does not return to an order that was already sent.
 * `first`: a request that leaving the page would cut off; waited for at most one second.
 */
export async function openOrderReceived(first?: Promise<unknown>, path = ORDER_RECEIVED_PATH): Promise<void> {
    if (first) await Promise.race([first.catch(() => {}), new Promise((done) => setTimeout(done, 1000))]);
    window.location.replace(path);
}
