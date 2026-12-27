// ─── Server side of the visitor numbers ─────────────────────────────────────────────────────────────
//
// Server only (node:crypto). /ct-visit (src/pages/ct-visit.ts) hands over what the browser sent; this keeps the known
// fields, signs the batch for the store's own API (Laravel AnalyticsEventsController) and sends it in the background.
// The visitor never waits for it and never sees an error. The visitor's IP address is used here to stop floods, in
// memory for a minute: it is never sent on, saved or logged.

import { createHmac } from "node:crypto";

export const MAX_BYTES = 8 * 1024;
const TIMEOUT_MS = 4000;
/** When Laravel can't be reached the batch is tried again; an event that did arrive is counted once (its id) */
const RETRY_MS = [5_000, 30_000, 120_000];
const MAX_SENDING = 20;
const MAX_WAITING = 1000;
/** Many phones share one mobile network address */
const PER_ADDRESS = 300;
const MAX_ADDRESSES = 50_000;

const BOTS = /bot|crawl|spider|slurp|preview|scan|monitor|lighthouse|pagespeed|headless|phantom|puppeteer|playwright|facebookexternalhit|whatsapp\/|curl|wget|python|java\/|okhttp|axios|node-fetch|go-http/i;

/** Programs, not people. No name at all is a program too. */
export function isBot(userAgent: string | null): boolean {
    return !userAgent || userAgent.length < 20 || BOTS.test(userAgent);
}

/** The kind of device, the only thing kept of the browser's name. */
export function deviceOf(userAgent: string): "mobile" | "tablet" | "desktop" {
    if (/ipad|tablet|kindle|silk|playbook/i.test(userAgent) || (/android/i.test(userAgent) && !/mobile/i.test(userAgent))) return "tablet";
    return /mobi|iphone|ipod|android/i.test(userAgent) ? "mobile" : "desktop";
}

/** Sent by a page of this website itself, not by another one. */
export function sameSite(request: Request, siteOrigin: string): boolean {
    const fetchSite = request.headers.get("sec-fetch-site");
    if (fetchSite) return fetchSite === "same-origin";
    try {
        return new URL(request.headers.get("origin") ?? "").host === new URL(siteOrigin).host;
    } catch {
        return false;
    }
}

const text = (v: unknown) => (typeof v === "string" ? v.slice(0, 300) : undefined);

/** Only the known fields; Laravel checks every value. null = not a batch. */
export function cleanBatch(body: string, userAgent: string): string | null {
    let b: any;
    try {
        b = JSON.parse(body);
    } catch {
        return null;
    }
    if (!b || typeof b !== "object" || !Array.isArray(b.events) || !b.events.length || b.events.length > 25) return null;
    return JSON.stringify({
        visitor: text(b.visitor),
        visit: text(b.visit),
        device: deviceOf(userAgent),
        utm_source: text(b.utm_source),
        utm_medium: text(b.utm_medium),
        utm_campaign: text(b.utm_campaign),
        referrer: text(b.referrer),
        events: b.events.map((e: any) => ({ id: text(e?.id), event: text(e?.event), page: text(e?.page), item: typeof e?.item === "number" ? e.item : undefined })),
    });
}

let minute = 0;
const addresses = new Map<string, number>();
export function tooMany(ip: string, now = Date.now()): boolean {
    if (Math.floor(now / 60_000) !== minute) {
        minute = Math.floor(now / 60_000);
        addresses.clear();
    }
    const n = (addresses.get(ip) ?? 0) + 1;
    if (n === 1 && addresses.size >= MAX_ADDRESSES) return true;
    addresses.set(ip, n);
    return n > PER_ADDRESS;
}

let warned = false;
/** Shared with Laravel (its ANALYTICS_INGEST_SECRET). Without it nothing is collected. */
export function ingestSecret(): string {
    const secret = (typeof process !== "undefined" ? process.env.ANALYTICS_INGEST_SECRET : "") || "";
    if (secret.length >= 32) return secret;
    if (!warned) {
        warned = true;
        console.error("[visitors] ANALYTICS_INGEST_SECRET is missing or shorter than 32 characters: no visits are counted. Set the same value as in Laravel's .env.");
    }
    return "";
}

export function sign(time: number, host: string, body: string, secret: string): string {
    return createHmac("sha256", secret).update(`${time}|${host}|${body}`).digest("hex");
}

let sending = 0;
let waiting = 0;
let failed = 0;
let toldAt = 0;

/** How much is on its way or waiting to be tried again (tests). */
export const load = () => ({ sending, waiting });

function lost(why: string): void {
    failed++;
    if (Date.now() - toldAt > 10 * 60_000) {
        toldAt = Date.now();
        console.error(`[visitors] ${failed} batches could not be saved (${why})`);
        failed = 0;
    }
}

/** Sends in the background. Never throws, never waited for. */
export function forward(apiBase: string, body: string, attempt = 0): void {
    const secret = ingestSecret();
    if (!secret) return;
    if (sending >= MAX_SENDING) return again(apiBase, body, attempt, "busy");
    sending++;
    void (async () => {
        let status = 0;
        try {
            const url = new URL("v1/analytics/events", apiBase);
            const time = Math.floor(Date.now() / 1000);
            const res = await fetch(url, {
                method: "POST",
                headers: {
                    Accept: "application/json",
                    "Content-Type": "application/json",
                    "X-CT-Time": String(time),
                    "X-CT-Sign": sign(time, url.hostname, body, secret),
                },
                body,
                signal: AbortSignal.timeout(TIMEOUT_MS),
                redirect: "manual",
            });
            status = res.status;
            await res.body?.cancel();
        } catch {
            // not reached, or too slow: status 0
        } finally {
            sending--;
        }
        // 403 a wrong secret or clock, 404 the store is off, 422 not our browser code, 429 a flood: never again
        if (status === 0 || status >= 500) again(apiBase, body, attempt, status ? `HTTP ${status}` : "no answer");
        else if (status === 403) lost("refused signature: check ANALYTICS_INGEST_SECRET and the server clock");
    })();
}

function again(apiBase: string, body: string, attempt: number, why: string): void {
    if (attempt >= RETRY_MS.length || waiting >= MAX_WAITING) return lost(why);
    waiting++;
    const timer = setTimeout(() => {
        waiting--;
        forward(apiBase, body, attempt + 1);
    }, RETRY_MS[attempt]);
    timer.unref?.(); // never keeps the server from stopping
}
