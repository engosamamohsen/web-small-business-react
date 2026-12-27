import type { APIRoute } from "astro";
import { fetchSettings } from "@/hooks/fetchSettings";
import { publicData } from "@/lib/public-data";
import { CATEGORIES_URL } from "@/lib/category/category-products";
import { menuCategoriesFrom, menuSettingsFrom } from "@/lib/category/menu-layout";

// The categories of the menu panel on pages that don't print it (cart, reviews…): asked for only when a shopper taps
// the menu tab there (src/lib/category/menu-here.ts). Tenant-aware through Astro.locals.apiBase like every SSR page.
export const prerender = false;

const answer = (status: number, body: unknown, cache: string) =>
    new Response(JSON.stringify(body), { status, headers: { "Content-Type": "application/json", "Cache-Control": cache } });

export const GET: APIRoute = async ({ locals }) => {
    try {
        const [response, settings] = await Promise.all([
            publicData(locals.apiBase, CATEGORIES_URL),
            fetchSettings(undefined, false, locals.apiBase).catch(() => null),
        ]);
        const categories = menuCategoriesFrom(response);
        if (!categories.length) return answer(502, { error: "menu unavailable" }, "no-store");
        // Per store (per host), so only the browser may cache it
        return answer(200, { categories, subDisplay: menuSettingsFrom(settings?.data).subcategories }, "private, max-age=300");
    } catch (error) {
        console.error("[menu-categories] could not load the categories", error);
        return answer(502, { error: "menu unavailable" }, "no-store");
    }
};
