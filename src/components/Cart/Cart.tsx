"use client";

import PolicyNotice from "@/components/Policies/PolicyNotice";
import Link from "@/components/common/Link";
import Image from "@/components/common/Image";
import { Minus, Plus, X } from "lucide-react";
import { useRouter } from "@/lib/navigation";
import { useEffect, useRef, useState } from "react";

import { useCartHook, useCartServices } from "@/hooks/cart/cart";
import { fetchSettings } from "@/hooks/fetchSettings";
import { useCart, useSettings, type SettingsData } from "@/providers";
import { cn } from "@/utils/utils";
import { buildProductPath } from "@/lib/product-url";
import { storeConfig } from "@/lib/store-config";
import {
  buildWhatsAppGreeting,
  buildWhatsAppOrderUrl,
  resolveWhatsappNumber,
} from "@/lib/whatsapp-order";
import {
  isPlusPlan,
  isOrderQuotaExhausted,
  type CurrentSubscriptionPlan,
} from "@/lib/subscription";
import { clearLocalCart } from "@/lib/cart/local-cart";
import { getCartDiscountSummary, originalUnitPrice } from "@/lib/cart/cart-totals";
import { computeOrderTotals, totalsFromServerOrder, type OrderTotals } from "@/lib/cart/order-totals";
import {
  buildGuestOrderItems,
  checkCartStock,
  closedRefusal,
  paymentStep,
  stockRefusal,
  submitGuestOrder,
  type CartStockCheck,
  type PlacedTableOrder,
} from "@/lib/guest-order";
import { captureElementToFile, shareImageFile } from "@/lib/cart-screenshot";
import { trackWhatsAppOrder } from "@/lib/firebase-tracker";
import { trackStore } from "@/lib/visitors/stats";
import OnlineMinimumNote from "@/components/common/OnlineMinimumNote";
import { minimumDue, money, storeMinimum, type OnlineMinimum } from "@/lib/online-minimum";
import { useStoreHours } from "@/hooks/useStoreHours";
import { toast } from "react-toastify";
import PageLoader from "../PageLoader/PageLoader";
import OrderReceipt from "./OrderReceipt";
import { TableOrderPanel, TableOrderPlaced } from "./TableOrder";
import type { StoreTable } from "@/lib/table-qr";
import { CartItemType } from "@/types/types";

// ===== Cart Item Component =====
interface CartItemProps {
  item: CartItemType;
  /** Can't be ordered now (a recipe item ran out). */
  unavailable?: boolean;
  loading: boolean;
  updateCount: (itemId: number, quantity: number, productName: string) => void;
  removeFromCart: (item: any) => void;
  onProductClick: (productId: string, productName: string) => void;
}

const CartItem = ({
  item,
  unavailable = false,
  loading,
  updateCount,
  removeFromCart,
  onProductClick,
}: CartItemProps) => {
  const quantity = parseInt(item.qty);
  const itemTotal = item.item_total ?? Number(item.unit_price) * quantity;
  const originalUnit = originalUnitPrice(item);
  const hasDiscount = originalUnit > Number(item.unit_price);
  const originalTotal = Math.round(originalUnit * quantity * 100) / 100;

  return (
    <div className="ct-line mb-4 flex w-full flex-col gap-4 rounded-xl bg-white p-4 text-start shadow-sm ring-1 ring-slate-100 transition-shadow max-md:flex-col-reverse md:flex-row md:items-center md:justify-between md:gap-6">
      {/* Image + Info */}
      <div
        onClick={() => onProductClick(String(item.product_id), item.product_name)}
        className="ct-line__main flex w-full cursor-pointer gap-4 max-md:flex-col"
      >
        <div className="ct-line__photo relative h-24 w-24 flex-shrink-0 overflow-hidden rounded-lg bg-slate-50">
          <Image
            src={item.product_image || "/placeholder-image.jpg"}
            alt={item.product_name ? `صورة المنتج ${item.product_name}` : "صورة منتج في السلة"}
            fill
            sizes="96px"
            className="object-cover"
          />
        </div>

        <div className="flex flex-1 flex-col gap-2">
          <h3 className="line-clamp-2 text-sm font-semibold text-slate-900 md:text-base">
            {/* A real link, so the keyboard reaches the product too */}
            <a href={buildProductPath({ id: item.product_id, name: item.product_name })} onClick={(e) => e.stopPropagation()}>
              {item.product_name}
            </a>
          </h3>
          {unavailable && (
            <span className="ct-in-note ct-in-note--bad w-fit rounded-full bg-red-50 px-2 py-0.5 text-xs font-semibold text-red-700">
              غير متاح حالياً — احذفه من السلة لإتمام الطلب
            </span>
          )}

          <div className="ct-line__prices flex flex-wrap items-baseline gap-3 text-sm">
            <span className="ct-line__unit font-medium text-orange-500">
              {hasDiscount && (
                <span className="ml-1 text-xs font-normal text-slate-400 line-through">
                  {originalUnit} ج.م
                </span>
              )}
              {item.unit_price} ج.م
              <span className="text-xs text-slate-500"> (سعر الوحدة)</span>
            </span>
            <span className="ct-line__count text-xs text-slate-500">
              الكمية: <span className="font-semibold">{quantity}</span>
            </span>
            <span className="ct-line__total text-xs font-semibold text-slate-800">
              الإجمالي:{" "}
              {hasDiscount && (
                <span className="ml-1 font-normal text-slate-400 line-through">
                  {originalTotal} ج.م
                </span>
              )}
              <span className="text-slate-900">{itemTotal} ج.م</span>
            </span>
          </div>

          {/* Variations */}
          {item.variations && item.variations.length > 0 && (
            <div className="mt-1 flex flex-col gap-1 text-xs text-slate-600">
              {item.variations.map((variation) => (
                <div
                  key={variation.main_variation_id}
                  className="flex flex-wrap items-center gap-1"
                >
                  <span className="font-medium text-slate-700">
                    {variation.main_variation_name}:
                  </span>
                  <div className="flex flex-wrap gap-1">
                    {variation.choices.map((choice) => (
                      <span
                        key={choice.id}
                        className="inline-flex items-center gap-1 rounded-full bg-slate-100 px-2 py-0.5 text-[11px]"
                      >
                        {choice.name}
                        {choice.price > 0 && (
                          <span className="text-[10px] text-slate-500">
                            (+{choice.price} ج.م)
                          </span>
                        )}
                      </span>
                    ))}
                  </div>
                </div>
              ))}
            </div>
          )}

          {/* Note */}
          {item.product_note && (
            <div className="ct-in-note ct-in-note--small mt-1 rounded-md bg-amber-50 px-2 py-1 text-xs text-amber-800">
              <span className="font-medium">ملاحظة:</span> {item.product_note}
            </div>
          )}
        </div>
      </div>

      {/* Controls */}
      <div className="ct-line__tools flex w-full items-center justify-between gap-4 md:w-auto md:flex-col md:items-end">
        {/* Quantity */}
        <div className="ct-in-qty inline-flex items-center rounded-full border border-slate-200 bg-slate-50 px-2 py-1">
          <button
            type="button"
            aria-label={`تقليل كمية ${item.product_name}`}
            disabled={loading || quantity <= 1}
            onClick={() =>
              updateCount(item.cart_item_id, quantity - 1, item.product_name)
            }
            className={cn(
              "flex h-8 w-8 items-center justify-center rounded-full text-slate-700 transition hover:bg-slate-100",
              (loading || quantity <= 1) &&
              "cursor-not-allowed opacity-40 hover:bg-transparent"
            )}
          >
            <Minus size={16} />
          </button>
          <span className="mx-1 min-w-[2.25rem] rounded-md bg-white px-2 py-1 text-center text-sm font-semibold text-slate-800">
            {quantity}
          </span>
          <button
            type="button"
            aria-label={`زيادة كمية ${item.product_name}`}
            disabled={loading}
            onClick={() =>
              updateCount(item.cart_item_id, quantity + 1, item.product_name)
            }
            className={cn(
              "flex h-8 w-8 items-center justify-center rounded-full text-slate-700 transition hover:bg-slate-100",
              loading && "cursor-not-allowed opacity-60"
            )}
          >
            <Plus size={16} />
          </button>
        </div>

        {/* Remove */}
        <button
          type="button"
          aria-label={`حذف ${item.product_name} من السلة`}
          onClick={() => !loading && removeFromCart(item)}
          disabled={loading}
          className={cn(
            "ct-line__remove flex h-8 w-8 items-center justify-center rounded-full bg-slate-900 text-slate-200 transition hover:bg-red-600 hover:text-white",
            loading && "cursor-not-allowed opacity-60"
          )}
        >
          <X size={18} />
        </button>
      </div>
    </div>
  );
};

// The customer's name and phone, remembered in this browser for the next order.
const CONTACT_KEY = "ct_order_contact";

// ===== Order Summary Component =====
const OrderSummary = ({
  subtotal,
  originalSubtotal = 0,
  discountAmount = 0,
  shipping = 0,
  tax = 0,
  taxRate = 0,
  onWhatsAppOrder,
  processing = false,
  whatsappAvailable = false,
  orderingBlocked = false,
  stockMessage = null,
  closedMessage = null,
  minimum = null,
  minimumNow = 0,
  onPayOrder,
}: {
  subtotal: number;
  originalSubtotal?: number;
  discountAmount?: number;
  shipping?: number;
  tax?: number;
  taxRate?: number;
  onWhatsAppOrder?: () => void;
  processing?: boolean;
  whatsappAvailable?: boolean;
  orderingBlocked?: boolean;
  /** Set when a cart product can't be ordered now: the order button waits until it's removed. */
  stockMessage?: string | null;
  /** Set while the store is outside its opening hours: the order button waits (add to cart still works). */
  closedMessage?: string | null;
  /** The store asks for part of the order online first (src/lib/online-minimum.ts), and how much for this order. */
  minimum?: OnlineMinimum | null;
  minimumNow?: number;
  onPayOrder?: () => void;
}) => {
  const total = subtotal + shipping + tax;
  const hasDiscount = discountAmount > 0;

  return (
    <div className="ct-in-panel ct-sum h-fit rounded-lg bg-white p-6 shadow-sm">
      <h2 className="mb-4 text-xl font-bold">ملخص الطلب</h2>
      <div className="mb-4 space-y-2">
        {hasDiscount && (
          <>
            <div className="flex justify-between text-slate-500">
              <span>الإجمالي قبل الخصم</span>
              <span className="line-through">
                {originalSubtotal.toFixed(2)} ج.م
              </span>
            </div>
            <div className="ct-sum__save flex justify-between font-medium text-green-600">
              <span>الخصم</span>
              <span>- {discountAmount.toFixed(2)} ج.م</span>
            </div>
          </>
        )}
        <div className="flex justify-between">
          <span>إجمالي المنتجات{hasDiscount ? " بعد الخصم" : ""}</span>
          <span>{subtotal?.toFixed(2)} ج.م</span>
        </div>
        {tax > 0 && (
          <div className="flex justify-between">
            <span>الضريبة{taxRate > 0 ? ` (${taxRate}%)` : ""}</span>
            <span>{tax.toFixed(2)} ج.م</span>
          </div>
        )}
        <div className="ct-sum__total mt-2 border-t pt-2">
          <div className="flex justify-between font-bold">
            <span>الإجمالي</span>
            <span>{total?.toFixed(2)} ج.م</span>
          </div>
        </div>
      </div>
      {closedMessage && !orderingBlocked && (
        <p role="status" className="ct-in-note mb-3 rounded-lg bg-amber-50 px-3 py-3 text-center text-sm font-medium text-amber-800">
          {closedMessage}
        </p>
      )}
      {stockMessage && !orderingBlocked ? (
        <p role="alert" className="ct-in-note ct-in-note--bad rounded-lg bg-red-50 px-3 py-3 text-center text-sm font-medium text-red-700">
          {stockMessage}
        </p>
      ) : orderingBlocked ? (
        // The store used up its plan's order quota (free trial capped at
        // orders_limit). Browsing and the cart stay untouched — only placing a
        // new order is off. Deliberately says nothing about plans or trials:
        // the shopper has no business seeing the store's billing state.
        <p className="ct-in-note rounded-lg bg-slate-100 py-3 text-center text-sm font-medium text-slate-500">
          المتجر لا يستقبل طلبات جديدة حالياً
        </p>
      ) : storeConfig.checkoutMode === "whatsapp" && minimum && minimumNow > 0 ? (
        // Part of the order is paid online first: the order goes to the store by itself, not through WhatsApp
        <>
          <OnlineMinimumNote minimum={minimum} due={minimumNow} total={total} />
          <button
            type="button"
            onClick={onPayOrder}
            disabled={processing || Boolean(closedMessage)}
            className={cn(
              "ct-in-btn flex w-full items-center justify-center rounded-lg bg-orange-700 px-3 py-3 text-center font-semibold text-white transition-colors hover:bg-orange-800",
              (processing || closedMessage) && "cursor-not-allowed opacity-70 hover:bg-orange-700",
            )}
          >
            {processing ? "جارٍ فتح صفحة الدفع..." : `ادفع ${money(minimumNow)} ج.م وأكّد الطلب`}
          </button>
          <PolicyNotice />
        </>
      ) : storeConfig.checkoutMode === "whatsapp" ? (
        // Both tiers order via WhatsApp: the order image is shared straight into
        // WhatsApp (native share sheet, no download), falling back to a wa.me
        // text order. Plus ALSO places the guest-buy order first (handled in the
        // parent). The number is sensitive — a fake/default would route the order
        // to a stranger — so show the button ONLY when a real number is
        // available; otherwise fail closed.
        whatsappAvailable ? (
          <>
          <button
            type="button"
            onClick={onWhatsAppOrder}
            disabled={processing || Boolean(closedMessage)}
            className={cn(
              "ct-in-btn ct-in-btn--whatsapp flex w-full items-center justify-center gap-2 rounded-lg bg-green-500 py-3 text-center font-semibold text-white transition-colors hover:bg-green-600",
              (processing || closedMessage) && "cursor-not-allowed opacity-70 hover:bg-green-500",
            )}
          >
            {processing ? (
              "جارٍ تجهيز الطلب..."
            ) : (
              <>
                <i className="pi pi-whatsapp text-lg" aria-hidden="true" />
                اطلب عبر واتساب
              </>
            )}
          </button>
          {/* Order line (T3): text and links only; the WhatsApp order flow is unchanged */}
          <PolicyNotice />
          </>
        ) : (
          <p className="ct-in-note rounded-lg bg-slate-100 py-3 text-center text-sm font-medium text-slate-500">
            الطلب عبر واتساب غير متاح حالياً
          </p>
        )
      ) : (
        <>
          <Link
            href="/shop/checkout"
            className="ct-in-btn block w-full rounded-lg bg-orange-500 py-3 text-center font-semibold text-white transition-colors hover:bg-orange-600"
          >
            إتمام الشراء
          </Link>
          {/* Order line (T3) */}
          <PolicyNotice />
        </>
      )}
    </div>
  );
};

// ===== Customer Info Fields (Plus plan only) =====
// Shown on the cart for Plus-plan stores. The name / phone / full address are
// required and submitted to the basket/guest-buy order API together with an
// optional order note. Payment is always cash on delivery (payment_method = 1).
const CustomerInfoFields = ({
  name,
  phone,
  address,
  notes,
  errors,
  onNameChange,
  onPhoneChange,
  onAddressChange,
  onNotesChange,
  contactOnly = false,
}: {
  /** Basic stores: only the name and phone, so the store can reach the customer. */
  contactOnly?: boolean;
  name: string;
  phone: string;
  address: string;
  notes: string;
  errors: { name?: boolean; phone?: boolean; address?: boolean };
  onNameChange: (value: string) => void;
  onPhoneChange: (value: string) => void;
  onAddressChange: (value: string) => void;
  onNotesChange: (value: string) => void;
}) => (
  <div className="ct-in-panel mb-4 rounded-lg bg-white p-6 shadow-sm">
    <h2 className="mb-1 text-xl font-bold">{contactOnly ? "بياناتك للتواصل" : "بيانات الطلب"}</h2>
    {contactOnly && (
      <p className="mb-4 text-sm text-slate-500">تصل للمتجر مع طلبك على واتساب ليتواصل معك.</p>
    )}
    <div className={cn("space-y-4", !contactOnly && "mt-3")}>
      <div>
        <label
          htmlFor="customer-name"
          className="mb-1 block text-sm font-medium text-slate-700"
        >
          اسم العميل <span className="text-red-500">*</span>
        </label>
        <input
          id="customer-name"
          type="text"
          autoComplete="name"
          value={name}
          onChange={(e) => onNameChange(e.target.value)}
          placeholder="ادخل اسمك بالكامل"
          aria-invalid={errors.name ? "true" : "false"}
          aria-describedby={errors.name ? "customer-name-error" : undefined}
          className={cn(
            "ct-in-field w-full rounded-lg border px-3 py-2 text-sm focus:outline-none focus:ring-2 focus:ring-orange-500/30",
            errors.name ? "border-red-400" : "border-slate-200",
          )}
        />
        {errors.name && (
          <p id="customer-name-error" className="ct-in-err mt-1 text-xs text-red-500">برجاء إدخال اسم العميل</p>
        )}
      </div>
      <div>
        <label
          htmlFor="customer-phone"
          className="mb-1 block text-sm font-medium text-slate-700"
        >
          رقم الهاتف <span className="text-red-500">*</span>
        </label>
        <input
          id="customer-phone"
          type="tel"
          inputMode="tel"
          dir="ltr"
          autoComplete="tel"
          value={phone}
          onChange={(e) => onPhoneChange(e.target.value)}
          placeholder="01XXXXXXXXX"
          aria-invalid={errors.phone ? "true" : "false"}
          aria-describedby={errors.phone ? "customer-phone-error" : undefined}
          className={cn(
            "ct-in-field w-full rounded-lg border px-3 py-2 text-end text-sm focus:outline-none focus:ring-2 focus:ring-orange-500/30",
            errors.phone ? "border-red-400" : "border-slate-200",
          )}
        />
        {errors.phone && (
          <p id="customer-phone-error" className="ct-in-err mt-1 text-xs text-red-500">برجاء إدخال رقم هاتف صحيح</p>
        )}
      </div>
      {!contactOnly && (
      <>
      <div>
        <label
          htmlFor="customer-address"
          className="mb-1 block text-sm font-medium text-slate-700"
        >
          العنوان بالتفصيل <span className="text-red-500">*</span>
        </label>
        <textarea
          id="customer-address"
          autoComplete="street-address"
          value={address}
          onChange={(e) => onAddressChange(e.target.value)}
          rows={3}
          placeholder="رقم العقار، الشارع، الحي، المدينة"
          aria-invalid={errors.address ? "true" : "false"}
          aria-describedby={errors.address ? "customer-address-error" : undefined}
          className={cn(
            "ct-in-field w-full resize-none rounded-lg border px-3 py-2 text-sm focus:outline-none focus:ring-2 focus:ring-orange-500/30",
            errors.address ? "border-red-400" : "border-slate-200",
          )}
        />
        {errors.address && (
          <p id="customer-address-error" className="ct-in-err mt-1 text-xs text-red-500">برجاء إدخال العنوان بالتفصيل</p>
        )}
      </div>
      <div>
        <label
          htmlFor="order-notes"
          className="mb-1 block text-sm font-medium text-slate-700"
        >
          ملاحظات الطلب <span className="text-slate-400">(اختياري)</span>
        </label>
        <textarea
          id="order-notes"
          value={notes}
          onChange={(e) => onNotesChange(e.target.value)}
          rows={2}
          placeholder="أي ملاحظات إضافية على الطلب"
          className="ct-in-field w-full resize-none rounded-lg border border-slate-200 px-3 py-2 text-sm focus:outline-none focus:ring-2 focus:ring-orange-500/30"
        />
      </div>
      </>
      )}
    </div>
  </div>
);

// ===== Empty Cart Component =====
const EmptyCart = () => (
  <div className="ct-in ct-in-empty mx-auto flex min-h-[600px] max-w-7xl flex-col items-center justify-center px-4 py-12 text-center">
    <div className="ct-in-empty__icon mb-4 flex h-14 w-14 items-center justify-center rounded-full bg-slate-100 text-2xl" aria-hidden="true">
      🛒
    </div>
    <h2 className="mb-2 text-2xl font-bold text-slate-900">عربة التسوق فارغة</h2>
    <p className="mb-4 text-sm text-slate-500">
      أضف بعض المنتجات لعربة التسوق للمتابعة في عملية الشراء.
    </p>
    <Link
      href="/"
      className="ct-in-btn rounded-lg border border-orange-500 px-4 py-2 text-sm font-semibold text-orange-500 transition hover:bg-orange-50"
    >
      العودة للتسوق
    </Link>
  </div>
);

// ===== Main Cart Component =====
export default function Cart({
  settings: propSettings,
  subscriptionPlan: propSubscriptionPlan = null,
  table = null,
}: {
  /** Set when the customer scanned a table's QR code: the cart goes to the cashier (docs/table-qr.md). */
  table?: StoreTable | null;
  settings?: SettingsData | null;
  subscriptionPlan?: CurrentSubscriptionPlan | null;
}) {
  const router = useRouter();
  const { loading: cartLoading, data: cartResponse, retry } = useCartServices();
  const { loading, removeFromCart, updateCount } = useCartHook();
  const { setCartCount } = useCart();
  // React context does NOT cross Astro island boundaries, so useSettings() is
  // empty in this island. Seed from the SSR prop / context, then refresh from
  // the settings API on the client so the WhatsApp number is always the shop's
  // real, current one (and the order never falls back to the default number).
  const { settings: contextSettings } = useSettings();
  const [settings, setSettings] = useState<SettingsData | null>(
    propSettings ?? contextSettings ?? null,
  );
  // Subscription plan (current_subscription_plan) is a top-level sibling of
  // `data` — the SSR prop is authoritative because a client cache hit drops it.
  const [subscriptionPlan, setSubscriptionPlan] =
    useState<CurrentSubscriptionPlan | null>(propSubscriptionPlan);

  // Customer details: name + phone on every WhatsApp order, plus the address on Plus.
  const [customerName, setCustomerName] = useState("");
  const [customerPhone, setCustomerPhone] = useState("");
  useEffect(() => {
    try {
      const saved = JSON.parse(localStorage.getItem(CONTACT_KEY) || "null");
      if (saved?.name) setCustomerName((current) => current || String(saved.name));
      if (saved?.phone) setCustomerPhone((current) => current || String(saved.phone));
    } catch {
      // storage unavailable — the fields just start empty
    }
  }, []);
  const [customerAddress, setCustomerAddress] = useState("");
  const [orderNotes, setOrderNotes] = useState("");
  const [customerErrors, setCustomerErrors] = useState<{
    name?: boolean;
    phone?: boolean;
    address?: boolean;
  }>({});
  // Guards the WhatsApp order flow (API call for Plus + image capture) against
  // double submits.
  const [processing, setProcessing] = useState(false);
  const [tableOrder, setTableOrder] = useState<PlacedTableOrder | null>(null);

  // Opening hours: while the store is closed the order button waits (a hint from the
  // cached settings, re-checked every minute). The server's 422 store_closed /
  // last_orders_closed is final and is kept here until the next opening it names.
  const storeHours = useStoreHours();
  const [serverClosed, setServerClosed] = useState<{ message: string; until: number | null } | null>(null);
  const serverClosedActive =
    serverClosed && (serverClosed.until === null || Date.now() < serverClosed.until) ? serverClosed : null;
  const closedMessage = serverClosedActive?.message || (storeHours.closed ? storeHours.text : "") || null;
  const refuseClosed = (error: unknown): boolean => {
    const refused = closedRefusal(error);
    if (!refused) return false;
    const message = refused.message || storeHours.text || "المتجر لا يستقبل طلبات الآن";
    const until = refused.nextOpenAt ? Date.parse(refused.nextOpenAt) : NaN;
    setServerClosed({ message, until: Number.isFinite(until) ? until : null });
    toast.error(message, { rtl: true });
    return true;
  };

  // Products that can't be ordered now (recipe items ran out), checked with the
  // store whenever the cart's products or quantities change.
  const [stock, setStock] = useState<CartStockCheck>({ unavailableIds: [], message: null });
  const stockKey = (cartResponse?.cart_items ?? [])
    .map((item: CartItemType) => `${item.product_id}:${item.qty}`)
    .join(",");
  useEffect(() => {
    const items = cartResponse?.cart_items ?? [];
    if (!items.length) {
      setStock({ unavailableIds: [], message: null });
      return;
    }
    let cancelled = false;
    checkCartStock(items)
      .then((result) => {
        if (!cancelled) setStock(result);
      })
      .catch(() => {
        // unknown → don't block; the order endpoint still refuses what can't be made
      });
    return () => {
      cancelled = true;
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [stockKey]);

  // The off-screen <OrderReceipt> element captured into the order PNG that is
  // shared into WhatsApp via the native share sheet (no download).
  const receiptRef = useRef<HTMLDivElement>(null);

  // Call the settings API in the cart page itself — independent of the SSR
  // prop, which can be null (e.g. an upstream settings hiccup) or stale.
  useEffect(() => {
    let cancelled = false;
    fetchSettings()
      .then((res) => {
        if (cancelled || !res.ok) return;
        if (res.data) setSettings(res.data as SettingsData);
        // Only overwrite the plan when the response actually carries it — a
        // client localStorage cache hit omits current_subscription_plan, and we
        // must not clobber the SSR-provided plan with undefined.
        if (res.current_subscription_plan) {
          setSubscriptionPlan(res.current_subscription_plan);
        }
      })
      .catch(() => {
        // keep the SSR-seeded settings on failure
      });
    return () => {
      cancelled = true;
    };
  }, []);

  // Only true for a real, non-placeholder number — drives whether the WhatsApp
  // order button is shown at all (fail closed when absent/fake).
  const whatsappAvailable = Boolean(resolveWhatsappNumber(settings));

  // Plus tier (in WhatsApp checkout mode) replaces the wa.me deep link with a
  // real server order via basket/guest-buy — it collects name / phone / address.
  // Basic / unknown tier keeps the WhatsApp button.
  const isPlusOrder =
    isPlusPlan(subscriptionPlan) && storeConfig.checkoutMode === "whatsapp";

  // Free-trial stores are capped at subscription_status.orders_limit orders.
  // Once the quota is gone the store stays fully browsable (products, cart,
  // contact) but can no longer take an order — see isOrderQuotaExhausted, which
  // fails open on missing/unknown quota data. Trial-only: paid tiers are never
  // blocked here.
  const orderingBlocked = isOrderQuotaExhausted(subscriptionPlan);

  // Order totals exactly as the server stores them (lib/cart/order-totals): VAT
  // (settings.vat %) on the sub-total on EVERY plan — Basic included — no service
  // on website orders, and no delivery fee (guest-buy sends none). A missing /
  // zero vat → no tax line, total = subtotal.
  const subtotal = cartResponse?.total_price ?? 0;
  const totals = computeOrderTotals({ subtotal, vatRate: settings?.vat, serviceRate: table?.service });
  const taxRate = totals.vatRate;
  const taxAmount = totals.vat;
  // Part of the order paid online first (cart orders carry no area, so no delivery fee: the store's amount is used)
  const [minimum] = useState(storeMinimum);
  const minimumNow = minimumDue(minimum, totals.total);
  const paysFirst = storeConfig.checkoutMode === "whatsapp" && minimumNow > 0;
  // The VAT line for the WhatsApp text, from the computed or the stored totals.
  const taxLine = (t: OrderTotals) => (t.vat > 0 ? { rate: t.vatRate, amount: t.vat } : null);

  // Before/after-discount products totals (shown in the summary, receipt and
  // WhatsApp message). Derived from the cart items' original_unit_price.
  const discountSummary = getCartDiscountSummary(cartResponse?.cart_items ?? []);

  // The order is saved, then the customer goes to the payment page (or the order's page, if that couldn't be opened).
  const goToPayment = (url: string) => {
    clearLocalCart();
    setCartCount(0);
    window.location.href = url;
  };

  const placeAndPay = async (items: CartItemType[]) => {
    setProcessing(true);
    try {
      const address = customerAddress.trim();
      const placed = await submitGuestOrder({
        items: buildGuestOrderItems(items),
        payment_method: 1, // the rest is paid on delivery
        order_type: isPlusOrder ? "delivery" : "takeaway",
        full_name: customerName.trim(),
        full_address: isPlusOrder ? address : "",
        phone: customerPhone.trim(),
        // Basic orders have no address of their own, and no WhatsApp message carries it here
        notes: isPlusOrder ? orderNotes.trim() : [`العنوان: ${address}`, orderNotes.trim()].filter(Boolean).join("\n"),
      });
      const next = paymentStep(placed);
      if (next) {
        goToPayment(next);
        return; // stays "processing" until the page changes
      }
      // The store turned it off a moment ago: a normal order
      clearLocalCart();
      setCartCount(0);
      retry();
      toast.success("تم استلام طلبك", { rtl: true });
    } catch (error: any) {
      if (!refuseClosed(error)) {
        const refused = stockRefusal(error);
        if (refused) setStock(refused);
        toast.error(error?.response?.data?.message || "تعذر تأكيد الطلب، حاول مرة أخرى", { rtl: true });
      }
    }
    setProcessing(false);
  };

  // WhatsApp order — the two tiers deliberately differ:
  //   • Plus: validate name/phone/address → POST basket/guest-buy
  //     (payment_method = 1) → render the order to a PNG (off-screen
  //     <OrderReceipt>) and push it into WhatsApp via the native share sheet
  //     (NO download); if the device can't share a file, fall back to a wa.me
  //     FULL-text order. The server order is placed regardless, so the cart is
  //     cleared even if the customer dismisses the share sheet.
  //   • Basic: NO screenshot and NO form — the order goes to WhatsApp as a
  //     wa.me FULL-text message (primary), and is ALSO recorded server-side via
  //     basket/guest-buy (best-effort; empty customer fields — the details reach
  //     the shop through the WhatsApp text).
  const handleWhatsAppOrder = async () => {
    trackStore("begin_checkout");
    const items = cartResponse?.cart_items ?? [];
    if (!items.length) return;

    // Order quota gone (free trial) — the button is already replaced by a
    // notice, this guards the plan arriving late from the client settings
    // refresh, mid-flow.
    if (orderingBlocked) {
      toast.error("المتجر لا يستقبل طلبات جديدة حالياً", { rtl: true });
      return;
    }

    if (stock.unavailableIds.length) {
      toast.error(stock.message || "بعض المنتجات غير متاحة حالياً", { rtl: true });
      return;
    }

    // Outside opening hours (the button is already held; this covers a tick mid-flow).
    if (closedMessage) {
      toast.error(closedMessage, { rtl: true });
      return;
    }

    // The store needs the customer's name and phone (and, on Plus, the address).
    // Validate before doing anything irreversible.
    {
      const name = customerName.trim();
      const phoneDigits = customerPhone.replace(/[^\d]/g, "");
      const address = customerAddress.trim();
      const errors = {
        name: !name,
        phone: phoneDigits.length < 7 || phoneDigits.length > 15,
        address: (isPlusOrder || paysFirst) && !address,
      };
      if (errors.name || errors.phone || errors.address) {
        setCustomerErrors(errors);
        // Take the customer to the first field to fix
        document.getElementById(errors.name ? "customer-name" : errors.phone ? "customer-phone" : "customer-address")?.focus();
        toast.error(
          isPlusOrder || paysFirst
            ? "برجاء إدخال اسم العميل ورقم هاتف صحيح والعنوان"
            : "برجاء إدخال اسمك ورقم هاتف صحيح",
          { rtl: true },
        );
        return;
      }
      setCustomerErrors({});
      try {
        localStorage.setItem(CONTACT_KEY, JSON.stringify({ name: customerName.trim(), phone: customerPhone.trim() }));
      } catch {
        // storage unavailable — nothing to remember
      }
    }

    if (paysFirst) {
      await placeAndPay(items);
      return;
    }

    // Fail closed on a missing/placeholder number BEFORE placing a Plus order we
    // couldn't deliver (the number is also the text-fallback target).
    if (!resolveWhatsappNumber(settings)) {
      toast.error("رقم الواتساب غير متوفر حالياً", { rtl: true });
      return;
    }

    const greeting = buildWhatsAppGreeting(settings?.name, settings?.shop_type);
    const customer = isPlusOrder
      ? { name: customerName, address: customerAddress }
      : { name: customerName, phone: customerPhone };
    const orderTotal = totals.total;

    const finishOrder = (message: string) => {
      clearLocalCart();
      setCartCount(0);
      retry();
      toast.success(message, { rtl: true });
    };

    setProcessing(true);
    try {
      // ── Basic tier: TEXT WhatsApp order + background guest-buy record ───────
      // The wa.me text message is still the primary order channel (it carries the
      // product details to the shop). We ALSO record the order server-side via
      // basket/guest-buy — Basic has no customer form, so name / phone / address /
      // notes are sent empty; the details reach the shop through the WhatsApp text.
      if (!isPlusOrder) {
        let textUrl = buildWhatsAppOrderUrl(items, orderTotal, settings, customer, taxLine(totals));
        // Open the window now, while the click still allows pop-ups, and point it
        // at WhatsApp once the store has accepted the order.
        const win = textUrl ? window.open("", "_blank") : null;
        if (win) {
          // Record the order server-side first. Only a "can't be made now" refusal
          // stops the WhatsApp order; any other API failure still lets the text
          // order through (it carries the details to the shop), as before.
          try {
            const placed = await submitGuestOrder({
              items: buildGuestOrderItems(items),
              payment_method: 1, // cash on delivery (online not enabled yet)
              order_type: "takeaway", // Basic has no address → takeaway
              full_name: customerName.trim(),
              full_address: "",
              phone: customerPhone.trim(),
              notes: "",
              // Waits for the store to accept it once the WhatsApp message arrives
              channel: "whatsapp",
            });
            // The store started asking for an online payment after this page opened
            const payFirst = paymentStep(placed);
            if (payFirst) {
              win.close();
              goToPayment(payFirst);
              return;
            }
            // Word the WhatsApp text from the total the store actually saved.
            const stored = totalsFromServerOrder(placed?.order);
            if (stored) {
              textUrl = buildWhatsAppOrderUrl(items, stored.total, settings, customer, taxLine(stored)) ?? textUrl;
            }
          } catch (error: any) {
            // Outside opening hours: final — no WhatsApp text, the cart stays.
            if (refuseClosed(error)) {
              win.close();
              return;
            }
            const refused = stockRefusal(error);
            if (refused) {
              win.close();
              setStock(refused);
              toast.error(refused.message || "بعض المنتجات غير متاحة حالياً", { rtl: true });
              return;
            }
          }
          trackWhatsAppOrder().catch(() => {});
          try {
            win.opener = null;
          } catch {
            // cross-origin — ignore
          }
          win.location.href = textUrl!;
          finishOrder("تم تجهيز طلبك عبر واتساب");
        } else {
          // Nothing opened / recorded → keep the cart so the user can retry.
          toast.error("تعذر فتح واتساب — يرجى السماح بالنوافذ المنبثقة", {
            rtl: true,
          });
        }
        return;
      }

      // ── Plus tier: SHARE the image FIRST (keep the click "fresh"), place the
      // server order alongside it ────────────────────────────────────────────
      // navigator.share() needs transient user activation. Awaiting the
      // guest-buy POST *before* the share spends that activation, so the share
      // throws (NotAllowedError) and the image silently degrades to a text
      // order — the reported "no screenshot" bug. So: capture the PNG, fire the
      // order request (don't await it yet, so it can't block the share), share
      // while the gesture is still valid, then confirm the order landed.
      // Place the real server order. Kept in flight (mapped so it never rejects)
      // while the image is captured, so the network round-trip can't cost us the
      // share activation.
      const orderResult = submitGuestOrder({
        items: buildGuestOrderItems(items),
        payment_method: 1, // cash on delivery (online not enabled yet)
        order_type: "delivery", // Plus collects an address → delivery
        full_name: customerName.trim(),
        full_address: customerAddress.trim(),
        phone: customerPhone.trim(),
        notes: orderNotes.trim(),
      }).then(
        (data: any) => ({ ok: true as const, stored: totalsFromServerOrder(data?.order), payFirst: paymentStep(data) }),
        (error: any) => ({ ok: false as const, error }),
      );

      const file = await captureElementToFile(
        receiptRef.current,
        `order-${Date.now()}.png`,
      );

      // Outside opening hours the store refuses the order (422), and then nothing may
      // be shared. The request usually lands while the image is captured; give it a
      // short moment more, never long enough to lose the share activation.
      const early = await Promise.race([
        orderResult,
        new Promise<null>((resolve) => setTimeout(() => resolve(null), 800)),
      ]);
      if (early && !early.ok && refuseClosed(early.error)) return;
      if (early?.ok && early.payFirst) {
        goToPayment(early.payFirst);
        return;
      }

      // Push the order image straight into WhatsApp (native share sheet) with
      // the greeting as the caption. No download, ever.
      const result = file ? await shareImageFile(file, greeting) : "failed";

      // Now confirm the order actually landed. On failure surface the message and
      // keep the cart so the customer can retry (the image may already be shared,
      // which the shop still receives in WhatsApp).
      const order = await orderResult;
      if (!order.ok) {
        if (refuseClosed(order.error)) return;
        const refused = stockRefusal(order.error);
        if (refused) setStock(refused);
        const message =
          order.error?.response?.data?.message ||
          "تعذر تأكيد الطلب، حاول مرة أخرى";
        toast.error(message, { rtl: true });
        return;
      }

      if (order.payFirst) {
        goToPayment(order.payFirst);
        return;
      }

      // Fire-and-forget order counter.
      trackWhatsAppOrder().catch(() => {});

      if (result === "shared") {
        finishOrder("تم إرسال صورة طلبك عبر واتساب");
        return;
      }

      if (result === "cancelled") {
        // Customer dismissed the share sheet, but the Plus order is already
        // placed server-side → clear and confirm.
        finishOrder("تم استلام طلبك");
        return;
      }

      // "unsupported" / "failed" → this device can't share a file. Fall back to
      // a wa.me FULL-text order to the shop number (still no download). The order
      // is placed server-side regardless of whether the popup opens.
      // Worded from the total the store saved (falls back to the computed one).
      const fallbackTotals = order.stored ?? totals;
      const fallbackUrl = buildWhatsAppOrderUrl(
        items,
        fallbackTotals.total,
        settings,
        customer,
        taxLine(fallbackTotals),
      );
      const win = fallbackUrl ? window.open(fallbackUrl, "_blank") : null;
      if (win) {
        try {
          win.opener = null;
        } catch {
          // cross-origin — ignore
        }
      }
      finishOrder("تم استلام طلبك");
    } catch (error: any) {
      if (refuseClosed(error)) return;
      const message =
        error?.response?.data?.message || "تعذر تأكيد الطلب، حاول مرة أخرى";
      toast.error(message, { rtl: true });
    } finally {
      setProcessing(false);
    }
  };

  // Sync cart count when data changes
  useEffect(() => {
    if (cartResponse?.cart_items) {
      const totalCount = cartResponse.cart_items.reduce(
        (sum: number, item: CartItemType) => sum + Number(item.qty ?? 0),
        0
      );
      setCartCount(totalCount);
    } else {
      setCartCount(0);
    }
  }, [cartResponse, setCartCount]);

  if (cartLoading) {
    // An empty cart says so at once: cart.astro marks the page before it is drawn (styles: globals of the cart page)
    return (
      <>
        {storeConfig.usesLocalCart && <div className="ct-cart-none"><EmptyCart /></div>}
        <div className="ct-cart-wait"><PageLoader text="جاري تحميل عربة التسوق" /></div>
      </>
    );
  }

  if (tableOrder) {
    return <TableOrderPlaced order={tableOrder} />;
  }

  if (!cartResponse?.cart_items?.length) {
    return <EmptyCart />;
  }

  const handleProductClick = (productId: string, productName: string) => {
    // Cart items carry no slug — the details page 301s to the canonical slug
    router.push(buildProductPath({ id: productId, name: productName }));
  };

  const handleUpdateCount = async (
    itemId: number,
    newQuantity: number,
    productName: string
  ) => {
    const response = await updateCount({
      cart_item_id: itemId,
      qty: newQuantity,
      product_name: productName,
    });
    if (response?.status) retry();
  };

  const handleRemoveFromCart = async (item: any) => {
    const response = await removeFromCart({ cart_item_id: item });
    if (response?.status) retry();
  };

  return (
    <div className="ct-in ct-cart mx-auto my-10 min-h-[800px] max-w-7xl px-4 py-8">
      {/* Off-screen order image captured to PNG for the WhatsApp attachment. */}
      <OrderReceipt
        ref={receiptRef}
        greeting={buildWhatsAppGreeting(settings?.name, settings?.shop_type)}
        items={cartResponse.cart_items}
        customer={
          isPlusOrder
            ? {
                name: customerName,
                phone: customerPhone,
                address: customerAddress,
              }
            : undefined
        }
        subtotal={subtotal}
        originalSubtotal={discountSummary.originalSubtotal}
        discountAmount={discountSummary.discountAmount}
        vatRate={taxRate}
        vatAmount={taxAmount}
        total={totals.total}
      />

      <h1 className="mb-2 text-3xl font-bold text-slate-900">عربة التسوق</h1>
      <p className="mb-6 text-sm text-slate-500">
        يمكنك تعديل الكمية أو إزالة المنتجات قبل إتمام الطلب.
      </p>

      <div className="ct-cart__grid grid grid-cols-1 gap-8 lg:grid-cols-[minmax(0,2fr)_minmax(0,1fr)]">
        <div className="ct-cart__list max-h-[520px] overflow-y-auto rounded-2xl bg-slate-50 p-4 lg:p-6">
          {cartResponse.cart_items.map((item) => (
            <CartItem
              key={item.cart_item_id}
              item={item}
              unavailable={stock.unavailableIds.includes(Number(item.product_id))}
              loading={loading}
              updateCount={handleUpdateCount}
              removeFromCart={handleRemoveFromCart}
              onProductClick={handleProductClick}
            />
          ))}
          {/* Long carts on a phone: the total and a way to the order button stay in reach (themes only, pages.css) */}
          {cartResponse.cart_items.length > 1 && (
            <div className="ct-cart__jump">
              <span>الإجمالي <strong>{totals.total.toFixed(2)} ج.م</strong></span>
              <a className="ct-in-btn" href="#cart-details">متابعة الطلب</a>
            </div>
          )}
        </div>
        <div id="cart-details" className="ct-cart__side lg:self-start">
          {table ? (
            <TableOrderPanel
              table={table}
              items={cartResponse.cart_items}
              totals={totals}
              stockMessage={stock.unavailableIds.length ? stock.message || "بعض المنتجات غير متاحة حالياً" : null}
              onStockRefused={setStock}
              onPlaced={(placed) => {
                clearLocalCart();
                setCartCount(0);
                setTableOrder(placed);
                retry();
              }}
            />
          ) : (
          <>
          {(isPlusOrder || (storeConfig.checkoutMode === "whatsapp" && (whatsappAvailable || paysFirst) && !orderingBlocked)) && (
            <CustomerInfoFields
              contactOnly={!isPlusOrder && !paysFirst}
              name={customerName}
              phone={customerPhone}
              address={customerAddress}
              notes={orderNotes}
              errors={customerErrors}
              onNameChange={(value) => {
                setCustomerName(value);
                if (customerErrors.name) {
                  setCustomerErrors((prev) => ({ ...prev, name: false }));
                }
              }}
              onPhoneChange={(value) => {
                setCustomerPhone(value);
                if (customerErrors.phone) {
                  setCustomerErrors((prev) => ({ ...prev, phone: false }));
                }
              }}
              onAddressChange={(value) => {
                setCustomerAddress(value);
                if (customerErrors.address) {
                  setCustomerErrors((prev) => ({ ...prev, address: false }));
                }
              }}
              onNotesChange={setOrderNotes}
            />
          )}
          <OrderSummary
            subtotal={cartResponse.total_price}
            originalSubtotal={discountSummary.originalSubtotal}
            discountAmount={discountSummary.discountAmount}
            tax={taxAmount}
            taxRate={taxRate}
            onWhatsAppOrder={handleWhatsAppOrder}
            orderingBlocked={orderingBlocked}
            stockMessage={stock.unavailableIds.length ? stock.message || "بعض المنتجات غير متاحة حالياً" : null}
            closedMessage={closedMessage}
            processing={processing}
            whatsappAvailable={whatsappAvailable}
            minimum={minimum}
            minimumNow={minimumNow}
            onPayOrder={handleWhatsAppOrder}
          />
          </>
          )}
        </div>
      </div>
    </div>
  );
}
