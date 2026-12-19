# Privacy shield: what tracking tags may see

Step 1 of the privacy fix (plan: Laravel repo, `docs/storefront-privacy-fix-plan.md`). Merchants add their own tags in the dashboard (Google Analytics,
Tag Manager, Meta, TikTok, Clarity, pasted code). Those scripts read the address bar, the previous page and clicked links **by themselves**, so
cleaning our own events is not enough. The shield cleans those three sources before any tag starts.

| File (`src/lib/privacy`) | Job |
|---|---|
| `shield.client.js` | The inline script, printed as the **first script in `<head>`** by `Layout.astro` |
| `shield.ts` | Decides which pages get it, which companies may get an ad click number, and what the server may print |
| `private-pages.ts` | Pages that carry no tag of any company: `/shop`, `/order`, `/user`, `/auth`, `/booking`, `/book`, `/track` |
| `search-cookie.ts` | Search words for Reload and Back, in a cookie that page scripts cannot read |
| `current-search.ts` | How the shop's own code reads the query. **Use `currentSearch()`, never `window.location.search`,** on pages with tags |

A page without tags (a store that added none, and every private page) gets no shield.

**Private means the address the visitor sees.** An expired store answers `/booking/<key>` with the "unavailable" page through a rewrite, and the
address bar still shows the key. Always ask `isPrivatePage(Astro)`, which also checks `Astro.originPathname`, never the path of the page being drawn.

## What stays in the address

`category`, `sub_category`, `page`, `limit`, `min_price`, `max_price`, `sort`, `view`, `offer`, `lang`, `branch`, `ct_debug`, `theme_preview`,
`utm_source`, `utm_medium`, `utm_campaign`, `utm_content`, `utm_term`, `utm_id`, `gad_campaignid` and `find=1`. Each has a strict format; category names and campaign labels that contain a phone or an email are
removed. `gad_campaignid` is Google's own campaign number: digits only, refused when it is a phone with its country code.

**What counts as a phone:** Egyptian mobiles, any number with `0`, `00` or `+` in front (9 digits or more), Arab mobiles with their country code, and
14-digit Egyptian national numbers, also in Arabic digits or split by spaces, dots or dashes. Years, dates, prices and advertising campaign numbers
stay. **Limits:** an 8-digit landline without its `0` looks like a date and stays; a 10-digit campaign number starting with 10, 11, 12 or 15 looks like a mobile and goes.

- **Search words (`q`)** leave the address and stay in the browser's history entry, so search, pages, sort, Back and reload keep working.
  - The address shows `?find=1` in their place, so a search page is still recognisable and has its own address. The name `find` is on purpose not
    one of the names Google Analytics reads as site search (`q`, `s`, `search`, `query`, `keyword`).
  - The server keeps the browser's last search in the `HttpOnly` session cookie `ct_search` (only in stores with tags). On `/?find=1` the middleware puts
    the words back inside the request, so **Reload and Back draw the search in one load**. The shield gets a short code of the words, never the words.
  - When the cookie holds another search (two tabs, older Back steps), the shield stops the page before any tag starts and asks for the right one:
    two loads, as before, but nothing is counted twice. Also in Safari 14 and older, which lack the modern "navigation" entry.
  - A copied `/?find=1` link shows the plain page, never somebody's last search.
  - In-page `#` links keep the search. Every history entry carries `ctKept`; an entry with no state at all is a new one made by such a link.
  - After a search the address bar may already show the address you want to open, and the browser would only scroll. Shop code that opens its own
    address from a list must use `openAddress()` (the filter's Clear button does).
- **Everything else is dropped**, including `gad_source`.

**Adding a page parameter?** Add it to `SAFE` in `shield.client.js` and `SHOP_PARAMS` in `shield.ts` (a unit test compares them). Never add one
that can hold a name, phone, email, key or free text.

## Previous page

Other websites by domain only, our private pages never, our other pages cleaned. Visits from phone apps keep the app's name
(`android-app://com.google.android.gm/`) and lose everything after it. Any other kind of address gives nothing.

## Signing in with Google or Facebook

The link names only the cleaned address, because tags read clicked links. The search words wait in this tab (`sessionStorage`, key `ct_return`, at most
30 minutes, read once) and the customer returns to the same search.

## Ad click numbers (owner's decision V5, 2026-12-17)

They leave the address, and each goes only to the company that created it, stored the way that company's own tag stores it. First-party, this host
only, at most 90 days. No number is kept when the store has no tag of that company. Tag Manager may hold any company's tag, so with it
all of them are stored, each only where its own company looks.

| Parameter | Why it is needed | Who receives it | How |
|---|---|---|---|
| `gclid` | Google Ads: which ad click led to the visit | The merchant's Google tags | Cookie `_gcl_aw`, and Google's own `set page_location` command before Google Analytics starts |
| `wbraid`, `gbraid` | The same for Google ads in or to iPhone apps, where Google sends no `gclid` | The merchant's Google tags | Cookies `_gcl_gb` and `_gcl_ag` (as Google's own tag writes them), and the same command |
| `fbclid` | Meta Ads: which ad click led to the visit | The merchant's Meta pixel | Cookie `_fbc` (Meta's documented format) |
| `ttclid` | TikTok Ads: the same | The merchant's TikTok pixel | Cookie `ttclid` and the tab's `tt_adInfo` |

**Consent.** A click number identifies an ad click, so it is not treated as harmless:

- With the browser's **Global Privacy Control** signal on, none is stored or handed over.
- When the merchant's own consent tool says `ad_storage: "denied"` (Google's `gtag('consent', ...)` command), the numbers just stored are deleted at
  once, and stored again only when it says `granted` on the page where the visitor arrived. An agreement given on a later page starts with the next ad
  click. Consent withdrawn later (`update`) removes them as well. A rule limited to some countries (`region`) is left to Google.
- The same two refusals also stop the tags themselves: `docs/marketing-events.md`, "When a visitor refused".
- CashierThru has **no consent bar of its own yet** (step 2 of the plan). Until then, in a store without a consent tool, the numbers are stored
  as they are today.

With Tag Manager, Google Analytics has its own channel (`ctLayer`, see `docs/marketing-events.md`): it gets the same command, and consent commands
from `dataLayer` are passed on to it.

The `set page_location` command is visible in `dataLayer`, and the cookies are visible to every script of the page: other companies' standard tags do not
read them, a merchant's own script could.

Any other click number (`msclkid`, `dclid`, `gclsrc`, ...) is dropped.

Shop events (view item, cart, checkout, purchase): `docs/marketing-events.md`.

## What it protects against

- Search words, typed phones, reset codes, booking keys, order numbers and emails in the page address, the previous page, page links and the tags' automatic events.
- The private address of the other site the visitor came from (only its domain name is kept).
- WhatsApp, phone and email links: tags listening for clicks see only the company or the kind
  (`https://wa.me/`, `https://api.whatsapp.com/send`, `tel:`, `mailto:`), never the number or the message. Click rules keep working.
- Everything typed or shown on private pages, because no tag is there.
- Clarity records the page itself, so it is not loaded on search pages, where the page shows the visitor's words.

## What it cannot protect against

A merchant's pasted code and anything inside their Tag Manager is **their own program running in the page**. On public pages it can still:

- read what the page shows, and what a visitor types in the search box or a review form;
- read cookies and browser storage that are not `HttpOnly`, including the ad click cookies above and the saved name and phone of the guest cart;
- read the original address from the browser's own timing records (`performance`), or the history entry;
- load any other script, including another company's tag or a screen recorder;
- read the search words that wait in the tab during a Google or Facebook sign-in;
- turn on "automatically detected user data" in Google or "advanced matching" in Meta and TikTok.

No script on the same page can stop that. The real controls are: no tags on private pages (done), checking pasted code before allowing it, or a
content security policy that limits which companies a page may contact.
