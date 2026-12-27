// Store policy pages: load one page from the store API (GET v1/store-pages/{page}?lang=), or build a short,
// true fallback from the store's settings when the API fails, is slow or is an older server without the
// endpoint. The page is never empty (owner rule 6, docs/seo-r3-and-return-policy-plan.md).

import { fetchHook } from "@/hooks/fetch-hook";
import { policyPath, policyStrings, type PolicyLang, type PolicyPageKey } from "./strings";

export interface PolicySection {
    title: string | null;
    items: string[];
}

export interface PolicyBlock {
    title: string;
    items: string[];
}

/** What the page shows. `fallback` = built here because the store API did not answer. */
export interface PolicyPageData {
    page: PolicyPageKey;
    lang: PolicyLang;
    title: string;
    description: string;
    updatedAt: string | null;
    summary: string[];
    sections: PolicySection[];
    note: string | null;
    collects: PolicyBlock | null;
    contact: PolicyBlock;
    fallback: boolean;
}

/** The page waits at most this long for the store API; slower = the fallback text. */
export const POLICY_TIMEOUT_MS = 4_000;

const isText = (v: unknown): v is string => typeof v === "string" && v.trim() !== "";
const texts = (v: unknown): string[] => (Array.isArray(v) ? v.filter(isText).map((s) => s.trim()) : []);

function block(v: any): PolicyBlock | null {
    if (!v || typeof v !== "object") return null;
    const items = texts(v.items);
    return isText(v.title) && items.length ? { title: v.title.trim(), items } : null;
}

/**
 * The API answer as page data, or null when it is not usable (wrong page, no body at all): the caller then
 * shows the fallback. Unknown extra keys (google_returns, store, …) are ignored: the page never prints them
 * and never turns them into structured data.
 */
export function normalizePolicyPage(raw: any, page: PolicyPageKey, lang: PolicyLang): PolicyPageData | null {
    if (!raw || typeof raw !== "object" || raw.page !== page) return null;
    const sections: PolicySection[] = Array.isArray(raw.sections)
        ? raw.sections
              .map((s: any) => ({ title: isText(s?.title) ? s.title.trim() : null, items: texts(s?.items) }))
              .filter((s: PolicySection) => s.items.length > 0 || s.title)
        : [];
    const summary = texts(raw.summary);
    if (!sections.length && !summary.length) return null;
    if (!isText(raw.title)) return null;

    return {
        page,
        lang,
        title: raw.title.trim(),
        description: isText(raw.description) ? raw.description.trim() : "",
        updatedAt: isText(raw.updated_at) && /^\d{4}-\d{2}-\d{2}$/.test(raw.updated_at) ? raw.updated_at : null,
        summary,
        sections,
        note: isText(raw.note) ? raw.note.trim() : null,
        collects: block(raw.collects),
        contact: block(raw.contact) ?? { title: policyStrings(lang).contactTitle, items: [] },
        fallback: false,
    };
}

/** The store details the fallback can show (from v1/setting-profile; any of them may be missing). */
export interface PolicyStoreDetails {
    name?: string | null;
    full_address?: string | null;
    phone?: string | null;
    whatsapp_phone?: string | null;
    contact_email?: string | null;
    /** The owner hid these on the website (Website settings → Orders & WhatsApp). */
    hide_phone?: boolean | null;
    hide_whatsapp_button?: boolean | null;
}

/** A short page that is true for every store: the page name, a note, general lines and the contact details. */
export function fallbackPolicyPage(page: PolicyPageKey, lang: PolicyLang, store: PolicyStoreDetails | null | undefined): PolicyPageData {
    const t = policyStrings(lang);
    const clean = (v: unknown) => (isText(v) ? v.replace(/\s+/g, " ").trim() : null);
    const name = clean(store?.name) ?? "";
    const contact: string[] = [];
    const add = (label: string, value: string | null) => value && contact.push(`${label} ${value}`);
    add(t.contact.name, name || null);
    add(t.contact.address, clean(store?.full_address));
    const phone = store?.hide_phone === true ? null : clean(store?.phone);
    add(t.contact.phone, phone);
    const whatsapp = store?.hide_whatsapp_button === true ? null : clean(store?.whatsapp_phone);
    if (whatsapp !== phone) add(t.contact.whatsapp, whatsapp);
    add(t.contact.email, clean(store?.contact_email));

    return {
        page,
        lang,
        title: t.names[page],
        description: t.description[page](name),
        updatedAt: null,
        summary: [],
        sections: [{ title: null, items: [...t.fallbackLines[page]] }],
        note: t.fallbackNote,
        collects: null,
        contact: { title: t.contactTitle, items: contact },
        fallback: true,
    };
}

/** The page from the store API, or the fallback. Never throws. */
export async function loadPolicyPage(
    apiBase: string | undefined,
    page: PolicyPageKey,
    lang: PolicyLang,
    store: PolicyStoreDetails | null | undefined,
    timeoutMs = POLICY_TIMEOUT_MS,
): Promise<PolicyPageData> {
    try {
        const res = await fetchHook({ url: `v1/store-pages/${page}?lang=${lang}`, init: {}, baseUrl: apiBase, timeoutMs });
        const data = res.ok ? normalizePolicyPage(res.data?.data, page, lang) : null;
        if (data) return data;
    } catch {
        // the fallback below
    }
    return fallbackPolicyPage(page, lang, store);
}

/** The address of a page on this site, as the canonical names it (Arabic: no parameter). */
export function policyCanonical(origin: string, page: PolicyPageKey, lang: PolicyLang): string {
    return `${origin}${policyPath(page)}${lang === "en" ? "?lang=en" : ""}`;
}
