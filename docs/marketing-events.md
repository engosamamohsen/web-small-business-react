# Shop events for tracking tags

The cart, checkout, account and order pages carry no tracking tag (`docs/privacy-shield.md`). So the shop itself tells the store's tags what happened, with
the events below. Nothing about the customer is in them.

## The events

| Event | When | Google, data layer | Meta | TikTok |
|---|---|---|---|---|
| View item | A product page opens | `view_item` | `ViewContent` | `ViewContent` |
| Add to cart | The product was really added | `add_to_cart` | `AddToCart` | `AddToCart` |
| Remove from cart | The product was really removed | `remove_from_cart` | `RemoveFromCart` (custom) | none |
| Begin checkout | The order button is pressed with valid details, or the checkout page opens | `begin_checkout` | `InitiateCheckout` | `InitiateCheckout` |
| WhatsApp Order Initiated | The WhatsApp order button is pressed with valid details. **Not a sale** | `whatsapp_order_initiated` | `WhatsApp Order Initiated` (custom) | `WhatsAppOrderInitiated` (custom) |
| Purchase, website checkout | The store's server answered that it saved the order | `purchase` | `Purchase` | `CompletePayment` (TikTok's script sends it as `Purchase`) |

**What leaves:** product number, product name, price, quantity, value, currency (`EGP`) and a random event number. **A purchase is only the value, the
currency and a random number** (`transaction_id` / `event_id`, the same at every company). Never a name, phone, email, address, note or order number.

**How often**

- Each event goes out once. Events from pages without tags wait in the tab (`sessionStorage`, at most 30 minutes) for the next page with tags.
- Begin checkout and WhatsApp Order Initiated count once for the same cart in one tab.
- The purchase of a website order is sent once from `/order-received`. Reload, Back, a duplicated tab or a repeated answer add nothing.
- If the server did not save the order, the WhatsApp text still goes out as before, and **no purchase is counted**.

**`/order-received`** is a public page shown after a confirmed order, only in stores with tags. It shows "We received your order" and nothing about the customer
or the order. It is not in search engines.

## WhatsApp orders

A WhatsApp order is a purchase **only after the store accepted it in CashierThru** (order status 3, 4 or 5). Until then no company is told about a sale.

1. The server saves the order as "waiting" and answers with `purchase_key`, an encrypted key that shows nothing. The browser keeps it (`ct_waiting`, at most 5 orders, 30 days).
2. The customer sees `/order-ready`: "Your order is ready. Press Send in WhatsApp to complete your order." A Plus order, whose details the store already has, shows
   `/order-saved` with the old text. Neither address ever means a sale.
3. Pages with tags ask `POST v1/orders/purchase-status` when they open or are shown again, and every minute while visible (at most 30 times a page).
4. After the store accepted, the server answers with the total and a random-looking number, the same every time, so a lost answer can be asked again. The browser takes the
   order off its list under a lock shared by all tabs, then sends the purchase: **once**. Cancelled, unknown or old orders are forgotten.

**So the purchase is sent from the customer's next visit after acceptance, in the same browser.** A customer who never returns within 30 days is not counted. The sale is
reported at that moment, not at the time of the order. Only sending from the server could close this gap.
An order the system accepts by itself gets no key, so it is never counted. With a server that does not know `purchase_key` yet, WhatsApp orders are simply not counted.

### Cancelled orders

There is no "refund" or "cancelled" event: **a purchase that was already sent is never taken back**.

| What happens to the WhatsApp order | Purchases sent |
|---|---|
| Cancelled before the store accepted it | 0 |
| Accepted, then cancelled before the customer's browser asked | 0 |
| Accepted, purchase sent, then cancelled | 1. It stays in the ad reports, and nothing more is sent |
| Cancelled, the browser asked, then the store accepts it after all | 0. The browser already forgot the order |

A website order sends its purchase as soon as the server saved it, so cancelling it later changes nothing in the ad reports either.

## Who gets them

| The store has | What happens |
|---|---|
| IDs added in the dashboard (Google Analytics, Meta, TikTok, Clarity) | Sent straight to each ID, **with or without Tag Manager**. Nothing to set up |
| Tag Manager | The data layer is filled **as well**, for the merchant's own tags: conversions, remarketing, other IDs. An empty, broken or missing container changes nothing for the saved IDs |
| Pasted code that already sends an event itself | That event is not sent to that company again |
| Pasted pixel without its ID in the dashboard | Use the snippet below, or move the ID to the dashboard |
| Google Ads | Import the Google Analytics `purchase` as a conversion, or use Tag Manager or the snippet (a conversion needs the merchant's own label) |

## One sender per ID

**A saved ID gets its page view and the shop events above only from the shop.** A container (or pasted code) that repeats one of them to the same ID is
stopped. `one-sender.client.js` does this, the first script of the tags, only in stores with Tag Manager. In stores without it the tags work as before.

| Company | How a repeat is stopped | What the container can still do |
|---|---|---|
| Google Analytics | Our tag runs on its own channel, `window.ctLayer`. The container cannot load the saved ID again | Every other Google ID, Google Ads, remarketing |
| Meta | `fbq` sends our event names only to the container's own pixels | Its own pixels, and **other** events to the saved pixel |
| TikTok | The same with `ttq` | The same |
| Clarity | One project per page: the saved one. Our event names are ignored from others | Its own event names, in the saved project |

- **A container tag for the saved Google Analytics ID sends nothing to that ID**, not even the merchant's own events. A merchant who wants their own Google
  Analytics events from Tag Manager uses their own ID there, and does not save that same ID in the dashboard.
- The same event number goes to the data layer and to every company, but nothing here relies on it: the repeat is never sent. Google only documents
  removing repeated **purchases** with the same `transaction_id`.
- It prevents mistakes; it is not a security wall. It cannot see a tag that skips the companies' standard scripts: a Custom Image tag, a
  server-side container, a template that writes its own requests, or a company script loaded from another address.
- On `*.cashierthru.com` the saved Google ID also has its own channel next to **pasted** Google code (see "One visitor number per store"). Events that this
  code sends with its own `gtag()` then reach only its own IDs, no longer the saved one, which gets the shop's events instead.
- Pasted code that loads the saved Google ID itself, or calls `gtag()` without defining it, keeps the shared `dataLayer`. There, a Google tag with the
  same ID in the container can count twice. Pasted code that starts Meta, TikTok or Clarity itself is handled like a container.

## When a visitor refused

`consent.client.js`, the first script of the tags, respects a refusal that the page **already carries**. It asks the visitor nothing and has no setting.
Where nobody refused, every company gets the same events as before.

| Refusal | Google Analytics (saved ID) | Meta, TikTok (saved ID) | Clarity (saved ID) |
|---|---|---|---|
| Google's consent command, `ad_storage: "denied"` | Google's own consent mode: limited events, no cookie | Do not start, get nothing | Not concerned |
| Google's consent command, `analytics_storage: "denied"` | The same | Not concerned | Does not start, or stops; its cookies are removed |
| Global Privacy Control in the browser | Not loaded | Do not start, get nothing | Does not start |

- **Read from:** `dataLayer`, and Google's own consent record, which tools inside Tag Manager write to directly.
- **Before the tags start:** Meta, TikTok and Clarity start after the page is read to its end and Tag Manager has run or failed, because either may hold the refusal.
  If Tag Manager neither loads nor fails, they keep waiting; Google Analytics does not wait.
- **After the tags started:** the requests that a running tag still makes to that company are stopped from the moment of the refusal. What was sent before it stays sent.
- **Agreement later on the same page:** each company starts once, its page view first, then the shop events that waited, in order and once. Global Privacy Control
  cannot be taken back on the page.
- **The next page:** a refusal given with `update` is remembered in this tab (`ct_refused`, only the names of the refused permissions) until the visitor agrees, because a tool may speak late there.
- **A rule for some countries (`region`)** counts as a refusal until Google has worked out the visitor's country.

**It does not cover**

- Agreement on a later page: the events of earlier pages are not sent afterwards, a purchase included.
- A consent tool that does not use Google's command, or one that loads late without a `denied` default: the first page view can be gone before it speaks.
- The **merchant's own** tags: next section.
- Cookies that Meta and TikTok set before the refusal (`_fbp`, `_ttp`). They stay in the browser, but nothing is sent to these companies.
- Google Analytics collects events for some seconds before it sends them. An event from before the refusal can still leave just after it, and the `_ga` cookies stay.
  This is Google's own behaviour, the same for saved and merchant IDs.

### Who is responsible: CashierThru or the merchant

| | Managed by CashierThru | The merchant's own |
|---|---|---|
| What it is | IDs saved in the dashboard (Google Analytics, Meta, TikTok, Clarity) | Tags inside their Tag Manager, and pasted code |
| Who applies a refusal | CashierThru, as in the table above | The merchant. CashierThru tells them the state; it is no tag management and no legal check |
| Google's consent command | Applied | Google's tags follow it by themselves. Meta, TikTok, Clarity and others need a setting in the container (below) |
| Global Privacy Control, **any** Google Analytics ID | Off | **Off as well**: Google's opt-out switch (`ga-disable-<ID>`) is set for each `G-` ID that loads |
| Global Privacy Control, Google Ads and other Google tags | | Told "denied" for all four Google permissions; a later `granted` on the data layer does not undo it |
| Global Privacy Control, all other tags | Do not start | Run as the merchant set them up |

One overlap: while a company with a **saved** ID is refused, requests to that company are stopped for the whole page, the merchant's own pixel included.

**What a container can read** (stores with Tag Manager or pasted code):

- Google's consent state, `ad_storage` and `analytics_storage`: use the tag's Consent Settings, "Require additional consent for tag to fire".
- The data layer variable `ct_consent`: `ads` and `analytics` are `denied` or `not_denied`, `gpc` is true or false. It is there before the container starts.
  **`not_denied` only means that nobody refused, not that the visitor agreed.** The event `ct_consent_update` follows each change.

For a Meta, TikTok or Clarity tag of their own, the merchant adds a Data Layer Variable `ct_consent.ads` (or `ct_consent.analytics` for Clarity) and an exception trigger
"equals `denied`" on the tag's events. Pasted code can look at the same state in `dataLayer`.

**Limits:** a Google Analytics ID hidden in a Google tag with another kind of ID (`GT-`, `AW-`), loaded from the merchant's own server or sent by custom code gets only the
"denied" signal. A consent tool that tells Google "granted" without the data layer can undo that signal, not the opt-out switch.

## One visitor number per store

Google keeps its visitor number in the cookie `_ga` of the whole domain. On `*.cashierthru.com` every store would therefore report the same visitor.
So there the **IDs saved in the dashboard** use a number of their own store: cookies `ct_ga` and `ct_ga_<ID>`, on the store's own host (`store-visitor.ts`).
A store on its own domain keeps Google's normal cookies and prints exactly the same tags as before.

| | |
|---|---|
| Same visitor, same store | Same number on every visit, as long as the browser keeps the cookie |
| Same visitor, two stores | Two numbers. Nothing in the saved IDs' events links them |
| Refusal | Google's limited mode, no cookie. Global Privacy Control: nothing is sent and no number is made |
| Ad clicks | Unchanged: the click number is in the page address and in `_gcl_aw` of this host |
| The old `_ga` cookie | Neither read nor removed |

**It does not cover the merchant's own Google tags.** Tags in their Tag Manager or pasted code keep Google's shared `_ga`, so the same visitor has one number in
the **merchants'** own properties of several stores. On a first visit such a tag can also take the store's number over, save it in the shared cookie and report it from
other stores. CashierThru does not change the merchant's tags. They can also send to any destination their owner chose, on purpose or by mistake.

**Two exceptions** where a saved ID still shares the number, because separating it would break the merchant's code: pasted code that loads the saved ID itself, and pasted code
that calls `gtag()` without defining it while another Google tag or Tag Manager is there.

**When it goes live** each returning visitor of a store on `*.cashierthru.com` counts as new once, and a visit open at that moment is split in two. Reports across that
day count these visitors twice. **Going back** to the previous version brings the old numbers back, as long as the browser kept `_ga`.

**For whoever changes this:** Google's tag ignores these settings in `config`. They work only in a `set` command printed before `js`.

## Tag Manager setup

**Do not add the IDs that are saved in the dashboard.** They already get everything.

**Triggers**

| For | Trigger type | Setting |
|---|---|---|
| Any shop event | Custom Event | Event name `view_item`, `add_to_cart`, `remove_from_cart`, `begin_checkout`, `whatsapp_order_initiated` or `purchase` |
| WhatsApp button | Click, Just Links | Click URL starts with `https://wa.me/` or `https://api.whatsapp.com/` (or Click Element matches `[data-floating-whatsapp]`) |
| Phone or email link | Click, Just Links | Click URL starts with `tel:` or `mailto:` |
| Product pages | Page View | Page Path starts with `/product/` |
| Search pages | Page View | Page URL contains `find=1` |

**Do not use a page address as the purchase trigger** (`/order/...`, `/shop/checkout`, `/order-received`, `/order-ready`): the first two have no tags, and the third would count
every reload. Use the `purchase` event.

**Variables** (Data Layer Variable, version 2)

| Variable | Name |
|---|---|
| Value | `ecommerce.value` |
| Currency | `ecommerce.currency` |
| Products | `ecommerce.items` (`item_id`, `item_name`, `price`, `quantity`) |
| Order number for reports (random) | `ecommerce.transaction_id` |
| Event number, for Meta `eventID` and TikTok `event_id` | `event_id` |
| Version of these fields (`1`) and who sent it (`cashierthru`) | `ct_schema`, `ct_source` |

**Tags**

- Google Analytics event tag, for the merchant's own ID: event name `{{Event}}`, tick "Send Ecommerce data" from the data layer.
- Google Ads conversion tag: value `ecommerce.value`, currency `ecommerce.currency`, transaction ID `ecommerce.transaction_id`, plus the Conversion Linker tag.
- Meta and TikTok tags, for the merchant's own pixels: the event of the table above, with `event_id`.

## Moving old tracking code

| What the merchant has today | After this release | What to do |
|---|---|---|
| Page views, product pages, add to cart, WhatsApp and phone clicks | Work as before | Nothing |
| A click rule that reads the phone number or message in the link | Sees only `https://wa.me/` or `tel:` | Match the beginning of the link |
| A rule on `/shop/cart`, `/shop/checkout` or `/order/...` | Stops: no tags there | Use `begin_checkout` and `purchase` |
| Tag Manager page rules on `?q=` | Stops: the words are hidden | Use `find=1` |
| Pasted purchase code that looks at the page address | Stops | The snippet below |

The merchant does not have to rebuild anything else. Order of work: (1) add the new triggers and tags, (2) test with one order in Tag Manager's preview,
(3) delete the old cart, checkout and order rules.

**Snippet for pasted code** (dashboard, custom code, footer). Keep only the lines of the companies in use:

```html
<script>
document.addEventListener("ct:event", function (e) {
  var x = e.detail;
  if (x.name !== "purchase") return;
  gtag("event", "conversion", { send_to: "AW-XXXXXXXXX/LABEL", value: x.ecommerce.value, currency: x.ecommerce.currency, transaction_id: x.ecommerce.transaction_id });
  fbq("track", "Purchase", { value: x.ecommerce.value, currency: x.ecommerce.currency }, { eventID: x.event_id });
  ttq.track("CompletePayment", { value: x.ecommerce.value, currency: x.ecommerce.currency }, { event_id: x.event_id });
});
</script>
```

When pasted code names a purchase event for a company like this, the shop does not send that company its own.

## Limits

- **An event needs a page with tags.** A customer who closes the tab on the cart page is not counted as "begin checkout", and one who closes it before
  `/order-received` opens is not counted as a purchase (website orders). Only sending from the server could close that gap.
- **Online payment** has no purchase yet: the customer leaves for the payment company, and the store site has no page for coming back.
  The shop never counts the payment page as a purchase. Online payment is still "Coming soon".
- Changing a quantity in the cart sends nothing.
- A browser or ad blocker that stops the tags stops these events too.
- Nothing is sent when browser storage is off, because the event could not be counted only once.

## Code

| File | Job |
|---|---|
| `src/lib/marketing/events.ts` | Used by the shop: `trackShop`, `trackCheckout`, `trackWhatsAppStart`, `confirmPurchase` (website orders), `awaitConfirmation` (WhatsApp orders) |
| `src/lib/marketing/events.client.js` | Last script of pages with tags: cleans each event again and sends it once |
| `src/lib/marketing/one-sender.ts`, `one-sender.client.js` | Google's separate channel, and one sender per saved ID in stores with Tag Manager |
| `src/lib/marketing/consent.ts`, `consent.client.js` | A refusal stops Meta, TikTok and Clarity; Global Privacy Control stops Google Analytics too; tells the state to the merchant's own tags |
| `src/lib/marketing/page-events.ts` | Server: which companies get the events directly, and what the merchant's own code already sends |
| `src/pages/order-received.astro`, `order-ready.astro`, `order-saved.astro` | The pages after an order (body: `components/Orders/OrderDone.astro`) |
| Laravel: `App\Support\Storefront\PurchaseConfirmation` | Makes the key and answers whether the order is a sale |

**Adding a field to an event?** It must pass `clean()` in `events.client.js`, and it must never be able to hold something a customer typed.
