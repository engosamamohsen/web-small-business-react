// src/hooks/fetchSettings.ts
import { visitorStatsFrom, type VisitorStats } from "@/lib/visitors/stats";
import { codPolicyFrom, returnsPolicyFrom, shippingPolicyFrom, type CodPolicy, type ReturnsPolicy, type ShippingPolicy } from "@/lib/store-policies";
import { getApiUrl } from "@/lib/config";
import type { CurrentSubscriptionPlan } from "@/lib/subscription";
import type { TrackingItem } from "@/lib/tracking/providers";
import type { StoreHoursSetting } from "@/lib/store-hours";
import type { BookingSetting } from "@/lib/booking/types";
import { bookingFromSettings } from "@/lib/booking/enabled";
import { forgetTenant, isStoreGoneResponse, onTenantForgotten } from "@/lib/store-status";

export interface SettingsData {
  id: number;
  name?: string;
  about_us?: string;
  /** Website settings → Google title / description (owner 2026-11-23); empty = name / about_us. */
  seo_title?: string | null;
  seo_description?: string | null;
  phone?: string;
  whatsapp_phone?: string;
  /** The owner hid WhatsApp / the phone number (Website settings → Orders & WhatsApp). Missing or false = it shows. */
  hide_whatsapp_button?: boolean;
  hide_phone?: boolean;
  logo?: string;
  main_color?: string;
  main_bg?: string;
  main_font_color?: string;
  facebook_link?: string;
  instagram_link?: string;
  tiktok_link?: string | null;
  tax?: number;
  service?: number;
  vat?: string;
  keywords?: string[];
  product_default_image?: string;
  full_address?: string;
  contact_email?: string;
  created_at?: string;
  updated_at?: string;
  plan_type?: string;
  shop_type?: string;
  /** Website theme picked in the dashboard (src/themes/registry.ts). */
  storefront_theme?: string;
  // Website settings → Design → Dark mode for visitors (src/lib/color-mode): false = off, as before
  storefront_dark_mode?: boolean;
  /** Menu layout (dashboard → Website settings, src/lib/category/menu-layout.ts): "horizontal" | "vertical". */
  menu_layout?: string;
  /** How sub-categories are shown: "default" | "dropdown" | "expanded". */
  subcategory_display?: string;
  /** Home page layout (src/lib/home-sections.ts): "catalog" (as before) | "sections". */
  home_layout?: string;
  /** The Offers row on the sections home page (true only with "sections"). */
  home_offers?: boolean;
}

/** "Continue with Google / Facebook" (full e-commerce plans). The storefront adds &return=<path>. */
export type SocialLoginOption = { provider: "google" | "facebook"; url: string };

export type StoreFeatures = { full_ecommerce?: boolean };

export type OnlinePaymentSetting = {
  enabled?: boolean;
  payment_method?: number;
  // The minimum paid online to place an order; null when off. Read with src/lib/online-minimum.ts.
  minimum?: { type: string; amount: number; refund_days?: number; hint?: { ar?: string; en?: string } } | null;
};

// Opening hours (setting-profile `hours`, a sibling of `data`); worked out by src/lib/store-hours.ts.
export type { StoreHoursSetting };

export type SettingsResponse = {
  data?: SettingsData;
  // Plan features (super admin → Plans); full_ecommerce turns on the premium store mode.
  features?: StoreFeatures;
  social_login?: SocialLoginOption[];
  online_payment?: OnlinePaymentSetting;
  // Opening hours: {enabled:false} when the store has them off.
  hours?: StoreHoursSetting;
  // Online booking (salons / services): {enabled:false} when off. See src/lib/booking/.
  booking?: BookingSetting;
  // The store's own domain once it is live with HTTPS ("emandbuild.com"), else null. The middleware sends
  // visitors of the free address there (src/lib/tenant-host.ts customDomainRedirect).
  custom_domain?: string | null;
  // Shipping policy (S1): the product page's shipping texts and the JSON-LD shippingDetails (src/lib/store-policies.ts).
  shipping?: ShippingPolicy | null;
  // Return policy (S2): the product page's return texts and the JSON-LD hasMerchantReturnPolicy (src/lib/store-policies.ts).
  returns?: ReturnsPolicy | null;
  // Cash on delivery policy (2026-11-29): the product page's «سياسة الدفع عند التسليم» texts (src/lib/store-policies.ts).
  cod?: CodPolicy | null;
  // Q1 (Laravel docs/store-activation-plan.md 11): a Testing / QA store. Open as usual, but every page says
  // noindex, nofollow, the sitemap is empty and robots.txt has no Sitemap line (src/lib/indexing.ts).
  never_index?: boolean;
  // CashierThru Stores analytics (Laravel docs/analytics.md): the Tag Manager container and this store's id, or null when
  // off (not paying, or the merchant's own Google replaces it). The API sends it as `stores_tag`.
  stores_tag?: VisitorStats | null;
  visitor_stats?: VisitorStats | null;
  // Top-level sibling of `data` in the setting-profile response. Drives the
  // expired-store lockout (see src/lib/subscription.ts + src/middleware.ts).
  current_subscription_plan?: CurrentSubscriptionPlan | null;
  // Tracking & pixels from the dashboard, rendered by src/components/Tracking.
  tracking?: TrackingItem[];
  is_login?: boolean;
  cart_count?: number;
  ok: boolean;
  status?: number;
  error?: unknown;
  /** The API said this store doesn't exist (deleted / never created): see src/lib/store-status.ts. */
  notFound?: boolean;
};

// Resolved at call time from window.location.origin — never a hardcoded domain.
// Returns e.g. "https://myrestaurant.cashierthru.com/api/"
const getApiBase = () => getApiUrl();
const FETCH_TIMEOUT = 10000;
const SETTINGS_CACHE_KEY = "app_settings";
const SETTINGS_CACHE_TIMESTAMP_KEY = "app_settings_timestamp";
const CACHE_DURATION = 1000 * 60 * 15; // 15 minutes — storefront settings (e.g. WhatsApp number) propagate within this window on the client
// Server cache: an entry is never served when older than this. The indexing state in these settings (QA mode,
// suspension: src/lib/indexing.ts) must reach every page, robots.txt and the sitemap within 60 seconds of a change
// (Laravel docs/store-activation-plan.md, Q1 gate G6): 30 s here + at most 30 s of HTTP caching (INDEXING_MAX_AGE).
export const SERVER_CACHE_DURATION = 1000 * 30;
// After this age a cached entry is still served, but refreshed in the background.
const SERVER_REVALIDATE_AFTER = 1000 * 15;

// ===== Server-side Cache =====
// Keyed by apiBase so different tenants never share cached settings.
const serverSettingsCache = new Map<
  string,
  {
    data: SettingsData;
    current_subscription_plan: CurrentSubscriptionPlan | null;
    tracking: TrackingItem[];
    features: StoreFeatures;
    social_login: SocialLoginOption[];
    online_payment: OnlinePaymentSetting;
    hours: StoreHoursSetting;
    booking: BookingSetting;
    custom_domain: string | null;
    shipping: ShippingPolicy | null;
    returns: ReturnsPolicy | null;
    cod: CodPolicy | null;
    never_index: boolean;
    visitor_stats: VisitorStats | null;
    timestamp: number;
  }
>();

// A store that turns out to be gone is dropped from the cache (src/lib/store-status.ts).
onTenantForgotten((apiBase) => serverSettingsCache.delete(apiBase));

// ===== LocalStorage Helpers =====
export function getSettingsFromLocalStorage(): SettingsData | null {
  if (typeof window === "undefined") return null; // SSR safe
  try {
    console.log("[Settings] get settings from local storage");
    const cached = localStorage.getItem(SETTINGS_CACHE_KEY);
    const timestamp = localStorage.getItem(SETTINGS_CACHE_TIMESTAMP_KEY);
    if (!cached || !timestamp) return null;

    const age = Date.now() - parseInt(timestamp, 10);
    if (age > CACHE_DURATION) {
      console.log("[Settings] cached settings expired");
      return null;
    }

    return JSON.parse(cached) as SettingsData;
  } catch (error) {
    console.log("[Settings] error reading localStorage", error);
    return null;
  }
}

function saveSettingsToLocalStorage(settings: SettingsData): void {
  if (typeof window === "undefined") return; // SSR safe
  try {
    console.log("[Settings] save settings to local storage");
    localStorage.setItem(SETTINGS_CACHE_KEY, JSON.stringify(settings));
    localStorage.setItem(SETTINGS_CACHE_TIMESTAMP_KEY, Date.now().toString());
  } catch (error) {
    console.log("[Settings] error saving to localStorage", error);
  }
}

function clearSettingsFromLocalStorage(): void {
  if (typeof window === "undefined") return;
  try {
    localStorage.removeItem(SETTINGS_CACHE_KEY);
    localStorage.removeItem(SETTINGS_CACHE_TIMESTAMP_KEY);
  } catch {
    // storage blocked — nothing to clear
  }
}

// ===== Fetch with Timeout =====
async function fetchWithTimeout(
  url: string,
  options: RequestInit
): Promise<Response> {
  const controller = new AbortController();
  const timeoutId = setTimeout(() => controller.abort(), FETCH_TIMEOUT);
  try {
    const res = await fetch(url, { ...options, signal: controller.signal });
    clearTimeout(timeoutId);
    return res;
  } catch (error) {
    clearTimeout(timeoutId);
    throw error;
  }
}

// ===== Base API Fetch =====
async function fetchSettingsBase(token?: string, baseUrl?: string): Promise<SettingsResponse> {
  console.log("[Settings] fetch settings api 2", baseUrl);
  const url = new URL("v1/setting-profile", baseUrl ?? getApiBase()).toString();

  try {
    const headers: HeadersInit = {
      "Content-Type": "application/json",
      Accept: "application/json",
    };
    if (token) headers["Authorization"] = `Bearer ${token}`;

    const response = await fetchWithTimeout(url, { headers });

    if (!response.ok) {
      return {
        ok: false,
        status: response.status,
        error: `HTTP ${response.status}`,
        notFound: isStoreGoneResponse(response.status, response.headers.get("content-type")),
      };
    }

    const result = await response.json();
    return {
      data: result.data,
      current_subscription_plan: result.current_subscription_plan ?? null,
      tracking: Array.isArray(result.tracking) ? result.tracking : [],
      features: result.features ?? {},
      social_login: Array.isArray(result.social_login) ? result.social_login : [],
      online_payment: result.online_payment ?? {},
      hours: result.hours && typeof result.hours === "object" ? result.hours : { enabled: false },
      booking: bookingFromSettings(result.booking),
      custom_domain: typeof result.custom_domain === "string" ? result.custom_domain : null,
      shipping: shippingPolicyFrom(result.shipping),
      returns: returnsPolicyFrom(result.returns),
      cod: codPolicyFrom(result.cod),
      never_index: result.never_index === true,
      visitor_stats: visitorStatsFrom(result.stores_tag),
      is_login: result.is_login ?? false,
      cart_count: result.cart_count ?? 0,
      ok: true,
      status: response.status,
    };
  } catch (error: any) {
    if (error.name === "AbortError")
      return { ok: false, status: 408, error: "Request timeout" };
    return { ok: false, status: 500, error: error.message };
  }
}

// ===== Public Fetch Function (with caching and dedup) =====
// Per-tenant dedup map so concurrent requests for the same tenant share one fetch.
const ongoingFetches = new Map<string, Promise<SettingsResponse>>();

export async function fetchSettings(
  token?: string,
  forceRefresh: boolean = false,
  // SSR pages pass Astro.locals.apiBase so the correct tenant's API is used.
  // Client-side calls omit this; getApiUrl() reads window.location instead.
  baseUrl?: string,
): Promise<SettingsResponse> {
  const isServer = typeof window === "undefined";
  // Cache key per tenant — prevents cross-tenant contamination in the server cache.
  const cacheKey = baseUrl ?? (isServer ? getApiBase() : "client");

  // Check Server Cache
  if (isServer && !forceRefresh) {
    const cached = serverSettingsCache.get(cacheKey);
    if (cached) {
      const age = Date.now() - cached.timestamp;
      if (age < SERVER_CACHE_DURATION) {
        if (age > SERVER_REVALIDATE_AFTER && !ongoingFetches.has(cacheKey)) {
          void refresh(cacheKey, token, baseUrl, true).catch(() => {});
        }
        return {
          data: cached.data,
          current_subscription_plan: cached.current_subscription_plan,
          tracking: cached.tracking,
          features: cached.features,
          social_login: cached.social_login,
          online_payment: cached.online_payment,
          hours: cached.hours,
          booking: cached.booking,
          custom_domain: cached.custom_domain,
          shipping: cached.shipping,
          returns: cached.returns,
          cod: cached.cod,
          never_index: cached.never_index,
          visitor_stats: cached.visitor_stats,
          ok: true,
          status: 200,
        };
      }
    }
  }

  // Check Client Cache
  if (!isServer && !forceRefresh) {
    const cached = getSettingsFromLocalStorage();
    if (cached) {
      const timestamp = localStorage.getItem(SETTINGS_CACHE_TIMESTAMP_KEY);
      const age = timestamp ? Date.now() - parseInt(timestamp, 10) : CACHE_DURATION + 1;

      // Return immediately if within duration
      if (age < CACHE_DURATION) {
        return { data: cached, ok: true, status: 200 };
      }

      // Background refresh if expired
      console.log("[Settings] cache expired, refreshing in background");
      fetchSettingsBase(token, baseUrl).then((res) => {
        if (res.ok && res.data) {
          saveSettingsToLocalStorage(res.data);
        }
      });

      return { data: cached, ok: true, status: 200 };
    }
  }

  return refresh(cacheKey, token, baseUrl, isServer);
}

// Fetch, store in the cache, and drop every per-host cache when the store is gone.
// Concurrent fetches for the same tenant share one request.
function refresh(
  cacheKey: string,
  token: string | undefined,
  baseUrl: string | undefined,
  isServer: boolean,
): Promise<SettingsResponse> {
  const existing = ongoingFetches.get(cacheKey);
  if (existing) return existing;

  const promise = (async () => {
    try {
      const result = await fetchSettingsBase(token, baseUrl);
      if (result.ok && result.data) {
        if (isServer) {
          serverSettingsCache.set(cacheKey, {
            data: result.data,
            current_subscription_plan: result.current_subscription_plan ?? null,
            tracking: result.tracking ?? [],
            features: result.features ?? {},
            social_login: result.social_login ?? [],
            online_payment: result.online_payment ?? {},
            hours: result.hours ?? { enabled: false },
            booking: result.booking ?? { enabled: false },
            custom_domain: result.custom_domain ?? null,
            shipping: result.shipping ?? null,
            returns: result.returns ?? null,
            cod: result.cod ?? null,
            never_index: result.never_index === true,
            visitor_stats: result.visitor_stats ?? null,
            timestamp: Date.now(),
          });
        } else {
          saveSettingsToLocalStorage(result.data);
        }
      } else if (result.notFound) {
        if (isServer) {
          forgetTenant(cacheKey);
        } else {
          clearSettingsFromLocalStorage();
        }
      }
      return result;
    } finally {
      ongoingFetches.delete(cacheKey);
    }
  })();

  ongoingFetches.set(cacheKey, promise);
  return promise;
}