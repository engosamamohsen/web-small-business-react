# Storefront themes

The store owner picks a theme in the dashboard (**Website settings**). The setting-profile API returns it
as `data.storefront_theme` (the backend registry is `App\Support\Storefront\StorefrontThemes`, see
`docs/storefront-themes.md` in the Laravel repo). Any store may use any theme; "For" below is who a
theme was made for, so the dashboard recommends it to them.

| Key | For | Home page |
|---|---|---|
| `classic` (default) | all stores | The original components, untouched |
| `studio` | online stores (electronics, gadgets) | A catalogue: search always open on phones, ruled category strip, whole products on white in joined cells; on phones one product per line so prices compare |
| `souq` | online stores (gifts, handmade) | A market stall: scalloped awning under the header, photos in pointed arches, gift-tag prices, every other product hung lower on phones |
| `fashion` | online stores (clothing, shoes, bags) | A lookbook: centred name, full-width photo with large words, category names without pictures, photos edge to edge, first product large |
| `furniture` | online stores (furniture, decor) | A showroom: wide room photo with a label card on it, light large titles, wide category photos, one wide piece beside a narrow one |
| `bistro` | restaurants, cafés | A printed menu: framed cover, titles between rules, sticky category names, rows with dotted leaders to the price (also in the "Sections" home) |
| `street` | fast food | A wall poster: checker band, round photo running off the edge, taped titles, outlined cards with sticker prices |
| `salon` | salons, services | Its own home page: arched photo beside the name, services as lines with small arched photos on phones, gallery, branches |
| `glow` | beauty, service | Its own home page (2026-12-24): petal-shaped photo beside a service picker that adds up price and time and opens `/book?service=…`, photo strip, products, home visits, about and branches, contact. Petal pink / raspberry, El Messiri + Readex Pro. Works without JavaScript |
| `barber` | men's barbershops | Its own home page (2026-12-24): navy shop sign, turning barber pole and photo; services as photo cards to tick (a category without photos becomes a price board), large photo wall, home visits, about and branches, contact. Navy / disinfectant blue, Changa + Alexandria. Glow is the women's beauty center one |

## Where things live

- `src/themes/registry.ts`: keys, fonts and the home-page layout of each theme. Keep the keys identical to
  the backend list (`registry.test.ts` pins them).
- `src/middleware.ts`: sets `Astro.locals.theme` from the settings, or from an owner's preview.
- `src/layouts/Layout.astro`: `<html data-theme>`, the theme's Google Fonts, and the preview bar.
- `src/styles/themes.css`: the tokens. The comment at the top lists all of them: colours per theme, and one shared scale
  (spacing `--t-sp-*`, type `--t-text-*`, 44px controls `--t-ctl`, radius, shadow, focus) plus `.ct-wrap`, `.ct-btn`,
  `.ct-field` and `.ct-panel`. Classic has no rules there: it is drawn by the components' own classes.
- `src/styles/shell.css`: the frame around every page: header, phone tab bar, floating buttons, footer.
- `src/components/Themed/`: the home-page parts (`ThemedHero`, `CategoryNav`, `ListFilters`, `ThemedProducts`) and
  `themed.css`: shared layout first, then one block per theme. `index.astro` uses them for every theme except Classic.
- `src/styles/dark-mode.css`: each theme's dark tokens.
- `src/layouts/ColorHandler.tsx` only sets the inline brand colours for Classic, so it doesn't override a
  theme's colours.

## Rules every theme but Classic follows

- **Phone and tablet tab bar** (`src/layouts/ShopTabBar.astro`, below 1024px): home, categories, helper or booking, cart,
  WhatsApp, each only when the store has it. It replaces the floating buttons there. Not on product, cart, checkout and
  booking pages, which have their own bottom bar. The WhatsApp number comes from `Astro.locals.floatingWhatsapp`.
- **From 1024px** the floating buttons are 44px rounds in the page's side padding (`--t-gutter`), never over a product.
- **Sort and price** (`ListFilters`): one line, the price range opens under it, applied filters are buttons that remove
  them. Same address parameters as Classic's `ProductFilters` (`filteredPageUrl` in `src/lib/products-query.ts`).
- **No photo, or a broken one:** the product's or category's first letter (`.ct-nophoto`); a banner without its photo is
  drawn as words only; a store without a logo shows its initial. `src/lib/placeholder-image.ts` knows the platform's
  own "no image" files.
- **No holes in the grid:** the last row's cards widen, and a card alone in its row lies down (`--c-dir`, `--c-img`).
- The app version is not shown to shoppers.

## Motion

Each theme names its motion in `registry.ts` (`motion`): `lift`, `rise`, `fade`, `pop`, or `none` for Classic, which must
behave exactly like the original storefront.

- `Layout.astro` prints `<html data-motion>` and an inline snippet that turns on `ct-motion` before first paint (not for
  Classic, not with reduced motion; it switches itself off after 4 s if the module never starts).
- Components mark what comes in with `data-reveal` (`revealProps(i)`, where `i` is the item's place in its row for the
  cascade) and sideways-scrolling rows with `data-reveal-group`.
- `src/components/motion/scroll-reveal.ts` flags marked elements as they scroll into view (`data-revealed="in"`, then
  `"done"` so hover transitions come back). It waits until an island has hydrated before touching its HTML, so React
  never sees a mismatch.
- `src/styles/themes.css` → Motion: what each preset looks like (start offset, blur, duration, easing, cascade step).
- `themed.css` → Motion: the hero's first-paint entrance and each theme's hover/press feedback. Switching banners animates
  with the theme's preset (`src/components/motion/presets.ts`).
- Without JavaScript, or with reduced motion, nothing is hidden.

## Preview

The dashboard's "Preview on my store" opens `/?theme_preview=<key>`. The middleware keeps the key in a
session cookie (`ct_theme_preview`) so the owner can browse in that theme; customers never see it.
`?theme_preview=off` ends it. Only known keys are accepted.

## Adding themes or a store type (e.g. real estate)

Add the keys here and in the backend registry (with the store types they suit). A new kind of page
content (for example property cards) gets its own variant under `src/components/Themed/` and a new
value in `ThemeLayout`. Existing themes keep working.

## Local development with several stores

```bash
PUBLIC_DEV_API_ORIGIN="http://admin-{tenant}.localhost:8001" PUBLIC_DEV_TENANT=moda \
NODE_OPTIONS="--require /path/to/localhost-dns.cjs" npx astro dev --port 3000
```

`http://moda.localhost:3000` then loads the local `moda` store, `http://nilebakery.localhost:3000` the
`nilebakery` store (`src/lib/config.ts → devApiOrigin`). Node on Windows can't resolve `*.localhost`, so
the preload maps it to 127.0.0.1 (Chrome and curl already do).



**Service photos (2026-12-24):** `GET v1/booking/services` sends `image` (or null) per service, uploaded in dashboard → Services. Every theme except Classic shows it on /services and the service page; Glow and Barber also on the home page.
