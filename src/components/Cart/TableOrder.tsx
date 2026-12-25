// The cart of a customer who scanned a table's QR code (docs/table-qr.md): the order goes to the cashier, with no
// phone, address or payment.
import { useEffect, useRef, useState } from "react";
import { toast } from "react-toastify";
import Link from "@/components/common/Link";
import { orderRef, stockRefusal, submitTableOrder, type CartStockCheck, type PlacedTableOrder } from "@/lib/guest-order";
import type { OrderTotals } from "@/lib/cart/order-totals";
import { LEAVE_TABLE, tableLabel, type StoreTable } from "@/lib/table-qr";
import { trackStore } from "@/lib/visitors/stats";
import type { CartItemType } from "@/types/types";
import { cn } from "@/utils/utils";

const FIELD =
  "ct-in-field w-full rounded-lg border border-slate-200 px-3 py-2 text-base focus:outline-none focus:ring-2 focus:ring-orange-500/30";

const Row = ({ label, amount }: { label: string; amount: number }) => (
  <div className="flex justify-between">
    <span>{label}</span>
    <span>{amount.toFixed(2)} ج.م</span>
  </div>
);

export function TableOrderPanel({
  table,
  items,
  totals,
  stockMessage,
  onStockRefused,
  onPlaced,
}: {
  table: StoreTable;
  items: CartItemType[];
  totals: OrderTotals;
  stockMessage: string | null;
  onStockRefused: (check: CartStockCheck) => void;
  onPlaced: (order: PlacedTableOrder) => void;
}) {
  const [name, setName] = useState("");
  const [notes, setNotes] = useState("");
  const [sending, setSending] = useState(false);
  const busy = useRef(false);
  // Sent again unchanged (lost answer) = the same order; anything changed = a new one
  const sent = useRef({ order: "", ref: "" });

  const send = async () => {
    if (busy.current) return;
    busy.current = true;
    setSending(true);
    trackStore("begin_checkout");
    const order = JSON.stringify([items, name, notes]);
    if (sent.current.order !== order) sent.current = { order, ref: orderRef() };
    try {
      onPlaced(await submitTableOrder(table.code, sent.current.ref, items, name.trim(), notes.trim()));
    } catch (error: any) {
      const refused = stockRefusal(error);
      if (refused) onStockRefused(refused);
      const answer = error?.response;
      toast.error(
        answer?.status === 429
          ? "وصلنا كذا طلب من الطاولة دي ورا بعض. استنى دقيقة وجرب تاني."
          : (answer?.status < 500 && answer?.data?.message) || "الطلب ما وصلش. جرب تاني أو اطلب من فريق المكان.",
        { rtl: true },
      );
    } finally {
      busy.current = false;
      setSending(false);
    }
  };

  return (
    <div className="ct-in-panel ct-sum h-fit rounded-lg bg-white p-6 shadow-sm">
      <h2 className="mb-1 text-xl font-bold">اطلب على {tableLabel(table.name)}</h2>
      <p className="mb-4 text-sm text-slate-600">الطلب يوصل للكاشير على طول، والحساب في المكان.</p>
      <div className="mb-4 space-y-3">
        <div>
          <label htmlFor="table-name" className="mb-1 block text-sm font-medium text-slate-700">
            اسمك <span className="text-slate-500">(اختياري)</span>
          </label>
          <input id="table-name" type="text" autoComplete="name" maxLength={100} value={name} onChange={(e) => setName(e.target.value)} className={FIELD} />
        </div>
        <div>
          <label htmlFor="table-notes" className="mb-1 block text-sm font-medium text-slate-700">
            ملاحظات <span className="text-slate-500">(اختياري)</span>
          </label>
          <textarea
            id="table-notes"
            rows={2}
            maxLength={500}
            value={notes}
            onChange={(e) => setNotes(e.target.value)}
            placeholder="مثلاً: من غير بصل"
            className={cn(FIELD, "resize-none")}
          />
        </div>
      </div>
      <div className="mb-4 space-y-2">
        <Row label="إجمالي المنتجات" amount={totals.subtotal} />
        {totals.vat > 0 && <Row label={`الضريبة (${totals.vatRate}%)`} amount={totals.vat} />}
        {totals.service ? <Row label={`الخدمة (${table.service}%)`} amount={totals.service} /> : null}
        <div className="ct-sum__total border-t pt-2 font-bold">
          <Row label="الإجمالي" amount={totals.total} />
        </div>
      </div>
      {stockMessage ? (
        <p role="alert" className="ct-in-note ct-in-note--bad rounded-lg bg-red-50 px-3 py-3 text-center text-sm font-medium text-red-700">
          {stockMessage}
        </p>
      ) : (
        <button
          type="button"
          onClick={send}
          disabled={sending}
          className={cn(
            "ct-in-btn flex min-h-12 w-full items-center justify-center rounded-lg bg-orange-700 px-3 py-3 text-center font-semibold text-white transition-colors hover:bg-orange-800",
            sending && "cursor-not-allowed opacity-70",
          )}
        >
          {sending ? "جارٍ إرسال الطلب..." : "ابعت الطلب للكاشير"}
        </button>
      )}
      <a href={`/table/${LEAVE_TABLE}`} rel="nofollow" className="mt-3 block py-2 text-center text-sm text-slate-600 underline underline-offset-4">
        مش على الطاولة؟ اطلب بالطريقة العادية
      </a>
    </div>
  );
}

export function TableOrderPlaced({ order }: { order: PlacedTableOrder }) {
  const heading = useRef<HTMLHeadingElement>(null);
  useEffect(() => {
    // The sent button was far down the page: without this the sticky header covers "your order arrived"
    window.scrollTo(0, 0);
    heading.current?.focus({ preventScroll: true });
  }, []);

  return (
    <div className="ct-in ct-in-empty mx-auto flex min-h-[600px] max-w-7xl flex-col items-center justify-center px-4 py-12 text-center">
      <div className="ct-in-empty__icon mb-4 flex h-14 w-14 items-center justify-center rounded-full bg-slate-100 text-2xl" aria-hidden="true">
        ✓
      </div>
      <h2 ref={heading} tabIndex={-1} className="mb-2 text-2xl font-bold text-slate-900 outline-none">
        طلبك وصل للكاشير
      </h2>
      <p className="mb-1 text-base text-slate-700">
        {tableLabel(order.table)}
        {order.number ? ` · طلب رقم ${order.number}` : ""}
      </p>
      <p className="mb-6 text-base font-semibold text-slate-900">الإجمالي {order.total.toFixed(2)} ج.م، والدفع في المكان</p>
      <Link
        href="/"
        className="ct-in-btn rounded-lg border border-orange-700 px-4 py-3 text-sm font-semibold text-orange-700 transition hover:bg-orange-50"
      >
        اطلب حاجة تانية
      </Link>
    </div>
  );
}
