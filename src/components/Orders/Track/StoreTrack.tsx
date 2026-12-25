"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import { money } from "@/lib/online-minimum";
import { sendPaidPurchase } from "@/lib/visitors/online-purchase";
import { getTrackedOrder, payTrackedOrder, trackedHeadline, type TrackedOrder } from "@/lib/order-tracking";

const TONE = { good: "confirmed", wait: "pending", bad: "cancelled" } as const;
/** After paying, the payment company can need a moment: ask again this many times. */
const RECHECKS = 4;
const RECHECK_MS = 5000;

const day = (iso: string | null) => {
  const date = iso ? new Date(iso) : null;
  return date && !Number.isNaN(date.getTime()) ? date.toLocaleDateString("ar-EG", { day: "numeric", month: "long", year: "numeric" }) : "";
};

/** /track/<token>: the order, what was paid, what is left, and paying again when the payment didn't go through. */
export default function StoreTrack({ token, returned = false }: { token: string; returned?: boolean }) {
  const [order, setOrder] = useState<TrackedOrder | null>(null);
  const [problem, setProblem] = useState<"missing" | "network" | null>(null);
  const [checking, setChecking] = useState(false);
  const [paying, setPaying] = useState(false);
  const [payError, setPayError] = useState<string | null>(null);
  const timer = useRef<ReturnType<typeof setTimeout> | undefined>(undefined);

  const load = useCallback(
    async (triesLeft: number) => {
      try {
        const next = await getTrackedOrder(token, true);
        setOrder(next);
        setProblem(null);
        // Paid and confirmed by the server: its one purchase for the visitor numbers
        if (next.online_paid > 0) void sendPaidPurchase(token);
        const waiting = next.can_pay_online && next.payment?.status === "pending";
        setChecking(waiting && triesLeft > 0);
        if (waiting && triesLeft > 0) timer.current = setTimeout(() => load(triesLeft - 1), RECHECK_MS);
      } catch (error) {
        setChecking(false);
        setProblem((error as { response?: { status?: number } })?.response?.status === 404 ? "missing" : "network");
      }
    },
    [token],
  );

  useEffect(() => {
    load(returned ? RECHECKS : 0);
    return () => clearTimeout(timer.current);
  }, [load, returned]);

  const pay = async () => {
    setPaying(true);
    setPayError(null);
    try {
      window.location.href = await payTrackedOrder(token);
    } catch (error) {
      const response = (error as { response?: { status?: number; data?: { message?: string } } })?.response;
      setPayError(response?.status === 429 ? "محاولات كثيرة، انتظر دقيقة ثم حاول مرة أخرى." : response?.data?.message || "تعذّر فتح صفحة الدفع، حاول مرة أخرى.");
      setPaying(false);
    }
  };

  if (!order) {
    return (
      <div className="ct-bk-card ct-bk-empty" role={problem ? "alert" : "status"}>
        <h1 className="ct-bk-title">متابعة الطلب</h1>
        <p>{problem === "missing" ? "لا يوجد طلب بهذا الرابط." : problem ? "تعذّر تحميل الطلب." : "جارٍ تحميل الطلب..."}</p>
        {problem === "network" && (
          <button type="button" className="ct-bk-btn" onClick={() => { setProblem(null); load(0); }}>حاول مرة أخرى</button>
        )}
        {problem === "missing" && <a className="ct-bk-btn" href="/">العودة للمتجر</a>}
      </div>
    );
  }

  const headline = trackedHeadline(order);
  const failed = order.can_pay_online && (order.payment?.status === "failed" || order.payment?.status === "expired");

  return (
    <div className="ct-bk-card">
      <h1 className="ct-bk-title">طلب رقم <bdi>#{order.order_no}</bdi></h1>
      <p className="mt-2" role="status" aria-live="polite">
        <span className={`ct-bk-badge ct-bk-badge--${TONE[headline.tone]}`}>{checking ? "جارٍ التأكد من الدفع..." : headline.text}</span>
      </p>
      {failed && !checking && <p className="ct-bk-alert" role="alert">لم تكتمل عملية الدفع. طلبك محفوظ ويمكنك الدفع مرة أخرى.</p>}
      {headline.tone === "good" && order.status !== headline.text && <p className="ct-bk-hint" style={{ marginTop: "0.5rem" }}>حالة الطلب: {order.status}</p>}

      {order.refund && (
        <p className="ct-bk-hint" style={{ marginTop: "0.75rem", fontWeight: 700 }} role="status">
          {order.refund.returned
            ? `ردّ لك المتجر ${money(order.refund.amount)} ج.م.`
            : `يرد لك المتجر ${money(order.refund.amount)} ج.م في موعد أقصاه ${day(order.refund.due_at)}.`}
        </p>
      )}

      <h2 className="ct-bk-h2" style={{ marginTop: "1rem" }}>المنتجات</h2>
      <ul className="ct-bk-lines">
        {order.items.map((item, index) => (
          <li key={index}>
            <span>{item.name ?? "منتج"} × {item.qty}</span>
            <span>{money(item.total)} ج.م</span>
          </li>
        ))}
      </ul>
      <dl className="ct-bk-dl">
        {order.shipping > 0 && (<><dt>رسوم الشحن</dt><dd>{money(order.shipping)} ج.م</dd></>)}
        {order.tax > 0 && (<><dt>الضريبة</dt><dd>{money(order.tax)} ج.م</dd></>)}
        <dt>الإجمالي</dt><dd>{money(order.total)} ج.م</dd>
        {order.online_paid > 0 && (<><dt>المدفوع أونلاين</dt><dd>{money(order.online_paid)} ج.م</dd></>)}
        {order.can_pay_online && (<><dt>ادفع الآن أونلاين</dt><dd>{money(order.pay_now)} ج.م</dd></>)}
        {order.status_id !== 6 && !order.is_paid && (order.online_paid > 0 || order.is_minimum) && (
          <>
            <dt>الباقي عند الاستلام</dt>
            <dd>{money(order.can_pay_online ? Math.max(0, order.amount_to_collect - order.pay_now) : order.amount_to_collect)} ج.م</dd>
          </>
        )}
      </dl>

      {payError && <p className="ct-bk-alert" role="alert">{payError}</p>}
      <div className="ct-bk-actions">
        {order.can_pay_online && (
          <button type="button" className="ct-bk-btn" onClick={pay} disabled={paying || checking}>
            {paying ? "جارٍ فتح صفحة الدفع..." : `ادفع ${money(order.pay_now)} ج.م وأكّد الطلب`}
          </button>
        )}
        <a className="ct-bk-btn ct-bk-btn--ghost" href="/">العودة للمتجر</a>
      </div>
      {order.refund_hint && <p className="ct-bk-hint" style={{ marginTop: "1rem" }}>{order.refund_hint}</p>}
      {order.status_id !== 6 && <p className="ct-bk-hint" style={{ marginBottom: 0 }}>احفظ رابط هذه الصفحة لمتابعة طلبك.</p>}
    </div>
  );
}
