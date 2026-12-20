import { defineMiddleware } from "astro:middleware";
import { AsyncLocalStorage } from "node:async_hooks";
import { PLAN_COOKIE, planFromSettings, type StorePlan } from "@/lib/store-config";
import { fetchSettings } from "@/hooks/fetchSettings";
import { resolveWhatsappNumber } from "@/lib/whatsapp-order";
import { isStoreExpired } from "@/lib/subscription";
import { decideStoreAccess } from "@/lib/store-status";
import { devApiOrigin } from "@/lib/config";
import { classifyHost, customDomainRedirect, deriveApiOrigin, forgetCustomDomain, lookupCustomDomain, platformDomains } from "@/lib/tenant-host";
import { DEFAULT_THEME, THEME_PREVIEW_COOKIE, THEME_PREVIEW_PARAM, isThemeKey } from "@/themes/registry";
import { cachedCarrier, isCarrierPath, lookupCarrier, visitorIp } from "@/lib/shipping/server";
import { CARRIER_LANG_COOKIE, isCarrierLang, pickCarrierLang } from "@/lib/shipping/strings";
import type { CarrierProfile } from "@/lib/shipping/types";
import type { APIContext, MiddlewareNext } from "astro";
import { forgetSitemap, sitemapStoreKey, sitemapTrust } from "@/lib/sitemap";
import { getSiteOrigin } from "@/lib/site-origin";
import { hasMarketingTags } from "@/lib/marketing/page-events";
import { SEARCH_COOKIE, replaySearch, searchToRemember } from "@/lib/privacy/search-cookie";
import { decideIndexing, isSeoFile, withIndexingHeaders } from "@/lib/indexing";

// Store mode for this request (basic / premium), read by storeConfig on the server.
// See src/lib/store-config.ts.
const planContext = new AsyncLocalStorage<StorePlan>();
(globalThis as unknown as { __ctPlanStore?: AsyncLocalStorage<StorePlan> }).__ctPlanStore = planContext;
// Whether this store takes bookings, read by bookingEnabled() on the server (src/lib/booking/enabled.ts).
const bookingContext = new AsyncLocalStorage<boolean>();
(globalThis as unknown as { __ctBookingStore?: AsyncLocalStorage<boolean> }).__ctBookingStore = bookingContext;

// Lockout screen shown when the tenant's subscription has expired, or (with 404) when
// the store doesn't exist any more.
const STORE_UNAVAILABLE_PATH = "/store-unavailable";

// Derive the tenant's admin API origin from the incoming request.
// Reading order for the hostname (highest priority first):
//   1. X-Forwarded-Host header  — set by Nginx when using proxy_set_header X-Forwarded-Host $host
//   2. Host request header      — set by Nginx when using proxy_set_header Host $host
//   3. context.url.hostname     — Astro derives this from the Host header; same as (2)
//
// In production behind Nginx the hostname MUST come from one of the above headers.
// If none contain the real tenant hostname (e.g. Nginx is not configured to forward
// the host), the fallback is PUBLIC_BASE_URL so at least one tenant still works.
//
//   roka.cashierthru.com  →  https://admin-roka.cashierthru.com/api/
//   asly.cashierthru.com  →  https://admin-asly.cashierthru.com/api/
//   localhost (dev only)  →  PUBLIC_DEV_API_ORIGIN/api/

function extractHostname(request: Request, urlHostname: string): string {
    // x-forwarded-host is the most explicit — set by the proxy for the original host
    const forwarded = request.headers.get("x-forwarded-host");
    if (forwarded) return forwarded.split(",")[0].trim().split(":")[0];

    // Host header — what Nginx sends to the upstream; Astro exposes this as
    // context.url.hostname so we just use that (same value, no double-parsing)
    return urlHostname;
}

function extractProtocol(request: Request, urlProtocol: string): string {
    const forwarded = request.headers.get("x-forwarded-proto");
    if (forwarded) return forwarded.split(",")[0].trim();
    return urlProtocol.replace(":", "");
}

// `fallback` is true when the tenant couldn't be resolved and PUBLIC_BASE_URL's
// (the default tenant's) API is used instead. `custom` is true for a merchant's own domain
// (emandbuild.com, www.emandbuild.com): its API is the same host, used only once the backend
// says the domain is connected. The rules live in src/lib/tenant-host.ts (deriveApiOrigin, tested).
const PLATFORM_DOMAINS = platformDomains(import.meta.env.PUBLIC_PLATFORM_DOMAINS);
const CENTRAL_ORIGIN = import.meta.env.PUBLIC_CENTRAL_API_ORIGIN || undefined;

function deriveAdminOrigin(hostname: string, protocol: string) {
    return deriveApiOrigin(hostname, protocol, {
        dev: Boolean(import.meta.env.DEV),
        platforms: PLATFORM_DOMAINS,
        devOrigin: devApiOrigin,
        baseUrl: import.meta.env.PUBLIC_BASE_URL,
        warn: (message) => console.warn(message),
    });
}

// ── Shipping company sites (CashierThru shipping ERP, phase 3) ─────────────────────────────────────
// A shipping company's host answers setting-profile with 404 (it isn't a store) and
// api/shipping/public/profile with its profile. It then shows the carrier site (home, /ship, /track)
// and nothing of the storefront: "/" is the carrier home, any store path is the carrier's 404 page.
// Stores never make the extra request: it only follows a 404.
function carrierLangFromRequest(context: APIContext) {
    const query = context.url.searchParams.get("lang");
    if (isCarrierLang(query)) {
        context.cookies.set(CARRIER_LANG_COOKIE, query, { path: "/", sameSite: "lax", maxAge: 60 * 60 * 24 * 365 });
    }
    return pickCarrierLang(query, context.cookies.get(CARRIER_LANG_COOKIE)?.value);
}

/** The connection address; Astro throws on prerendered pages, where there is no visitor. */
function safeClientAddress(context: APIContext): string | undefined {
    try {
        return context.clientAddress;
    } catch {
        return undefined;
    }
}

// Carrier pages may not be framed by other sites (the booking form), sniffed, or leak full URLs
// (tracking numbers) to other sites through the Referer (QA 2026-11-08). Stores are unchanged.
const CARRIER_HEADERS: Record<string, string> = {
    "X-Frame-Options": "SAMEORIGIN",
    "Content-Security-Policy": "frame-ancestors 'self'",
    "X-Content-Type-Options": "nosniff",
    "Referrer-Policy": "strict-origin-when-cross-origin",
};

async function withCarrierHeaders(response: Response | Promise<Response>): Promise<Response> {
    const res = await response;
    try {
        for (const [name, value] of Object.entries(CARRIER_HEADERS)) res.headers.set(name, value);
        return res;
    } catch {
        // immutable headers: copy the response
        const copy = new Response(res.body, res);
        for (const [name, value] of Object.entries(CARRIER_HEADERS)) copy.headers.set(name, value);
        return copy;
    }
}

function serveCarrier(context: APIContext, next: MiddlewareNext, profile: CarrierProfile) {
    context.locals.siteKind = "shipping";
    context.locals.carrier = profile;
    context.locals.carrierLang = carrierLangFromRequest(context);
    context.locals.tracking = [];
    const path = context.url.pathname;
    if (path === "/") return withCarrierHeaders(context.rewrite("/carrier"));
    if (!isCarrierPath(path)) {
        context.locals.carrierNotFound = true;
        return withCarrierHeaders(context.rewrite("/carrier"));
    }
    return withCarrierHeaders(next());
}

export const onRequest = defineMiddleware(async (context, next) => {
    const hostname = extractHostname(context.request, context.url.hostname);
    const protocol = extractProtocol(context.request, context.url.protocol);
    const { origin: adminOrigin, fallback: tenantUnknown, custom: customDomain } = deriveAdminOrigin(hostname, protocol);
    const apiBase = `${adminOrigin}/api/`;
    context.locals.apiBase = apiBase;
    context.locals.platformHost = classifyHost(hostname, PLATFORM_DOMAINS).kind === "platform";

    // Sitemap last known-good copy (src/lib/sitemap.ts): nothing is confirmed until the checks below
    // say so; a failed lookup never confirms anything.
    context.locals.storeVerified = false;
    context.locals.domainVerified = false;
    context.locals.storeKey = null;
    const siteOrigin = getSiteOrigin(context.request, context.url);
    let domainStatus: "connected" | "unknown" | "error" | null = null;

    // ── Custom domain (emandbuild.com) ────────────────────────────────────────
    // Served only when the backend says it is connected to a store. A domain that points at
    // our server but isn't connected (or was disconnected) gets "store not found" with 404,
    // never another store's site. A lookup error (backend down) fails open: the store's own
    // API on this host still refuses a domain it doesn't know.
    if (customDomain && context.url.pathname !== STORE_UNAVAILABLE_PATH) {
        const status = await lookupCustomDomain(hostname.toLowerCase(), { centralOrigin: CENTRAL_ORIGIN });
        domainStatus = status;
        if (status === "unknown") {
            forgetSitemap(siteOrigin); // disconnected: its sitemap is never served again
            context.locals.storeMissing = true;
            context.locals.tracking = [];
            if (context.request.method !== "GET" && context.request.method !== "HEAD") {
                return new Response("Not found", { status: 404 });
            }
            return context.rewrite(STORE_UNAVAILABLE_PATH);
        }
    }

    // ── Website theme ─────────────────────────────────────────────────────────
    // The store's saved theme comes with the settings below. A preview from the
    // dashboard (?theme_preview=<key>) overrides it for this browser only, kept in a
    // session cookie so the owner can click around; ?theme_preview=off ends it.
    const previewParam = context.url.searchParams.get(THEME_PREVIEW_PARAM);
    if (previewParam === "off") {
        context.cookies.delete(THEME_PREVIEW_COOKIE, { path: "/" });
    } else if (isThemeKey(previewParam)) {
        context.cookies.set(THEME_PREVIEW_COOKIE, previewParam, { path: "/", httpOnly: true, sameSite: "lax" });
    }
    const previewTheme =
        previewParam === "off"
            ? null
            : isThemeKey(previewParam)
              ? previewParam
              : context.cookies.get(THEME_PREVIEW_COOKIE)?.value;
    context.locals.theme = isThemeKey(previewTheme) ? previewTheme : DEFAULT_THEME;
    context.locals.themePreview = isThemeKey(previewTheme);

    // ── Expired-subscription store lockout ───────────────────────────────────
    // Every storefront route is SSR, so this single check guards the whole site
    // (homepage, product/category pages, cart, …). When the plan is expired we
    // rewrite to the lockout screen — no redirect, the URL is preserved and the
    // target page's own data fetches never run.
    //
    // Guards:
    //   • only GET and HEAD navigations (forms/asset requests are left alone; HEAD gets the same answer as GET,
    //     so a `curl -I` check sees the real status and headers)
    //   • skip the lockout page itself — rewrite re-runs middleware, so checking
    //     it again would loop
    //   • fetchSettings fails OPEN (network/API error → store stays available)
    const isGet = context.request.method === "GET" || context.request.method === "HEAD";
    const isLockoutPage = context.url.pathname === STORE_UNAVAILABLE_PATH;
    context.locals.plan = "basic";
    context.locals.socialLogin = [];
    context.locals.onlinePayment = false;
    context.locals.hours = { enabled: false };
    context.locals.booking = { enabled: false };
    context.locals.shopType = null;
    context.locals.storeMissing = context.locals.storeMissing ?? false; // kept across the rewrite below
    context.locals.storeSuspended = context.locals.storeSuspended ?? false; // kept across the rewrite below
    context.locals.indexing = context.locals.indexing ?? "normal";
    if (isGet && !isLockoutPage) {
        // Tracking test view (?ct_debug=1, the dashboard's "Test in my browser"):
        // load fresh settings so it shows what was saved a second ago, plus the test panel.
        const trackingDebug = context.url.searchParams.get("ct_debug") === "1";
        context.locals.trackingDebug = trackingDebug;
        try {
            // A host known to be a shipping company skips the store settings call
            const knownCarrier = tenantUnknown ? null : cachedCarrier(apiBase);
            if (knownCarrier) return serveCarrier(context, next, knownCarrier);

            const token = context.cookies.get("app_token")?.value;
            const settings = await fetchSettings(token, trackingDebug, apiBase);

            // ── Deleted / unknown store ──────────────────────────────────────
            // The tenant API said this store doesn't exist (not a timeout or 5xx: those
            // keep the store open, see src/lib/store-status.ts). Every page of this host
            // becomes the store-unavailable page with 404 + noindex; fetchSettings has
            // already dropped the host's caches, and its cookies go too.
            const access = decideStoreAccess({
                ok: settings.ok,
                notFound: settings.notFound,
                tenantUnknown,
                expired: settings.ok && isStoreExpired(settings.current_subscription_plan),
            });
            const trust = sitemapTrust({
                customDomain: Boolean(customDomain),
                domainStatus,
                tenantUnknown: Boolean(tenantUnknown),
                settingsOk: Boolean(settings.ok),
                access,
            });
            // R1 / Q1 (src/lib/indexing.ts): missing → suspended → (only then) QA mode → normal
            const indexing = decideIndexing({ access, neverIndex: settings.ok && settings.never_index === true, tenantUnknown });
            context.locals.indexing = indexing;
            // store gone, expired or in QA mode: drop its sitemap, so no stale copy is ever served
            if (trust.forget || indexing === "qa") forgetSitemap(siteOrigin);
            context.locals.storeVerified = trust.storeVerified;
            // Which store answered: a custom domain that moved to another store never gets the old one's sitemap
            context.locals.storeKey = settings.ok && !tenantUnknown ? sitemapStoreKey(apiBase, settings.data) : null;
            context.locals.domainVerified = trust.domainVerified;
            if (access === "missing") {
                // Not a store: maybe a shipping company. Never on a custom domain: only stores connect
                // one, and there /api/shipping/ is the storefront's own route, not the backend's.
                if (customDomain) {
                    forgetCustomDomain(hostname.toLowerCase());
                } else {
                    const carrier = await lookupCarrier(apiBase, visitorIp(context.request, safeClientAddress(context)), carrierLangFromRequest(context));
                    if (carrier.kind === "shipping") return serveCarrier(context, next, carrier.profile);
                }
                context.locals.storeMissing = true;
                context.locals.tracking = [];
                context.cookies.delete("app_data", { path: "/" });
                context.cookies.delete(PLAN_COOKIE, { path: "/" });
                return context.rewrite(STORE_UNAVAILABLE_PATH);
            }
            // Only when the tenant is known: on the PUBLIC_BASE_URL fallback every store
            // would get the default tenant's pixels and send its visitors to that account.
            context.locals.tracking = tenantUnknown ? [] : settings.tracking ?? [];
            if (!tenantUnknown) {
                context.locals.plan = planFromSettings(settings);
                context.locals.socialLogin = settings.social_login ?? [];
                context.locals.onlinePayment = Boolean(settings.online_payment?.enabled);
                context.locals.hours = settings.hours?.enabled ? settings.hours : { enabled: false };
                context.locals.booking = { enabled: Boolean(settings.booking?.enabled) };
                context.locals.shopType = settings.data?.shop_type ?? null;
                // "اسأل عن السعر" on price-on-request products (src/lib/price-request.ts)
                context.locals.contact = {
                    whatsapp: resolveWhatsappNumber(settings.data) ?? null,
                    phone: settings.data?.phone ?? null,
                };
                context.locals.storeColors = { font: settings.data?.main_font_color, background: settings.data?.main_bg };
                if (context.cookies.get(PLAN_COOKIE)?.value !== context.locals.plan) {
                    context.cookies.set(PLAN_COOKIE, context.locals.plan, { path: "/", sameSite: "lax" });
                }
            }
            // The store's own domain is live: its free address sends visitors there (301)
            const moveTo = tenantUnknown || access !== "open"
                ? null
                : customDomainRedirect({
                      host: hostname,
                      method: context.request.method,
                      path: context.url.pathname,
                      search: context.url.search,
                      customDomain: settings.custom_domain,
                      platforms: PLATFORM_DOMAINS,
                      dev: Boolean(import.meta.env.DEV),
                  });
            if (moveTo) return context.redirect(moveTo, 301);
            if (!context.locals.themePreview && isThemeKey(settings.data?.storefront_theme)) {
                context.locals.theme = settings.data.storefront_theme;
            }
            if (access === "expired") {
                // R1: robots.txt (crawlable, no Sitemap line) and sitemap.xml (empty) answer for themselves;
                // every other page is the store-unavailable page with 503 (src/pages/store-unavailable.astro).
                if (!isSeoFile(context.url.pathname)) {
                    context.locals.storeSuspended = true;
                    return context.rewrite(STORE_UNAVAILABLE_PATH);
                }
            }
        } catch {
            // fail open — never lock out a store because the settings call hiccuped
        }
    }

    // Search words never show in the address of a page with tags (docs/privacy-shield.md). They wait in a cookie that page
    // scripts cannot read, so Reload and Back draw the same search at once instead of loading the page twice.
    let page: Request | undefined;
    if (isGet && !isLockoutPage && hasMarketingTags(context.locals.tracking)) {
        const words = replaySearch(context.url, context.cookies.get(SEARCH_COOKIE)?.value);
        const remember = searchToRemember(context.url);
        if (words) {
            context.locals.replayedSearch = words;
            const url = new URL(context.url);
            url.searchParams.delete("find");
            url.searchParams.set("q", words);
            page = new Request(url, { method: context.request.method, headers: context.request.headers });
        } else if (remember) {
            context.cookies.set(SEARCH_COOKIE, remember, { path: "/", httpOnly: true, sameSite: "lax", secure: protocol === "https" });
        }
    }

    // Render the page inside this store's mode, so storeConfig answers for this store only.
    // A QA store's pages also get X-Robots-Tag: noindex, nofollow and no-store (src/lib/indexing.ts).
    return withIndexingHeaders(
        planContext.run(context.locals.plan, () =>
            bookingContext.run(Boolean(context.locals.booking?.enabled), () => (page ? next(page) : next())),
        ),
        context.locals.indexing,
        context.url.pathname,
    );
});
