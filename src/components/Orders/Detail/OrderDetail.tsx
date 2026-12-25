"use client";

import React, { useMemo, Suspense } from "react";
import { OrderStatusTracker } from "./OrderStatusTracker";
import { OrderSummary } from "./OrderSummary";
import { OrderItems } from "./OrderItems";
import { useOrderDetailServices } from "@/hooks/order";
import { money } from "@/lib/online-minimum";
import PageLoader from "@/components/PageLoader/PageLoader";

const MemoizedOrderStatusTracker = React.memo(OrderStatusTracker);
const MemoizedOrderSummary = React.memo(OrderSummary);
const MemoizedOrderItems = React.memo(OrderItems);

const OrderDetail = ({
  orderId,
}: {
  orderId: string | number;
}): React.ReactNode => {
  const { loading, data: order, reload } = useOrderDetailServices(orderId);

  const content = useMemo(() => {
    if (loading && !order) {
      return <PageLoader text="جاري تحميل التفاصيل" />;
    }

    if (!order) {
      return (
        <div className="ct-in ct-in-empty container mt-20 flex min-h-[calc(100vh-300px)] items-center justify-center text-lg font-semibold">
          لا توجد تفاصيل متاحة لهذا الطلب
        </div>
      );
    }

    return (
      <div className="ct-in ct-od container mt-16 min-h-[calc(100vh-300px)] pb-10">
        <MemoizedOrderStatusTracker
          orderStatus={order.order_status_id}
          orderId={orderId}
          createdAt={order.created_at}
          updatedAt={order.updated_at}
          canCancel={Boolean(order.can_cancel)}
          hidePay={Boolean(order.pay_url)}
          onCancelled={reload}
        />

        <div className="ct-od__grid mt-6 space-y-4">
          {!order.is_paid && (Boolean(order.pay_url) || Number(order.online_paid) > 0) && (
            <div className="ct-in-panel ct-od__pay flex flex-wrap items-center justify-between gap-3 rounded-2xl bg-white p-5 text-sm shadow-sm ring-1 ring-slate-100">
              {order.pay_url ? (
                <>
                  <span className="font-semibold text-slate-900">طلبك محفوظ وينتظر دفع مبلغ التأكيد أونلاين.</span>
                  <a href={order.pay_url} className="ct-in-btn rounded-lg bg-orange-500 px-4 py-3 font-semibold text-white hover:bg-orange-600">ادفع وأكّد الطلب</a>
                </>
              ) : (
                <>
                  <span>المدفوع أونلاين: <strong>{money(Number(order.online_paid))} ج.م</strong></span>
                  {Number(order.order_status_id) !== 6 && <span>الباقي عند الاستلام: <strong>{money(Number(order.amount_to_collect ?? 0))} ج.م</strong></span>}
                </>
              )}
            </div>
          )}
          <div className="ct-od__info overflow-x-auto">
            <Suspense
              fallback={
                <div className="h-32 animate-pulse rounded-lg bg-gray-100" />
              }
            >
              <MemoizedOrderSummary order={order} />
            </Suspense>
          </div>

          <div className="ct-od__items overflow-x-auto">
            <Suspense
              fallback={
                <div className="mt-4 h-64 animate-pulse rounded-lg bg-gray-100" />
              }
            >
              <MemoizedOrderItems order={order} />
            </Suspense>
          </div>
        </div>
      </div>
    );
  }, [loading, order, orderId, reload]);

  return content;
};

export default OrderDetail;
