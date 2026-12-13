// "Powered by CashierThru" line in every store footer, all 8 themes, Classic included (owner's decision,
// 2026-12-13). Subtle on purpose: it must never compete with the store's own name and logo.
// rel="nofollow": the same link on every page of every store would look like a paid sitewide link to Google.
// noopener noreferrer: the shopper's store tab stays safe and on the store.

export type PoweredByLang = "ar" | "en";

export const POWERED_BY = {
    ar: { href: "https://cashierthru.com", lead: "مدعوم من", brand: "كاشير ثرو" },
    en: { href: "https://cashierthru.com/en", lead: "Powered by", brand: "CashierThru" },
} as const;

export default function PoweredBy({ lang = "ar" }: { lang?: PoweredByLang }) {
    const text = POWERED_BY[lang] ?? POWERED_BY.ar;
    return (
        <p className="ct-footer__powered mt-4 text-center text-[11px] text-gray-400" lang={lang} dir={lang === "en" ? "ltr" : "rtl"}>
            <a
                href={text.href}
                target="_blank"
                rel="nofollow noopener noreferrer"
                hrefLang={lang}
                className="underline-offset-4 hover:text-white hover:underline"
            >
                {text.lead} <span className="font-semibold">{text.brand}</span>
            </a>
        </p>
    );
}
