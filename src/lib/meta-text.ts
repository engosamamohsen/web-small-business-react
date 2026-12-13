// ─── Page descriptions for search results and link previews (owner decision 2026-11-23) ───────────
//
// Google shows about 155 characters of a page's description. The home page used the store's whole
// "about us" (510 characters on emandbuild.com) and product pages cut theirs mid-word at 160. Every
// page (src/components/SEO.astro, all themes) now passes through clampDescription(): one line, at
// most 155 characters, cut after a whole word, with "…" when something was cut.

export const DESCRIPTION_MAX = 155;

export function clampDescription(text: string | null | undefined, max = DESCRIPTION_MAX): string {
    const clean = (text ?? "").replace(/<[^>]*>/g, " ").replace(/\s+/g, " ").trim();
    if (clean.length <= max) return clean;
    const room = clean.slice(0, max - 1); // leave room for "…"
    const lastSpace = room.lastIndexOf(" ");
    // Cut at the last whole word, unless that loses most of the text (one very long word)
    const cut = lastSpace > max * 0.6 ? room.slice(0, lastSpace) : room;
    return `${cut.replace(/[\s،,.;:\-–—]+$/u, "")}…`;
}

// ─── Product page title and description (SEO round 3, owner approval 2026-12-13) ─────────────────
//
// Search Console (2026-12-13) showed product pages ranking on page one with few clicks. Two causes:
// - Titles: Google shows about 60 characters. A short name ("كيلو فلفل") said nothing about the store, and a
//   long one (emandbuild.com, up to 109 characters) was cut by Google mid-word. Now: "name | store" when it
//   fits, the name alone when only that fits, and a long name shortened to 65 characters by dropping middle
//   parts: it keeps its first part (what the product is), its last part and the numbers (size, amps, amount)
//   that tell variants apart, so "…، 10 كيلو - شدة التيار - 20 أمبير" becomes "…، 10 كيلو - 20 أمبير".
//   The page's <h1>, the Product JSON-LD and the address keep the full name.
// - Descriptions: some product texts start with emoji and headings ("⭐ المميزات الأساسية: 🛡️ …") or only
//   repeat the name ("… — متوفر لدى Emand Construction."). Emoji, bullets and a leading heading are removed;
//   a text with nothing beyond the name gets a short factual sentence (store and category, no promises).
//   A clean description is passed on unchanged (SEO.astro still clamps it to 155 characters).

export const TITLE_MAX = 60;
/** A shortened product name may run a little longer: Arabic letters are narrow, Google shows about 600 pixels. */
export const LONG_TITLE_MAX = 65;

const oneLine = (text: string | null | undefined): string =>
    (text ?? "").replace(/<[^>]*>/g, " ").replace(/\s+/g, " ").trim();

/**
 * A product name of at most `max` characters: its parts (split at "،", ",", " - ", " | ") are kept from the
 * first and the last, then the middle ones that fit (those with a number first). A name whose first and last
 * parts alone are too long is cut at its last whole word.
 */
export function shortenTitle(name: string, max = TITLE_MAX): string {
    const clean = oneLine(name);
    if (clean.length <= max) return clean;
    // Separator before each part: "، " after a comma, " - " around a dash or bar; the first part has none
    const pieces = clean.split(/(\s*[،,]\s*|\s+[-–—|]\s+)/u);
    const parts: { sep: string; text: string }[] = [{ sep: "", text: pieces[0].trim() }];
    for (let i = 1; i < pieces.length; i += 2) {
        const text = (pieces[i + 1] ?? "").trim();
        const mark = pieces[i].trim();
        if (text) parts.push({ sep: mark === "،" || mark === "," ? `${mark} ` : ` ${mark} `, text });
    }
    const join = (list: { sep: string; text: string }[]) => list.map((p, i) => (i === 0 ? p.text : p.sep + p.text)).join("");
    if (parts.length >= 2) {
        const first = parts[0];
        const last = parts[parts.length - 1];
        if (join([first, last]).length <= max) {
            // Middle parts with a number (10 كيلو, 150.6 مم) tell variants apart: they are tried before the ones
            // without (a label such as "شدة التيار", a colour), and the kept ones stay in the name's order.
            const middles = parts.slice(1, -1).map((part, index) => ({ part, index }));
            const order = [...middles].sort((a, b) => Number(/\d/.test(b.part.text)) - Number(/\d/.test(a.part.text)) || a.index - b.index);
            const kept = new Set<number>();
            const build = (extra?: number) =>
                join([first, ...middles.filter((m) => kept.has(m.index) || m.index === extra).map((m) => m.part), last]);
            for (const { index } of order) {
                if (build(index).length <= max) kept.add(index);
            }
            return build();
        }
    }
    const room = clean.slice(0, max + 1);
    const lastSpace = room.lastIndexOf(" ");
    return clean.slice(0, lastSpace >= max * 0.5 ? lastSpace : max).replace(/[\s،,.;:\-–—|(]+$/u, "");
}

/** The <title> of a product page: "name | store" when it fits in 60 characters, else the (shortened) name. */
export function productMetaTitle(name: string | null | undefined, storeName: string | null | undefined): string {
    const product = oneLine(name);
    const store = oneLine(storeName);
    if (!product) return store ? `تفاصيل المنتج | ${store}` : "تفاصيل المنتج";
    const withStore = `${product} | ${store}`;
    if (store && withStore.length <= TITLE_MAX) return withStore;
    return shortenTitle(product, LONG_TITLE_MAX);
}

// Emoji and pictographs, their variation selectors / joiners / skin tones, and keycap marks
const EMOJI = /[\p{Extended_Pictographic}\u{1F1E6}-\u{1F1FF}\u{1F3FB}-\u{1F3FF}\uFE0E\uFE0F\u200D\u20E3]/gu;
const BULLETS = /\s*[•●▪◦‣∙]\s*/gu;
// A heading at the very start of the text ("⭐ المميزات الأساسية:", "المميزات والمواصفات الأساسية:", "الوصف:")
const LEADING_HEADING = /^(?:(?:ال)?مميزات(?: و?(?:ال)?مواصفات)?(?: (?:ال)?أساسية)?(?: (?:ال)?منتج| للمنتج)?|(?:ال)?مواصفات(?: و?(?:ال)?مميزات)?(?: (?:ال)?أساسية| (?:ال)?منتج)?|الوصف|وصف (?:ال)?منتج|نبذة عن (?:ال)?منتج)\s*[:：\-–—]\s*/u;

/** A product description made fit for search results (before SEO.astro clamps it to 155 characters). */
export function productMetaDescription(input: {
    description: string | null | undefined;
    name: string | null | undefined;
    storeName: string | null | undefined;
    categoryName?: string | null;
    food: boolean;
}): string {
    const name = oneLine(input.name);
    const store = oneLine(input.storeName);
    const original = oneLine(input.description);
    let text = original
        .replace(EMOJI, " ")
        .replace(BULLETS, "، ")
        .replace(/\s+/g, " ")
        .replace(/\s+([،,.:;])/gu, "$1")
        .replace(/:،/gu, ":")
        .replace(/([.!?؟])،/gu, "$1")
        .replace(/،(\s*،)+/gu, "،")
        .replace(/^[\s،,.:;\-–—]+/u, "")
        .trim();
    text = text.replace(LEADING_HEADING, "").replace(/^[\s،,.:;\-–—]+/u, "").trim();

    // What the text says beyond the product's own name
    const rest = (name && text.startsWith(name) ? text.slice(name.length) : text)
        .replace(/^[\s.،,:;\-–—]+/u, "")
        .replace(/^متوفرة? (?:لدى|في|عند)\s.*$/u, "");
    const informative = rest.replace(/[\s.،,:;\-–—]/gu, "").length >= 25;
    if (text && informative) return text;

    if (!name) return text || "عرض تفاصيل ومواصفات المنتج";
    const category = oneLine(input.categoryName);
    const from = store ? ` من ${store}` : "";
    if (input.food) {
        return `${name}${from}${category ? `، من قسم ${category}` : ""}. اطلبه أونلاين بسهولة.`;
    }
    return `${name}${from}${category ? ` في قسم ${category}` : ""}. تسوّق أونلاين واطلب بسهولة.`;
}
