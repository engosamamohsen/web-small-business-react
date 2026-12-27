"use client";

import Image from "@/components/common/Image";
import { Facebook, Instagram, Mail, MapPin, Phone } from "lucide-react";
import { cn } from "@/utils/utils";
import { useSettingsData } from "@/providers/SettingsProvider";
import { useEffect, useState } from "react";
import { pickReviewsLang, reviewsHref, reviewsStrings, type ReviewsLang } from "@/lib/reviews/strings";
import { POLICY_PAGES, policyHref, policyStrings } from "@/lib/policy-pages/strings";
import { contactPhone } from "@/lib/whatsapp-order";
import PoweredBy from "@/components/common/PoweredBy";
import { isPlaceholderImage } from "@/lib/placeholder-image";

interface FooterProps {
  settingsData?: any; // Keep for backwards compatibility
  appVersion?: string;
  /** Language of the "Share your feedback" link; pages that don't pass it follow ?lang=en in the address. */
  lang?: ReviewsLang;
}

export default function Footer({ settingsData, appVersion, lang }: FooterProps) {

  // Store reviews link: Arabic first; English when the page is in English (?lang=en)
  const [reviewsLang, setReviewsLang] = useState<ReviewsLang>(lang ?? "ar");
  useEffect(() => {
    setReviewsLang(lang ?? pickReviewsLang(new URLSearchParams(window.location.search).get("lang")));
  }, [lang]);
  const reviewsText = reviewsStrings(reviewsLang);
  const policyText = policyStrings(reviewsLang);

  // ✅ Prefer context over props (new logic)
  const contextSettings = useSettingsData();
  const settings = contextSettings || settingsData;

  const phone = contactPhone(settings);
  const siteName = settings?.name || "Business Platform";
  const year = new Date().getFullYear();

  const hasFacebook = Boolean(settings?.facebook_link);
  const hasInstagram = Boolean(settings?.instagram_link);
  const hasTiktok = Boolean(settings?.tiktok_link);

  return (
    // Room at the end for the floating buttons and the product page's buy bar: src/styles/floating-room.css
    // (it replaced a 288px padding on phone product pages that only arrived after the footer loaded).
    <footer
      className={cn(
        "ct-footer mt-10 border-t border-white/10 bg-black/95 text-white",
        "backdrop-blur",
      )}
    >
      <div className="ct-footer__inner container mx-auto px-4 py-8 md:py-10">
        {/* Top row: logo + name + socials */}
        <div className="flex flex-col gap-6 md:flex-row md:items-center md:justify-between">
          {/* Brand block */}
          <div className="ct-footer__brand flex items-center gap-3">
            {settings?.logo && (
              <div
                // The platform's "no image" picture is not a logo: the themes leave it out (shell.css)
                data-placeholder={isPlaceholderImage(settings.logo) ? "" : undefined}
                className="ct-footer__logo relative h-10 w-10 overflow-hidden rounded-xl bg-white/5 ring-1 ring-white/10">
                <Image
                  src={settings.logo}
                  alt={`شعار ${siteName}`}
                  fill
                  sizes="40px"
                  className="object-contain p-1.5"
                />
              </div>
            )}

            <div className="space-y-1">
              <h4 className="ct-footer__name text-sm font-semibold tracking-wide text-[var(--main-color)]">
                {siteName}
              </h4>
              {settings?.about_us && (
                <p className="ct-footer__about max-w-md text-xs leading-relaxed text-gray-300">
                  {settings.about_us}
                </p>
              )}
              {phone && (
                <div className="ct-footer__contact flex flex-wrap gap-2 text-xs text-gray-400">
                  <Phone size={12} className="mt-0.5" />
                  {phone.split(" ").map((p: string) => (
                    <a key={p} href={`tel:${p}`} className="hover:text-white">
                      {p}
                    </a>
                  ))}
                </div>
              )}
              {settings?.contact_email && (
                <div className="ct-footer__contact flex items-center gap-2 text-xs text-gray-400">
                  <Mail size={12} className="shrink-0" />
                  <a
                    href={`mailto:${settings.contact_email}`}
                    className="hover:text-white"
                  >
                    {settings.contact_email}
                  </a>
                </div>
              )}
              {settings?.full_address && (
                <div className="ct-footer__contact flex items-start gap-2 text-xs text-gray-400">
                  <MapPin size={12} className="mt-0.5 shrink-0" />
                  <span>{settings.full_address}</span>
                </div>
              )}
            </div>
          </div>

          {/* Socials */}
          {(hasFacebook || hasInstagram || hasTiktok) && (
            <div className="ct-footer__social flex items-center gap-3">
              <span className="text-xs text-gray-400 max-md:hidden">
                تابعنا على
              </span>
              <div className="flex gap-2">
                {hasFacebook && (
                  <a
                    href={settings.facebook_link}
                    target="_blank"
                    rel="noreferrer"
                    aria-label="Visit our Facebook page"
                    className="flex h-9 w-9 items-center justify-center rounded-full border border-white/10 bg-white/5 text-gray-200 transition-all duration-200 hover:border-[var(--main-color)] hover:bg-[var(--main-color)]/15 hover:text-[var(--main-color)]"
                  >
                    <Facebook size={18} />
                  </a>
                )}
                {hasInstagram && (
                  <a
                    href={settings.instagram_link}
                    target="_blank"
                    rel="noreferrer"
                    aria-label="Visit our Instagram page"
                    className="flex h-9 w-9 items-center justify-center rounded-full border border-white/10 bg-white/5 text-gray-200 transition-all duration-200 hover:border-[var(--main-color)] hover:bg-[var(--main-color)]/15 hover:text-[var(--main-color)]"
                  >
                    <Instagram size={18} />
                  </a>
                )}
                {hasTiktok && (
                  <a
                    href={settings.tiktok_link}
                    target="_blank"
                    rel="noreferrer"
                    aria-label="Visit our TikTok page"
                    className="flex h-9 w-9 items-center justify-center rounded-full border border-white/10 bg-white/5 text-gray-200 transition-all duration-200 hover:border-[var(--main-color)] hover:bg-[var(--main-color)]/15 hover:text-[var(--main-color)]"
                  >
                    {/* lucide has no TikTok icon; same one as the dashboard settings page */}
                    <svg viewBox="0 0 448 512" width="16" height="16" fill="currentColor" aria-hidden="true">
                      <path d="M448 209.9a210.1 210.1 0 0 1-122.8-39.3v178.8A162.6 162.6 0 1 1 185 188.3v89.9a74.6 74.6 0 1 0 52.2 71.2V0h88a121.2 121.2 0 0 0 1.9 22.2 122.2 122.2 0 0 0 53.9 80.2 121.4 121.4 0 0 0 67 20.1z" />
                    </svg>
                  </a>
                )}
              </div>
            </div>
          )}
        </div>

        {/* Bottom bar: rights + version */}
        <div className="ct-footer__bottom mt-6 border-t border-white/10 pt-4">
          <div className="ct-footer__row flex flex-col items-center justify-between gap-3 text-xs text-gray-400 md:flex-row">
            <p className="text-center md:text-right">
              © {year} {siteName}. جميع الحقوق محفوظة.
            </p>

            {/* "Share your feedback" form (openspec/changes/store-reviews; one text link in every theme, Classic included)
                and the store policy pages (phase 5 + 5b, owner T1: every theme, Classic included), text links only */}
            <nav
              aria-label={policyText.footerNav}
              lang={reviewsLang}
              className="ct-footer__links flex flex-wrap items-center justify-center gap-x-4 gap-y-2"
            >
              <a
                href={reviewsHref(reviewsLang)}
                hrefLang={reviewsLang}
                className="ct-footer__reviews hover:text-white underline-offset-4 hover:underline"
              >
                {reviewsText.footerLink}
              </a>
              {POLICY_PAGES.map(({ key }) => (
                <a
                  key={key}
                  href={policyHref(key, reviewsLang)}
                  hrefLang={reviewsLang}
                  className="ct-footer__policy hover:text-white underline-offset-4 hover:underline"
                >
                  {policyText.names[key]}
                </a>
              ))}
            </nav>

            {appVersion && (
              <div className="ct-footer__version flex items-center gap-2">
                <span className="inline-flex h-2 w-2 rounded-full bg-[var(--main-color)]" />
                <span className="rounded-full bg-white/5 px-3 py-1 text-[11px] font-medium text-gray-200">
                  الإصدار {appVersion}
                </span>
              </div>
            )}
          </div>
          <PoweredBy lang={reviewsLang} />
        </div>
      </div>
    </footer>
  );
}
