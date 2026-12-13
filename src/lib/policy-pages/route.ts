// Everything a policy page needs, loaded in the PAGE's frontmatter (src/pages/{return-policy,terms,privacy}.astro):
// response headers can only be set there, before the page starts streaming (a fallback page is never cached).
import type { AstroGlobal } from "astro";
import { fetchSettings } from "@/hooks/fetchSettings";
import { getSiteOrigin } from "@/lib/site-origin";
import { loadPolicyPage, policyCanonical, type PolicyPageData } from "./api";
import { pickPolicyLang, policyStrings, type PolicyLang, type PolicyPageKey } from "./strings";

export interface PolicyRouteProps {
    page: PolicyPageKey;
    lang: PolicyLang;
    data: PolicyPageData;
    settingsResponse: any;
    token: string | undefined;
    title: string;
    description: string;
    canonical: string;
}

export async function loadPolicyRoute(Astro: AstroGlobal, page: PolicyPageKey): Promise<PolicyRouteProps> {
    const token = Astro.cookies.get("app_token")?.value;
    const lang = pickPolicyLang(Astro.url.searchParams.get("lang"));
    const settingsResponse = await fetchSettings(token, false, Astro.locals.apiBase);
    const settingsData = settingsResponse?.data ?? null;
    const storeName: string = settingsData?.name || "";
    const data = await loadPolicyPage(Astro.locals.apiBase, page, lang, settingsData);

    // A fallback page is shown but never kept by a cache, so the real text is back on the next visit
    if (data.fallback) Astro.response.headers.set("Cache-Control", "no-store");

    return {
        page,
        lang,
        data,
        settingsResponse,
        token,
        title: storeName ? `${data.title} - ${storeName}` : data.title,
        description: data.description || policyStrings(lang).description[page](storeName),
        canonical: policyCanonical(getSiteOrigin(Astro.request, Astro.url), page, lang),
    };
}
