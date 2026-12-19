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
| IDs added in the dashboard (Google Analytics, Meta, TikTok, Clarity), no Tag Manager | Sent straight to each company. Nothing to set up |
| Tag Manager (with or without IDs) | Only the data layer is filled. The merchant decides in Tag Manager what each company gets, so nothing is counted twice |
| Pasted code that already sends an event itself | That event is not sent to that company again |
| Pasted pixel without its ID in the dashboard | Use the snippet below, or move the ID to the dashboard |
| Google Ads | Import the Google Analytics `purchase` as a conversion, or use Tag Manager or the snippet (a conversion needs the merchant's own label) |

## Tag Manager setup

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

**Tags**

- Google Analytics event tag: event name `{{Event}}`, tick "Send Ecommerce data" from the data layer.
- Google Ads conversion tag: value `ecommerce.value`, currency `ecommerce.currency`, transaction ID `ecommerce.transaction_id`, plus the Conversion Linker tag.
- Meta and TikTok tags: the event of the table above, with `event_id`.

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
| `src/lib/marketing/page-events.ts` | Server: which companies get the events directly, and what the merchant's own code already sends |
| `src/pages/order-received.astro`, `order-ready.astro`, `order-saved.astro` | The pages after an order (body: `components/Orders/OrderDone.astro`) |
| Laravel: `App\Support\Storefront\PurchaseConfirmation` | Makes the key and answers whether the order is a sale |

**Adding a field to an event?** It must pass `clean()` in `events.client.js`, and it must never be able to hold something a customer typed.
