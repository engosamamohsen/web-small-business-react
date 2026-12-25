"use client";

import { useEffect } from "react";
import { useSettingsData } from "@/providers/SettingsProvider";
import { storeIconUrl } from "@/lib/responsive-image";

/**
 * FaviconHandler
 *
 * Runs on the client after hydration to update the browser favicon
 * to match settings.logo. This ensures even pages that don't pass
 * the favicon at SSR time get it updated dynamically.
 */
export default function FaviconHandler() {
    const settings = useSettingsData();

    useEffect(() => {
        const logoUrl = settings?.logo;
        if (!logoUrl) return;

        // Pages that print the store's icon already have these addresses: writing them again made the browser
        // download the icon a second time
        const icons = { icon: storeIconUrl(logoUrl), "apple-touch-icon": logoUrl };
        for (const [rel, href] of Object.entries(icons)) {
            let link = document.querySelector<HTMLLinkElement>(`link[rel="${rel}"]`);
            if (link?.href === href) continue;
            if (!link) {
                link = document.createElement("link");
                link.rel = rel;
                document.head.appendChild(link);
            }
            link.removeAttribute("type");
            link.href = href;
        }
    }, [settings?.logo]);

    return null;
}
