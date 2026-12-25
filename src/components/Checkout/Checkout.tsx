"use client";

import PolicyNotice from "@/components/Policies/PolicyNotice";
import React from "react";
import Image from "@/components/common/Image";
import Link from "@/components/common/Link";
import { useEffect, useState } from "react";
import { useForm } from "react-hook-form";
import { zodResolver } from "@hookform/resolvers/zod";

import { CartItemType } from "@/types/types";
import { useCheckout, useGetAddress, useBranchesWithCity } from "@/hooks/addressHook";
import { InputTextarea } from "primereact/inputtextarea";
import "@/styles/primereact-theme";

import {
  formSchema,
  formSchemaDefaultValues,
  FormSchemaType,
} from "./formSchema";
import AddressList from "./AddressList";
import DialogAddressForm from "./DialogAddressForm";
import { useRouter } from "@/lib/navigation";
import { Button } from "primereact/button";
import { useCartServices } from "@/hooks/cart/cart";
import PageLoader from "../PageLoader/PageLoader";
import SelectInput from "../SelectInput/SelectInput";
import { useStoreHours } from "@/hooks/useStoreHours";
import { closedRefusal, paymentStep } from "@/lib/guest-order";
import OnlineMinimumNote from "@/components/common/OnlineMinimumNote";
import { minimumDue, money, storeMinimum, type OnlineMinimum } from "@/lib/online-minimum";
import { useSettings } from "@/providers";
import { fetchSettings } from "@/hooks/fetchSettings";
import { computeOrderTotals } from "@/lib/cart/order-totals";

export default function CheckoutPage() {
  const { loading: cartLoading, data: cartResponse } = useCartServices();
  const items = cartResponse?.cart_items || [];

  const [showDialog, setShowDialog] = useState(false);
  const [showItems, setShowItems] = useState(false);
  const [loading, setLoading] = useState<boolean>(false);

  const router = useRouter();
  const {
    handleSubmit,
    register,
    setValue,
    setError,
    watch,
    formState: { errors },
  } = useForm<FormSchemaType>({
    mode: "all",
    defaultValues: formSchemaDefaultValues,
    resolver: zodResolver(formSchema),
  });

  const { loading: addressLoading, value: address, retry } = useGetAddress();

  // Get area_id from the selected address to fetch branches
  const selectedAddress = watch("address");
  const areaId = selectedAddress?.area_id ?? selectedAddress?.city_id ?? null;
  const shippingFees = Number(selectedAddress?.shipping ?? selectedAddress?.shipping_fees ?? 0);

  const { loading: branchesLoading, value: branches } = useBranchesWithCity(areaId || undefined);

  // Opening hours: while the store is closed "Confirm order" waits (a hint, re-checked every
  // minute). The server's 422 store_closed / last_orders_closed is final: kept until the
  // next opening it names; the cart stays as it is.
  const storeHours = useStoreHours();
  const [serverClosed, setServerClosed] = useState<{ message: string; until: number | null } | null>(null);
  // The refusal was for that branch: another address or branch may take the order.
  const pickedBranch = watch("branch_id");
  useEffect(() => setServerClosed(null), [areaId, pickedBranch]);
  const closedMessage =
    (serverClosed && (serverClosed.until === null || Date.now() < serverClosed.until) ? serverClosed.message : "") ||
    (storeHours.closed ? storeHours.text : "") ||
    null;

  // VAT (settings.vat %) the server adds to the order (BasketController::buy):
  // total = sub-total + the address's shipping fee + VAT.
  const { settings: contextSettings } = useSettings();
  const [vatSetting, setVatSetting] = useState<unknown>(contextSettings?.vat);
  useEffect(() => {
    if (contextSettings?.vat !== undefined) {
      setVatSetting(contextSettings.vat);
      return;
    }
    let cancelled = false;
    fetchSettings()
      .then((res) => {
        if (!cancelled && res.ok && res.data) setVatSetting(res.data.vat);
      })
      .catch(() => {});
    return () => {
      cancelled = true;
    };
  }, [contextSettings?.vat]);

  const { createOrder } = useCheckout();
  const onSubmit = async (inputs: any) => {
    if (closedMessage) return;
    setLoading(true);
    const res = await createOrder({
      ...inputs,
      shippingFees,
    });
    const closed = closedRefusal({ response: res });
    if (closed) {
      const until = closed.nextOpenAt ? Date.parse(closed.nextOpenAt) : NaN;
      setServerClosed({
        message: closed.message || storeHours.text || "المتجر لا يستقبل طلبات الآن",
        until: Number.isFinite(until) ? until : null,
      });
      setLoading(false);
      return;
    }
    if (res?.status === 200) {
      // Pay online: go to the payment page; the order waits for the payment meanwhile.
      const payFirst = paymentStep(res.data);
      if (payFirst) {
        window.location.href = payFirst;
        return;
      }
      const orderId = res?.data?.order?.id ?? res?.data?.data?.id;
      if (orderId) {
        router.push(`/order/${orderId}`);
      } else {
        router.push("/user/orders");
      }
    }
    setLoading(false);
  };

  if (cartLoading) {
    return <PageLoader text={"جاري تحميل عربة التسوق"} />;
  }
  if (!items?.length) {
    return <EmptyCart />;
  }

  const total = cartResponse?.total_price || 0;
  const totals = computeOrderTotals({ subtotal: total, vatRate: vatSetting as any, shipping: shippingFees });
  // Cash on delivery where the store asks for part of the order online first; "pay online" pays all of it
  const minimum = storeMinimum();
  const minimumNow = String(watch("paymentMethod") || "1") === "1" && selectedAddress?.id ? minimumDue(minimum, totals.total, shippingFees) : 0;

  return (
    <>
      <div className="ct-in ct-co mx-auto min-h-screen max-w-7xl px-4 py-12">
        <h1 className="mb-8 text-3xl font-bold">إتمام الشراء</h1>

        <div className="ct-co__grid flex w-full flex-col-reverse gap-8 lg:flex-row">
          <div className="ct-co__form w-full flex-1">
            {addressLoading ? (
              <AddressSkeleton />
            ) : (
              <BillingForm
                address={address}
                showDialog={showDialog}
                setShowDialog={setShowDialog}
                watch={watch}
                setValue={setValue}
                setError={setError}
                register={register}
                errors={errors}
                handleSubmit={handleSubmit}
                onSubmit={onSubmit}
                loading={loading}
                closedMessage={closedMessage}
                branches={branches || []}
                branchesLoading={branchesLoading}
                hasAddressSelected={!!selectedAddress?.id}
                minimum={minimum}
                minimumNow={minimumNow}
                grandTotal={totals.total}
              />
            )}
          </div>
          <OrderSummary
            items={items}
            total={total}
            vat={totals.vat}
            vatRate={totals.vatRate}
            grandTotal={totals.total}
            shippingFees={shippingFees}
            shippingKnown={!!selectedAddress?.id}
            showItems={showItems}
            onToggleItems={() => setShowItems((shown) => !shown)}
          />
        </div>
      </div>
      {showDialog && (
        <DialogAddressForm
          showDialog={showDialog}
          retryAddress={retry}
          setShowDialog={setShowDialog}
        />
      )}
    </>
  );
}

/** The store turned on online payments (dashboard → Online payments); printed by Layout.astro. */
function onlinePaymentEnabled(): boolean {
  if (typeof window === "undefined") return false;
  return Boolean((window as unknown as { __CT_STORE__?: { onlinePayment?: boolean } }).__CT_STORE__?.onlinePayment);
}

// --------------------- Sub Components ---------------------

const EmptyCart = () => (
  <div className="ct-in ct-in-empty mx-auto flex min-h-screen max-w-7xl flex-col items-center justify-center px-4 py-12 text-center">
    <h2 className="mb-4 text-2xl font-bold">عربة التسوق فارغة</h2>
    <Link
      href="/"
      className="ct-in-btn font-semibold text-orange-500 hover:text-orange-600"
    >
      العودة للتسوق
    </Link>
  </div>
);

const AddressSkeleton = () => (
  <div className="ct-in-panel mb-6 rounded-lg bg-white py-6">
    <div className="animate-pulse space-y-4">
      <div className="h-8 w-1/3 rounded bg-gray-200"></div>
      <div className="flex items-center gap-4">
        <div className="h-12 w-40 rounded bg-gray-200"></div>
        <div className="h-10 w-full rounded bg-gray-200"></div>
      </div>
      <div className="h-[200px] w-full rounded bg-gray-200"></div>
      <div className="h-32 w-full rounded bg-gray-200"></div>
      <div className="h-12 w-full rounded bg-gray-200"></div>
    </div>
  </div>
);

type BillingFormProps = {
  address: any;
  showDialog: boolean;
  setShowDialog: (v: boolean) => void;
  watch: any;
  setValue: any;
  setError: any;
  register: any;
  errors: any;
  handleSubmit: any;
  onSubmit: (inputs: any) => void;
  loading: boolean;
  /** Outside opening hours: the order button waits and this text shows above it. */
  closedMessage?: string | null;
  branches: any[];
  branchesLoading: boolean;
  hasAddressSelected: boolean;
  /** Part of the order paid online first, for the chosen address and payment method (0 = nothing). */
  minimum: OnlineMinimum | null;
  minimumNow: number;
  grandTotal: number;
};

const BillingForm = ({
  address,
  setShowDialog,
  watch,
  setValue,
  setError,
  register,
  errors,
  handleSubmit,
  onSubmit,
  loading,
  closedMessage = null,
  branches,
  branchesLoading,
  hasAddressSelected,
  minimum,
  minimumNow,
  grandTotal,
}: BillingFormProps) => (
  <div className="ct-in-panel mb-6 rounded-lg bg-white px-4 py-6">
    <h2 className="ct-co__title mb-4 text-xl font-bold">معلومات الفاتورة</h2>
    <div className="ct-co__head mb-5 mt-10 flex items-center justify-between">
      <h3 className="ct-co__step mb-2 font-medium">
        {address?.length ? "العناوين المحفوظة" : "لا يوجد عناوين محفوظة"}
      </h3>
      <button
        type="button"
        onClick={() => setShowDialog(true)}
        className="ct-in-btn ct-in-btn--line text-nowrap rounded-md bg-[var(--second-color)] px-3 py-4 text-[var(--main-background)]"
      >
        اضافة عنوان جديد
      </button>
    </div>

    {!address?.length ? (
      <h3 className="ct-in-note text-md flex h-[200px] items-center justify-center bg-slate-50 text-center font-bold text-red-600">
        لم يتم إضافة عنوان، من فضلك قم بإضافة عنوان لاستكمال الطلب
      </h3>
    ) : (
      <AddressList
        addresses={address}
        selectedAddressId={watch("address")?.id || null}
        onSelectAddress={(selectedAddress) => {
          setValue("address", selectedAddress);
          setValue("branch_id", ""); // reset branch when address changes
          setError("address", { type: "manual", message: "" });
        }}
      />
    )}

    {/* Branch selection — shown only after an address is selected */}
    {hasAddressSelected && (
      <div className="ct-co__part mt-6">
        <label htmlFor="checkout-branch" className="ct-co__step mb-2 block text-sm font-medium text-gray-700">
          اختر الفرع
        </label>
        {branchesLoading ? (
          <div className="flex h-12 items-center justify-center rounded-lg border border-gray-200 bg-slate-50">
            <div className="h-5 w-5 animate-spin rounded-full border-2 border-[var(--main-color)] border-t-transparent" />
          </div>
        ) : branches?.length === 0 ? (
          <p className="ct-in-note rounded-lg bg-amber-50 px-4 py-3 text-sm text-amber-700">
            لا توجد فروع متاحة لهذه المنطقة
          </p>
        ) : (
          <SelectInput
            name="branch_id"
            inputId="checkout-branch"
            optionLabel="name"
            options={branches || []}
            loading={branchesLoading}
            className="ct-in-field w-full rounded-lg border border-gray-300 px-4 py-2 focus:border-transparent focus:ring-2 focus:ring-orange-500"
            value={watch("branch_id") || ""}
            setValue={setValue}
            placeholder="اختر الفرع"
            setError={setError}
          />
        )}
        {errors.branch_id && (
          <p className="ct-in-err mt-1 text-sm text-red-600" role="alert">
            {errors.branch_id.message?.toString()}
          </p>
        )}
      </div>
    )}

    <form onSubmit={handleSubmit(onSubmit)} className="ct-co__part space-y-4 pt-6">
      <fieldset>
        <legend className="ct-co__step mb-2 block text-sm font-medium text-gray-700">طريقة الدفع</legend>
        <div className="grid gap-2 sm:grid-cols-2">
          <label className="ct-in-choice flex cursor-pointer items-center gap-3 rounded-lg border border-gray-300 px-4 py-3 has-[:checked]:border-[var(--main-color)] has-[:checked]:bg-[var(--main-color)]/5">
            <input type="radio" value="1" {...register("paymentMethod")} className="accent-[var(--main-color)]" />
            <span>{minimum ? "جزء أونلاين الآن والباقي عند الاستلام" : "الدفع عند الاستلام"}</span>
          </label>
          {onlinePaymentEnabled() && (
            <label className="ct-in-choice flex cursor-pointer items-center gap-3 rounded-lg border border-gray-300 px-4 py-3 has-[:checked]:border-[var(--main-color)] has-[:checked]:bg-[var(--main-color)]/5">
              <input type="radio" value="2" {...register("paymentMethod")} className="accent-[var(--main-color)]" />
              <span>الدفع أونلاين (بطاقة، محفظة، فوري)</span>
            </label>
          )}
        </div>
      </fieldset>
      <div>
        <label htmlFor="checkout-notes" className="ct-co__step mb-1 block text-sm font-medium text-gray-700">
          ملاحظات إضافية
        </label>
        <InputTextarea
          id="checkout-notes"
          rows={4}
          className="ct-in-field w-full rounded-lg border border-gray-300 px-4 py-4 focus:border-transparent focus:ring-2 focus:ring-orange-500"
          {...register("desc")}
        />
        {errors.desc && (
          <p className="ct-in-err mt-1 text-sm text-red-600" role="alert">{errors.desc.message}</p>
        )}
        {errors.address && (
          <p className="ct-in-err mt-1 text-sm text-red-600" role="alert">
            {errors.address.message?.toString()}
          </p>
        )}
        {errors.paymentMethod && (
          <p className="ct-in-err mt-1 text-sm text-red-600" role="alert">
            {errors.paymentMethod.message?.toString()}
          </p>
        )}
      </div>

      {closedMessage && (
        <p role="status" className="ct-in-note rounded-lg bg-amber-50 px-3 py-3 text-center text-sm font-medium text-amber-800">
          {closedMessage}
        </p>
      )}
      {minimum && minimumNow > 0 && <OnlineMinimumNote minimum={minimum} due={minimumNow} total={grandTotal} />}
      <Button
        type="submit"
        loading={loading}
        disabled={Boolean(closedMessage)}
        className="ct-in-btn flex w-full items-center justify-center gap-4 rounded-lg bg-orange-500 py-3 text-center font-semibold text-white transition-colors hover:bg-orange-600"
      >
        {minimumNow > 0 ? `ادفع ${money(minimumNow)} ج.م وأكّد الطلب` : "تأكيد الطلب"}
      </Button>
      {/* Order line (T3): text and links only; the order request is unchanged */}
      <PolicyNotice className="!mt-2" />
    </form>
  </div>
);

type OrderSummaryProps = {
  items: CartItemType[];
  total: number;
  /** VAT the server adds (0 → no line). */
  vat: number;
  vatRate: number;
  /** sub-total + shipping + VAT, as the server stores it. */
  grandTotal: number;
  shippingFees: number;
  /** An address is chosen, so its shipping fee is known. */
  shippingKnown: boolean;
  /** Phones, every theme but Classic: the products are folded under the total until asked for (pages.css). */
  showItems: boolean;
  onToggleItems: () => void;
};

const OrderSummary = ({ items, total, vat, vatRate, grandTotal, shippingFees, shippingKnown, showItems, onToggleItems }: OrderSummaryProps) => (
  <div className="ct-in-panel ct-sum ct-co__sum h-fit w-full flex-1 rounded-lg bg-gray-100 p-6" data-open={showItems || undefined}>
    <h2 className="mb-4 text-xl font-bold">ملخص الطلب</h2>
    <button type="button" className="ct-co__toggle" aria-expanded={showItems} aria-controls="checkout-items" onClick={onToggleItems}>
      {showItems ? "إخفاء المنتجات" : `عرض المنتجات (${items.length})`}
    </button>
    <div id="checkout-items" className="ct-co__items max-h-[500px] space-y-4 overflow-y-auto bg-gray-50 px-10 pb-10">
      {items.map((item) => (
        <div
          key={item.cart_item_id}
          className="ct-co-line flex items-center gap-4 border-t border-gray-200 py-4 max-sm:items-start"
        >
          <div className="ct-co-line__body flex flex-1 items-start justify-start gap-4 max-sm:flex-col">
            <div className="ct-co-line__photo relative h-20 w-20">
              <Image
                src={item.product_image}
                alt={item.product_name ? `صورة المنتج ${item.product_name}` : "صورة منتج"}
                fill
                sizes="80px"
                className="rounded object-cover"
              />
            </div>
            <div className="flex-1">
              <h3 className="font-semibold">{item.product_name}</h3>
              <p className="ct-co-line__unit">{item.qty} × {Number(item.unit_price).toFixed(2)} ج.م</p>
              <p className="ct-co-line__old mt-2 text-end text-sm text-gray-800">
                {item.qty} ×
                {(
                  item.item_total -
                  (item.variations?.reduce(
                    (sum, variation) =>
                      sum +
                      variation.choices.reduce(
                        (choiceSum, choice) => choiceSum + choice.price,
                        0,
                      ),
                    0,
                  ) || 0)
                ).toFixed(1)}
                ج.م
              </p>
              {item.product_note && (
                <p className="mt-1 text-xs text-gray-500">
                  <span className="font-medium">ملاحظة:</span>
                  {item.product_note}
                </p>
              )}
              {item.variations && item.variations.length > 0 && (
                <div className="mt-1">
                  {item.variations.map((variation) => (
                    <div
                      key={variation.main_variation_id}
                      className="flex items-center justify-between gap-1 text-xs text-gray-500"
                    >
                      <span className="font-medium">
                        {variation.main_variation_name}:
                      </span>
                      {variation.choices.map((choice, idx) => (
                        <React.Fragment key={choice.id}>
                          {idx > 0 && <span>, </span>}
                          <bdi>
                            {choice.name} ({choice.price} ج.م+)
                          </bdi>
                        </React.Fragment>
                      ))}
                    </div>
                  ))}
                </div>
              )}
              <div className="mt-1 flex items-center justify-between text-sm text-gray-800">
                <span className="">إجمالي المنتج</span>
                <>{item.item_total.toFixed(2)} ج.م</>
              </div>
            </div>
          </div>
        </div>
      ))}
    </div>
    <div className="ct-sum__rows text-md space-y-2 border-t pt-4 font-bold">
      <div className="flex justify-between text-sm">
        <span>إجمالي المنتجات</span>
        <span>{total.toFixed(2)} ج.م</span>
      </div>
      <div className="flex justify-between text-sm">
        <span>رسوم الشحن</span>
        {shippingKnown ? (
          <span className={shippingFees > 0 ? "text-orange-600" : "text-green-600"}>
            {shippingFees > 0 ? `${shippingFees.toFixed(2)} ج.م` : "مجاني"}
          </span>
        ) : (
          <span className="font-normal text-slate-500">يُحدد بعد اختيار العنوان</span>
        )}
      </div>
      {vat > 0 && (
        <div className="flex justify-between text-sm">
          <span>الضريبة{vatRate > 0 ? ` (${vatRate}%)` : ""}</span>
          <span>{vat.toFixed(2)} ج.م</span>
        </div>
      )}
      <div className="ct-sum__total text-md flex justify-between border-t pt-2">
        <span>{shippingKnown ? "الإجمالي النهائي" : "الإجمالي بدون الشحن"}</span>
        <span>{grandTotal.toFixed(2)} ج.م</span>
      </div>
    </div>
  </div>
);
