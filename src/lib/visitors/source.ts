// Where a visitor came from (Laravel docs/website-visitors-plan.md, step 2A).
// Saved with the order by the server (App\Support\OrderAttribution), so the owner sees which channel sells:
// utm_* of the link they opened (the QR menu uses utm_source=qr_menu), else the website that sent them.
// Only the referrer's host is kept, never its full address. Nothing here may ever stop an order.
//
// Only for a store whose visitor numbers are switched on (window.__CT_STORE__.orderSource, Layout.astro).
// Kept in a cookie that the browser itself deletes after 7 days, even when the customer never comes back.

export interface VisitSource {
    utm_source?: string;
    utm_medium?: string;
    utm_campaign?: string;
    /** "https://www.instagram.com/": the origin only */
    referrer?: string;
}

const ORDER_COOKIE = "ct_order_source";
/** Which saved source belongs to this browser tab: only its time, the source itself stays in the cookie. */
const TAB_KEY = "ct_visit_source";
/** An order keeps its source for 7 days; the last known source wins (owner decision V7). */
export const SOURCE_DAYS = 7;

/** Sign-in and payment pages the customer passes through: they did not send the visitor. */
const PASS_THROUGH = ["accounts.google.com", "appleid.apple.com", "easykash.net", "cashierthru.com"];

/** Android apps name themselves instead of a website. */
const APPS: Record<string, string> = {
    "com.google.android.googlequicksearchbox": "www.google.com",
    "com.instagram.android": "www.instagram.com",
    "com.facebook.katana": "www.facebook.com",
    "com.facebook.lite": "www.facebook.com",
    "com.zhiliaoapp.musically": "www.tiktok.com",
    "com.whatsapp": "wa.me",
};

/**
 * Pages with a private address (order, booking, account) and the checkout. A visitor also comes back to them from a sign-in
 * or payment page, so a referrer there says nothing. Never counted either (visitors/stats.ts).
 */
export function isPrivatePath(path: string): boolean {
    return /^\/(auth|user|order|booking|track|api|store-unavailable|unavailable|gone|shop\/checkout)(\/|$)/i.test(path);
}

/**
 * Looks like an email address or a phone number: an @, a mail provider after a name, or 7 digits in a row once
 * spaces and signs are gone. Campaign numbers and dates of that length are lost too, on purpose.
 * Same rule on the server: App\Support\OrderAttribution::looksPersonal.
 */
export function looksPersonal(value: string): boolean {
    let v = value;
    // Still encoded inside the value; unlike decodeURIComponent this never gives up on a stray %
    for (let i = 0; i < 3 && v.includes("%"); i++) {
        v = v.replace(/%ef%bc%a0/gi, "@").replace(/%([0-7][0-9a-f])/gi, (_, hex) => String.fromCharCode(parseInt(hex, 16)));
    }
    v = v.toLowerCase();
    return (
        /[@＠]/.test(v) ||
        /[a-z0-9_-](gmail|googlemail|hotmail|outlook|yahoo|ymail|icloud|protonmail)\.[a-z]/.test(v) ||
        /\d{7}/.test(v.replace(/[^a-z0-9]/g, ""))
    );
}

/**
 * As the server cleans it: lower case a-z 0-9 . _ -, at most 100 characters (longer would refuse the order).
 * A value that looks like a phone number or an email is dropped whole.
 */
export function cleanUtm(value: string | null | undefined): string | undefined {
    if (looksPersonal(value ?? "")) return undefined;
    return (value ?? "").toLowerCase().replace(/[^a-z0-9._-]/g, "").slice(0, 100) || undefined;
}

function referrerOrigin(referrer: string, ownHost: string): string | undefined {
    try {
        const url = new URL(referrer);
        const host = url.protocol === "android-app:" ? APPS[url.host || url.pathname.replace(/\//g, "")] : url.hostname;
        if (!host || host.length > 191 || host === ownHost || looksPersonal(host)) return undefined;
        if (PASS_THROUGH.some((d) => host === d || host.endsWith(`.${d}`))) return undefined;
        return `https://${host}/`;
    } catch {
        return undefined;
    }
}

/** The source this page view brings, or null (a page opened inside the store, or a direct visit). */
export function readSource(href: string, referrer: string): VisitSource | null {
    const url = new URL(href);
    if (isPrivatePath(url.pathname)) return null;
    const q = url.searchParams;
    const from = referrer ? referrerOrigin(referrer, url.hostname) : undefined;
    let utm_source = cleanUtm(q.get("utm_source"));
    let utm_medium = cleanUtm(q.get("utm_medium"));
    if (!utm_source) {
        // Ad clicks without utm tags
        const ad = q.has("gclid") || q.has("gbraid") || q.has("wbraid") ? "google" : q.has("ttclid") ? "tiktok" : undefined;
        if (ad) {
            utm_source = ad;
            utm_medium = "cpc";
        }
    }
    if (!utm_source && !from) return null;
    const source: VisitSource = {};
    if (utm_source) {
        source.utm_source = utm_source;
        if (utm_medium) source.utm_medium = utm_medium;
        const campaign = cleanUtm(q.get("utm_campaign"));
        if (campaign) source.utm_campaign = campaign;
    }
    if (from) source.referrer = from;
    return source;
}

/** true = on for this store, false = off, undefined = the store's settings could not be read. */
const switchedOn = (): boolean | undefined => (window as any).__CT_STORE__?.orderSource;

/** Written by stats.ts: random numbers for this website only. */
export const COUNT_COOKIES = { visitor: "ctv_id", visit: "ctv_visit" } as const;
/** The visitor's own "don't count me" (privacy page, src/components/Policies/VisitCounting.astro). */
const NO_COUNT_COOKIE = "ct_no_stats";

export function cookieValue(name: string): string | undefined {
    return document.cookie.match(new RegExp(`(?:^|; )${name}=([^;]*)`))?.[1];
}

/** The browser itself says no: Global Privacy Control, or Do Not Track. */
export function browserSaysNo(): boolean {
    const n = (typeof navigator === "undefined" ? {} : navigator) as Navigator & { globalPrivacyControl?: boolean };
    return n.globalPrivacyControl === true || n.doNotTrack === "1";
}

/** False = nothing about this visitor is counted, kept or added to an order. */
export function visitorsAllowed(): boolean {
    return !browserSaysNo() && cookieValue(NO_COUNT_COOKIE) !== "1";
}

/** Everything the counting keeps on the device. */
function forgetVisitor(): void {
    for (const name of [ORDER_COOKIE, COUNT_COOKIES.visitor, COUNT_COOKIES.visit]) if (cookieValue(name) !== undefined) writeCookie(name, "", 0);
    sessionStorage.removeItem(TAB_KEY);
}

export function setVisitorsAllowed(allowed: boolean): void {
    writeCookie(NO_COUNT_COOKIE, allowed ? "" : "1", allowed ? 0 : 395 * 86_400);
    if (!allowed) forgetVisitor();
}

export function writeCookie(name: string, value: string, seconds: number): void {
    document.cookie = `${name}=${value}; Max-Age=${seconds}; Path=/; SameSite=Lax${location.protocol === "https:" ? "; Secure" : ""}`;
}

/** The saved source; one that is damaged or 7 days old is deleted. */
function readSaved(now: number): { at: number; source: VisitSource } | null {
    const raw = cookieValue(ORDER_COOKIE);
    if (!raw) return null;
    try {
        const saved = JSON.parse(decodeURIComponent(raw));
        const age = now - Number(saved?.at);
        if (saved?.source && age >= 0 && age < SOURCE_DAYS * 86_400_000) {
            const source: VisitSource = {};
            for (const key of ["utm_source", "utm_medium", "utm_campaign"] as const) {
                const value = typeof saved.source[key] === "string" ? cleanUtm(saved.source[key]) : undefined;
                if (value) source[key] = value;
            }
            const from = typeof saved.source.referrer === "string" ? referrerOrigin(saved.source.referrer, location.hostname) : undefined;
            if (from) source.referrer = from;
            return { at: Number(saved.at), source };
        }
    } catch {
        // damaged: deleted below
    }
    writeCookie(ORDER_COOKIE, "", 0);
    return null;
}

/** Runs on every page (Layout.astro). A page with no source never replaces a known one. */
export function rememberSource(now = Date.now()): void {
    try {
        const on = switchedOn();
        // Switched off, or the visitor said no: nothing collected, and what an earlier visit saved goes
        if (on === false || !visitorsAllowed()) return forgetVisitor();
        if (!on) return;
        const source = readSource(location.href, document.referrer);
        if (!source) return void readSaved(now);
        writeCookie(ORDER_COOKIE, encodeURIComponent(JSON.stringify({ at: now, source })), SOURCE_DAYS * 86_400);
        sessionStorage.setItem(TAB_KEY, String(now));
    } catch {
        // storage blocked: the order is simply saved without a source
    }
}

/** Fields to send with an order; {} when off, unknown or older than 7 days. */
export function orderSource(now = Date.now()): VisitSource {
    try {
        return (switchedOn() && visitorsAllowed() && readSaved(now)?.source) || {};
    } catch {
        return {};
    }
}

/** The source of this visit (this browser tab), for the visitor numbers. */
export function tabSource(now = Date.now()): VisitSource {
    try {
        const saved = switchedOn() && visitorsAllowed() ? readSaved(now) : null;
        return saved && sessionStorage.getItem(TAB_KEY) === String(saved.at) ? saved.source : {};
    } catch {
        return {};
    }
}
