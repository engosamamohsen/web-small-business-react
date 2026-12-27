import { describe, expect, it } from "vitest";
import { buildStoreOrganization } from "@/lib/seo";

// Rich Results Test 2026-12-01 (emandbuild.com, roka.cashierthru.com): the Organization lacked addressCountry
// and image. Only the store's own data is used: no city, postal code or photo is invented.
const origin = "https://shop.test";
const settings = (extra: Record<string, unknown> = {}) =>
    ({ name: "Emad Build", logo: "https://admin-x.test/image/setting/logo.png", ...extra }) as any;

describe("store Organization address and image", () => {
    it("adds addressCountry EG to the store's own address, tidied", () => {
        const org = buildStoreOrganization(settings({ full_address: " 48 شارع حسن منصور ،\r\n مصر الجديدة " }), origin);
        expect(org.address).toEqual({ "@type": "PostalAddress", streetAddress: "48 شارع حسن منصور ، مصر الجديدة", addressCountry: "EG" });
        expect(org.address).not.toHaveProperty("addressLocality");
        expect(org.address).not.toHaveProperty("postalCode");
    });

    it("sends no address when the store has none", () => {
        for (const full_address of [null, undefined, "", "   "]) {
            expect(buildStoreOrganization(settings({ full_address }), origin)).not.toHaveProperty("address");
        }
    });

    it("uses the real logo as the logo and image, never a placeholder", () => {
        const org = buildStoreOrganization(settings(), origin);
        expect([org.logo, org.image]).toEqual(["https://admin-x.test/image/setting/logo.png", "https://admin-x.test/image/setting/logo.png"]);
        // Laravel sends image/no_image.png for a store without a logo (SettingProfile::getLogoAttribute)
        for (const logo of ["https://admin-x.test/image/no_image.png", "https://x.test/images/placeholder.svg", null, ""]) {
            const none = buildStoreOrganization(settings({ logo }), origin);
            expect(none).not.toHaveProperty("logo");
            expect(none).not.toHaveProperty("image");
        }
    });
});

// Website settings → Orders & WhatsApp (owner 2026-12-26): a hidden number is not sent to Google either
describe("store Organization with hidden numbers", () => {
    const both = { phone: "01011112222", whatsapp_phone: "01093341796" };

    it("sends both numbers by default and leaves out the hidden one", () => {
        const phoneOf = (extra: Record<string, unknown>) => {
            const org = buildStoreOrganization(settings({ ...both, ...extra }), origin) as any;
            return [org.telephone, org.contactPoint?.telephone];
        };
        expect(phoneOf({})).toEqual(["01011112222", "01093341796"]);
        expect(phoneOf({ hide_phone: true })).toEqual([undefined, "01093341796"]);
        expect(phoneOf({ hide_whatsapp_button: true })).toEqual(["01011112222", undefined]);
    });
});
