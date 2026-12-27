// ─── Shared SEO structured-data builders ─────────────────────────────────────
//
// The store's Organization JSON-LD is built from the tenant's settings API and
// reused on every page (homepage as a standalone node, product pages as the
// product's brand/seller, linked by @id). Keeping it here means the store name,
// logo, description, contact details and social profiles (sameAs ←
// facebook_link / instagram_link) stay consistent and dynamic across the site.

import type { SettingsData } from "@/hooks/fetchSettings";
import { contactPhone, floatingWhatsappNumber } from "@/lib/whatsapp-order";

/** Keep only real http(s) URLs (store social / profile links). */
function httpUrls(...values: Array<string | null | undefined>): string[] {
    return values.filter(
        (u): u is string => typeof u === "string" && /^https?:\/\//i.test(u.trim()),
    );
}

/** Stable @id for the store Organization on a given tenant origin. */
export function storeOrganizationId(origin: string): string {
    return `${origin}/#organization`;
}

/**
 * Build the store's Organization JSON-LD from the tenant settings. Every field
 * is conditional — only settings that are actually present get emitted, so a
 * store missing (say) an Instagram link simply omits it.
 *
 * `returnPolicy` (S2, owner review 2026-11-28): the store-wide MerchantReturnPolicy, already validated by
 * productReturnPolicy (src/lib/store-policies.ts). Google wants a policy that applies to most or all products on
 * the Organization (hasMerchantReturnPolicy); an Offer-level policy is only for product-specific exceptions.
 * It does not depend on any Product being sent, so price-on-request stores (P1) still declare it.
 */
export function buildStoreOrganization(
    settings: SettingsData | null | undefined,
    origin: string,
    options: { returnPolicy?: Record<string, unknown> | null } = {},
): Record<string, unknown> {
    const about = settings?.about_us?.replace(/\s+/g, " ").trim();
    const sameAs = httpUrls(settings?.facebook_link, settings?.instagram_link, settings?.tiktok_link);
    const phone = contactPhone(settings);
    // Same resolution as every wa.me contact link on the site (null when the owner hid it): whatsapp_phone, else the
    // general phone, and null for a missing/placeholder number — publishing a
    // fake contact point in structured data would be as wrong as linking to it.
    const whatsapp = floatingWhatsappNumber(settings);
    const realLogo = settings?.logo && !/no_image|placeholder/i.test(settings.logo) ? settings.logo : null;

    return {
        "@context": "https://schema.org",
        "@type": "Organization",
        "@id": storeOrganizationId(origin),
        name: settings?.name || "المتجر",
        url: origin,
        // Google reads a store with an address as a local business and asks for an image: the store's own logo.
        // A store without a logo gets Laravel's image/no_image.png: never publish that as its logo or image.
        ...(realLogo ? { logo: realLogo, image: realLogo } : {}),
        ...(about ? { description: about } : {}),
        ...(settings?.contact_email ? { email: settings.contact_email } : {}),
        ...(settings?.full_address?.trim()
            ? {
                  address: {
                      "@type": "PostalAddress",
                      streetAddress: settings.full_address.replace(/\s+/g, " ").trim(),
                      // Every store sells in Egypt (EGP prices, EG return policy); the panel has no city field yet.
                      addressCountry: "EG",
                  },
              }
            : {}),
        ...(phone ? { telephone: phone } : {}),
        ...(sameAs.length ? { sameAs } : {}),
        ...(whatsapp
            ? {
                  contactPoint: {
                      "@type": "ContactPoint",
                      telephone: whatsapp,
                      contactType: "customer service",
                  },
              }
            : {}),
        ...(options.returnPolicy ? { hasMerchantReturnPolicy: options.returnPolicy } : {}),
    };
}

/**
 * Normalize the settings `keywords` field to a clean string[]. Usually already
 * an array, but tolerates a comma-separated string and an empty value (→ the
 * provided fallback).
 */
export function normalizeKeywords(
    raw: unknown,
    fallback: string[] = [],
): string[] {
    if (Array.isArray(raw)) return raw.filter(Boolean).map(String);
    if (typeof raw === "string" && raw.trim()) {
        return raw
            .split(",")
            .map((k) => k.trim())
            .filter(Boolean);
    }
    return fallback;
}
