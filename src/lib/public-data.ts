// ─── A store's public lists, kept for a moment on the server (2026-12-25, docs/performance.md) ────────────────────
//
// Categories, banners, home rows, the first products, gallery and branches are the same for every visitor of a store, but each page view
// asked the API for them again. They are now remembered as long as the store's settings are (src/hooks/fetchSettings.tsx):
// used as they are for 15 s, then refreshed in the background, never served older than 30 s. So a change in the panel
// shows on the website within 30 seconds, and a category switched off keeps the 60 s promise of src/lib/indexing.ts.
//
// Only for answers that don't depend on the visitor: nothing sent with a token goes through here. The key is the
// store's own API address plus the path, so one store's lists can never answer for another. Failures are not kept,
// and PUBLIC_LISTS below refuses every other address (cart, orders, sign-in…).

import { fetchHook } from "@/hooks/fetch-hook";
import { onTenantForgotten } from "@/lib/store-status";

const FRESH_MS = 15_000;
const MAX_AGE_MS = 30_000;
/**
 * The only addresses that may be kept. Cart, checkout, orders, bookings, sign-in, wishlist and anything else a visitor
 * owns are not on it, so they are always asked again even if a page passes them here by mistake.
 */
const PUBLIC_LISTS = /^v1\/(banner|categories|gallery|store-branches|home-sections|product)(\?|$)/;
/** Answers kept at once, all stores together; the oldest go first. */
const MAX_ENTRIES = 400;

type Answer = Awaited<ReturnType<typeof fetchHook>>;
interface Entry {
    answer: Answer;
    at: number;
}

const kept = new Map<string, Entry>();
const running = new Map<string, Promise<Answer>>();

const keyOf = (apiBase: string, url: string) => `${apiBase} ${url}`;

function load(apiBase: string, url: string): Promise<Answer> {
    const key = keyOf(apiBase, url);
    const already = running.get(key);
    if (already) return already; // visitors arriving together share one call
    const call = fetchHook({ url, init: {}, baseUrl: apiBase })
        .then((answer) => {
            // Forgotten while loading (the store is gone): give the answer, keep nothing
            if (answer.ok && running.get(key) === call) {
                kept.delete(key); // back to the end: the map stays ordered by age
                kept.set(key, { answer, at: Date.now() });
                while (kept.size > MAX_ENTRIES) kept.delete(kept.keys().next().value as string);
            }
            return answer;
        })
        .finally(() => {
            if (running.get(key) === call) running.delete(key);
        });
    running.set(key, call);
    return call;
}

/** GET a public list of this store. Treat the answer as read-only: other page views get the same object. */
export function publicData(apiBase: string | undefined, url: string): Promise<Answer> {
    if (!apiBase || !PUBLIC_LISTS.test(url)) return fetchHook({ url, init: {}, baseUrl: apiBase });
    const entry = kept.get(keyOf(apiBase, url));
    const age = entry ? Date.now() - entry.at : Infinity;
    if (!entry || age > MAX_AGE_MS) return load(apiBase, url);
    if (age > FRESH_MS) void load(apiBase, url).catch(() => undefined);
    return Promise.resolve(entry.answer);
}

onTenantForgotten((apiBase) => {
    for (const map of [kept, running]) {
        for (const key of [...map.keys()]) if (key.startsWith(`${apiBase} `)) map.delete(key);
    }
});
