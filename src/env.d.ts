/// <reference path="../.astro/types.d.ts" />

declare namespace App {
    interface Locals {
        // Per-request admin API base URL derived from the request hostname.
        // Set by src/middleware.ts so every SSR page gets the right tenant.
        // Example: "https://admin-roka.cashierthru.com/api/"
        apiBase: string;
        // Tracking services from the dashboard (setting-profile `tracking`), and
        // whether ?ct_debug=1 asked for the test panel. Rendered by Tracking.astro.
        tracking?: import("@/lib/tracking/providers").TrackingItem[];
        trackingDebug?: boolean;
        // CashierThru Stores analytics (setting-profile `stores_tag`); null when off, undefined when unknown. See src/lib/visitors/stats.ts.
        visitorStats?: import("@/lib/visitors/stats").VisitorStats | null;
        // Website theme to draw (src/themes/registry.ts), and whether it is the
        // owner's preview from the dashboard rather than the saved theme.
        theme: import("@/themes/registry").ThemeKey;
        themePreview?: boolean;
        // Dark mode for visitors (setting-profile storefront_dark_mode, src/lib/color-mode): off unless the owner turned it on.
        darkMode?: boolean;
        // Store mode from the plan (setting-profile features.full_ecommerce → "premium"),
        // the store's "Continue with Google / Facebook" options, and whether online payment is on.
        plan: import("@/lib/store-config").StorePlan;
        socialLogin?: import("@/hooks/fetchSettings").SocialLoginOption[];
        onlinePayment?: boolean;
        // The minimum paid online to place an order (src/lib/online-minimum.ts); null when off.
        onlineMinimum?: import("@/lib/online-minimum").OnlineMinimum | null;
        // Opening hours (setting-profile `hours`); {enabled:false} when off. See src/lib/store-hours.ts.
        hours: import("@/lib/store-hours").StoreHoursSetting;
        // Online booking (setting-profile `booking`); {enabled:false} when off. See src/lib/booking/.
        booking: import("@/lib/booking/types").BookingSetting;
        // Kind of store (setting-profile data.shop_type); the meal helper is for food stores only.
        shopType?: string | null;
        // The store's WhatsApp / phone, for "اسأل عن السعر" (src/lib/price-request.ts); null when unknown.
        contact?: import("@/lib/price-request").StoreContact;
        // Number of the floating WhatsApp button, null when hidden or missing (src/layouts/ShopTabBar.astro).
        floatingWhatsapp?: string | null;
        // The store's own colours (Classic theme), printed on <html> so the first paint already has them.
        storeColors?: { font?: string | null; background?: string | null };
        // The tenant API says this store doesn't exist (deleted): every page is the
        // store-unavailable page with HTTP 404. See src/lib/store-status.ts.
        storeMissing?: boolean;
        // R1: the store is suspended / expired: every page is the store-unavailable page with HTTP 503.
        storeSuspended?: boolean;
        // What search engines may do with this store now (src/lib/indexing.ts): normal, qa, suspended, missing.
        indexing?: import("@/lib/indexing").IndexingState;
        // Set by src/middleware.ts for the sitemap's last known-good copy (src/lib/sitemap.ts sitemapTrust):
        // true only when THIS request positively confirmed the store is open (settings answered OK, not
        // expired) and, on a custom domain, that the domain is connected. A failed lookup is never true.
        storeVerified?: boolean;
        domainVerified?: boolean;
        // Which store answered this request (src/lib/sitemap.ts sitemapStoreKey); null when settings failed.
        storeKey?: string | null;
        // A shipping company's host (CashierThru shipping ERP, phase 3): the carrier site instead of a
        // storefront. Set by src/middleware.ts from api/shipping/public/profile. See src/lib/shipping/.
        siteKind?: "shipping";
        carrier?: import("@/lib/shipping/types").CarrierProfile;
        carrierLang?: import("@/lib/shipping/types").CarrierLang;
        // Unknown path on a carrier site: /carrier draws its 404 page.
        carrierNotFound?: boolean;
    }
}
