// What the Glow and Barber home pages share: the services shown first, the intro line, the opening photo,
// the branches and the one button shown when there are no services to pick.
import { homeAreas } from "@/lib/booking/home";
import { t } from "@/lib/booking/strings";
import { groupByCategory } from "@/lib/booking/totals";
import type { BookingCatalog } from "@/lib/booking/types";
import { mapsLink, socialLinks, type GalleryPhoto, type StoreBranch } from "@/lib/showcase";
import { buildWhatsAppLink, contactPhone, floatingWhatsappNumber } from "@/lib/whatsapp-order";
import type { SettingsData } from "@/hooks/fetchSettings";

/** The same props as SalonThemeHome, so index.astro only chooses the page. */
export interface OwnHomeProps {
    settings: SettingsData | null;
    storeName: string;
    banners: Array<{ image?: string | null; title?: string | null }>;
    gallery: GalleryPhoto[];
    branches: StoreBranch[];
    booking: boolean;
    /** null when the services couldn't be loaded (the page still offers the book button). */
    catalog: BookingCatalog | null;
    hasProducts: boolean;
    /** Product photos for the opening when the store has no banner or gallery photo. */
    showcase?: string[];
}

/** Services shown per category before "كل الخدمات". */
export const PER_GROUP = 8;

export function ownHome(props: OwnHomeProps) {
    const { settings, banners, gallery, branches, booking, catalog, hasProducts, showcase = [] } = props;
    const groups = booking && catalog ? groupByCategory(catalog.categories, catalog.services) : [];
    const homeOffered = booking && catalog?.settings.home?.offered === true;

    const about = settings?.about_us?.trim() ?? "";
    const firstSentence = (about.replace(/\s+/g, " ").match(/[^.!؟?]+[.!؟?]?/) ?? [""])[0].trim();
    const lead = firstSentence.length > 140 ? `${firstSentence.slice(0, 138).trimEnd()}…` : firstSentence || (booking ? t.servicesIntro : "");

    const whatsapp = buildWhatsAppLink(floatingWhatsappNumber(settings));
    const address = settings?.full_address?.replace(/\s+/g, " ").trim();
    const places: StoreBranch[] = branches.length ? branches : address ? [{ id: 0, address, whatsappUrl: whatsapp, mapUrl: mapsLink({ address }) }] : [];

    // index.astro preloads this photo: keep the order (banner, gallery, product) the same there.
    const banner = banners.find((b) => b?.image);

    return {
        productsFirst: hasProducts && !booking,
        groups,
        hasMore: groups.some((g) => g.services.length > PER_GROUP),
        tabs: groups.length > 1,
        homeOffered,
        areas: homeOffered && catalog ? homeAreas(catalog.settings) : [],
        about,
        lead,
        showAbout: about !== "" && about.replace(/\s+/g, " ") !== lead,
        whatsapp,
        social: socialLinks(settings),
        phones: (contactPhone(settings) ?? "").split(/[\s,،/]+/).filter((p) => /^\+?\d{6,15}$/.test(p)).slice(0, 2),
        places,
        banner,
        photo: banner?.image ?? gallery[0]?.url ?? showcase[0] ?? null,
        // Without services to pick (booking off, none yet, or they couldn't be loaded): one clear button.
        action: booking
            ? { href: "/book", label: t.navBook, external: false }
            : hasProducts
              ? { href: "#products", label: "تسوّق الآن", external: false }
              : whatsapp
                ? { href: whatsapp, label: "تواصل على واتساب", external: true }
                : null,
    };
}
