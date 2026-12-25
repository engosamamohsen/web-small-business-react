// The Google purchase of an order that must be paid online first (all of it, or the store's minimum).
//
// Placing such an order, or coming back from the payment page, proves nothing: the server is asked
// (POST orders/track/<token>/purchase) and answers "due" only once the payment company confirmed the money, to one
// browser at a time, with the order's full value. After Google's tag ran we answer done=1 and nobody gets it again.
// A customer who never comes back to the order's page (a Fawry code paid later, a closed tab) is asked about on their
// next visit in the same browser. An order with nothing to pay online first (cash on delivery) is sent when placed.
import { $api } from "@/client";
import { canMeasure, trackPurchase } from "./stats";

/** Orders of this browser still waiting for their money: the order page's token and when it was placed. */
export const WAITING_KEY = "ct_waiting_purchases";
/** The payment company's code lives a day and the server gives up after 26 hours; a few days cover the next visit. */
const KEEP_MS = 7 * 24 * 60 * 60 * 1000;
const MAX = 10;

interface Waiting {
    token: string;
    at: number;
}

const isToken = (v: unknown): v is string => typeof v === "string" && /^[A-Za-z0-9]{12}$/.test(v);

export function waitingPurchases(now = Date.now()): Waiting[] {
    try {
        const saved = JSON.parse(localStorage.getItem(WAITING_KEY) || "[]");
        return Array.isArray(saved) ? saved.filter((w) => isToken(w?.token) && now - Number(w?.at) < KEEP_MS).slice(-MAX) : [];
    } catch {
        return [];
    }
}

function save(list: Waiting[]): void {
    try {
        if (list.length) localStorage.setItem(WAITING_KEY, JSON.stringify(list));
        else localStorage.removeItem(WAITING_KEY);
    } catch {
        // storage is off
    }
}

const forget = (token: string) => save(waitingPurchases().filter((w) => w.token !== token));

/**
 * The store accepted an order. `payFirst` is where the customer must go to pay (paymentStep()), or null when nothing
 * is due online: only then is it a purchase already.
 */
export function orderPlaced(order: unknown, payFirst: string | null, trackUrl: unknown): void {
    try {
        if (!payFirst) {
            trackPurchase(order);
            return;
        }
        const token = typeof trackUrl === "string" ? trackUrl.match(/\/track\/([A-Za-z0-9]{12})(?:[/?#]|$)/)?.[1] : undefined;
        if (token && canMeasure()) save([...waitingPurchases().filter((w) => w.token !== token), { token, at: Date.now() }]);
    } catch {
        // numbers only: never in the way of the shop
    }
}

const asked = new Set<string>();

/** Ask the server about one order and send its purchase when it is due. Never throws. */
export async function sendPaidPurchase(token: string): Promise<void> {
    if (!isToken(token) || asked.has(token) || !canMeasure()) return;
    asked.add(token);
    try {
        const url = `v1/orders/track/${token}/purchase`;
        const { data } = await $api.post(url, {});
        if (data?.state === "done") forget(token);
        if (data?.state === "due" && data.purchase) {
            const done = () => {
                forget(token);
                $api.post(url, { done: 1 }).catch(() => {});
            };
            trackPurchase(data.purchase, done);
        }
        // Not paid yet: the order's page asks again while it checks the payment
        if (data?.state === "waiting") asked.delete(token);
    } catch {
        asked.delete(token);
    }
}

/** On every measured page: the orders this browser is still waiting for (the order's own page asks by itself). */
export async function sendPaidPurchases(path = ""): Promise<void> {
    for (const { token } of waitingPurchases()) {
        if (!path.includes(token)) await sendPaidPurchase(token);
    }
}
