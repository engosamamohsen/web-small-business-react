// The order line under every final order button (owner decision T3, 2026-12-13): "By placing your order, you
// agree to our Terms & Conditions and Privacy Policy." The booking confirm button says "By confirming your booking,
// you agree to …" instead (variant="booking", owner 2026-12-13). Both names link to their page (a new tab, so the cart,
// checkout or booking form keeps what the customer typed). Text only: no checkbox, nothing blocks the order,
// the order request is unchanged. Used by Cart (WhatsApp and checkout buttons), Checkout and BookingWizard.

import { policyHref, policyStrings, type PolicyLang } from "@/lib/policy-pages/strings";
import { cn } from "@/utils/utils";

export default function PolicyNotice({
    lang = "ar",
    variant = "order",
    className,
}: {
    lang?: PolicyLang;
    /** "order": cart and checkout buttons; "booking": the booking confirm button. */
    variant?: "order" | "booking";
    className?: string;
}) {
    const t = policyStrings(lang);
    const words = variant === "booking" ? t.bookingNotice : t.notice;
    const link = (key: "terms" | "privacy") => (
        <a
            href={policyHref(key, lang)}
            target="_blank"
            rel="noopener"
            hrefLang={lang}
            className="font-semibold underline underline-offset-2 hover:text-[var(--main-color)] focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[var(--main-color)]"
        >
            {t.names[key]}
            <span className="sr-only"> {t.opensNewTab}</span>
        </a>
    );

    return (
        <p
            data-policy-notice={variant}
            lang={lang}
            dir={t.dir}
            className={cn("ct-policy-notice mt-3 text-center text-xs leading-relaxed text-[color:var(--t-muted,#5f6670)]", className)}
        >
            {words.before}
            {link("terms")}
            {words.and}
            {link("privacy")}
            {words.after}
        </p>
    );
}
