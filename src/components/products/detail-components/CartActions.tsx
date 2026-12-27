import { useState, memo, useCallback, useLayoutEffect, useRef, lazy, Suspense } from "react";
import { useCartHook } from "@/hooks/cart/cart";
import { ProductType, SizeOption, ColorOption } from "@/lib/types";
import Cookies from "js-cookie";
import { cn } from "@/utils/utils";
import { InputTextarea } from "primereact/inputtextarea";
import "@/styles/primereact-theme";
import { toast } from "react-toastify";
import { ShoppingCart, Zap, Plus, Minus } from "lucide-react";
import { useSettings } from "@/providers";
import { storeConfig } from "@/lib/store-config";
import { getEffectiveDiscount, getLinePrices } from "@/lib/pricing-utils";
import { isPriceOnRequest } from "@/lib/price-display";
import { contactPhone, resolveWhatsappNumber } from "@/lib/whatsapp-order";
import { AskPriceButton } from "@/components/Product/AskPriceButton";
import type { CartVariation, SelectionCheck } from "@/lib/product/variations";
import { earlyTapRef } from "@/lib/early-tap";

// Lazy-load AuthDialog — only needed when user is not logged in
const AuthDialog = lazy(() => import("@/components/auth/AuthDialog"));

interface FormattedVariations {
    variations: CartVariation[];
}

interface CartActionsProps {
    product: ProductType;
    /** Per-piece base price before discount (product price, or the size's own price). */
    basePrice: number;
    /** Per-piece selected paid extras (never discounted). */
    extrasPrice: number;
    currentColor: ColorOption | null;
    currentSize: SizeOption | null;
    selectedVariations: FormattedVariations;
    /** Can the current option selection be added (src/lib/product/variations.ts → validateSelection). */
    selectionCheck: SelectionCheck;
    onAddedToCart?: () => void;
    settings?: Record<string, any> | null;
}

export const CartActions = memo(({
    product,
    currentColor,
    currentSize,
    selectedVariations,
    selectionCheck,
    basePrice,
    extrasPrice,
    onAddedToCart,
    settings: settingsProp,
}: CartActionsProps) => {
    const [count, setCount] = useState(1);
    const [productNote, setProductNote] = useState("");
    // A note typed before this code arrived is on the screen: keep it, or the order would go without it
    const noteField = useRef<HTMLTextAreaElement>(null);
    useLayoutEffect(() => {
        if (noteField.current?.value) setProductNote(noteField.current.value);
    }, []);
    // Options: a required group with no available choice blocks the product; a required
    // group not picked yet blocks adding until the customer picks (message on click).
    const optionsBlocked = !selectionCheck.ok && selectionCheck.reason === "no_choice_available";
    const [showOptionsHint, setShowOptionsHint] = useState(false);
    // false = made from a recipe and an item ran out (API `in_stock`); older APIs don't send it.
    const inStock = product?.in_stock !== false;
    const [showAuthDialog, setShowAuthDialog] = useState(false);
    // Track what action to run after successful login: "cart" | "buynow"
    const [pendingAction, setPendingAction] = useState<"cart" | "buynow" | null>(null);

    const { loading, addToCart } = useCartHook();
    // Prefer explicitly-passed prop (works across Astro island boundaries)
    // Fall back to context (works when rendered inside a shared SettingsProvider)
    const { settings: contextSettings } = useSettings();
    const settings = settingsProp ?? contextSettings;
    // Discount derived from `discount` OR from price->price_after (mirrors
    // PriceDisplay). Server rule (OrderCalculationService): the discount applies to
    // the BASE only, extras are added at full price once per piece -
    // price 100, +10 extra, 10% off -> 90 + 10 = 100.
    const discount = getEffectiveDiscount(
        product.price,
        product.discount,
        product.price_after,
    );

    const linePrices = getLinePrices(basePrice, discount, extrasPrice);
    // Final per-unit price (extras + discount included) - the local cart
    // stores this so BASIC-plan prices match what the user saw.
    const finalUnitPrice = linePrices.final;
    // Pre-discount per-unit price (extras included), for before-vs-after in the cart.
    const totalPrice = linePrices.original;
    const finalPrice = Math.round(finalUnitPrice * count * 100) / 100;
    const onRequest = isPriceOnRequest(finalUnitPrice);

    // ── Core cart add (called directly or after login) ──────────────────────
    const doAddToCart = useCallback(async () => {
        try {
            const { variations } = selectedVariations;
            await addToCart({
                ...product,
                count,
                currentColor,
                currentSize,
                product_note: productNote,
                variations,
                local_unit_price: finalUnitPrice,
                // Pre-discount per-unit price (variation-inclusive) so the cart
                // can show before-vs-after discount.
                local_original_unit_price: totalPrice,
            });
            setProductNote("");
            onAddedToCart?.();
        } catch (error) {
            toast.error(
                error instanceof Error ? error.message : "فشل إضافة المنتج إلى السلة"
            );
        }
    }, [selectedVariations, addToCart, product, count, currentColor, currentSize, productNote, finalUnitPrice, totalPrice, onAddedToCart]);

    // ── Core buy now (called directly or after login) ────────────────────────
    const doBuyNow = useCallback(async () => {
        try {
            const { variations } = selectedVariations;
            await addToCart({
                ...product,
                count,
                currentColor,
                currentSize,
                product_note: productNote,
                variations,
                local_unit_price: finalUnitPrice,
                // Pre-discount per-unit price (variation-inclusive) so the cart
                // can show before-vs-after discount.
                local_original_unit_price: totalPrice,
            });
            window.location.href = "/shop/cart";
        } catch (error) {
            toast.error(
                error instanceof Error ? error.message : "فشل إضافة المنتج إلى السلة"
            );
        }
    }, [selectedVariations, addToCart, product, count, currentColor, currentSize, productNote, finalUnitPrice, totalPrice]);

    // ── Options guard ─────────────────────────────────────────────────────────
    const checkOptions = useCallback(() => {
        if (selectionCheck.ok) return true;
        setShowOptionsHint(true);
        toast.error(selectionCheck.message, { position: "top-right", autoClose: 3000, rtl: true });
        return false;
    }, [selectionCheck]);

    // ── Auth guard ────────────────────────────────────────────────────────────
    const requireAuth = useCallback((action: "cart" | "buynow") => {
        // BASIC plan: cart is local — never ask the user to authenticate
        if (!storeConfig.canAuthenticate) return true;

        const token = Cookies.get("app_token");
        if (!token) {
            setPendingAction(action);
            setShowAuthDialog(true);
            return false;
        }
        return true;
    }, []);

    const handleAddToCart = useCallback(async () => {
        if (!checkOptions()) return;
        if (!requireAuth("cart")) return;
        await doAddToCart();
    }, [checkOptions, requireAuth, doAddToCart]);

    const handleBuyNow = useCallback(async () => {
        if (!checkOptions()) return;
        if (!requireAuth("buynow")) return;
        await doBuyNow();
    }, [checkOptions, requireAuth, doBuyNow]);

    // ── Called by AuthDialog after successful login ───────────────────────────
    const handleLoginSuccess = useCallback(async () => {
        setShowAuthDialog(false);
        if (pendingAction === "cart") {
            await doAddToCart();
        } else if (pendingAction === "buynow") {
            await doBuyNow();
        }
        setPendingAction(null);
    }, [pendingAction, doAddToCart, doBuyNow]);

    return (
        <>
            <div className="ct-pd__buy mt-4 flex flex-col gap-4">
                {/* Product Note */}
                <div className="ct-pd__note mt-4 w-full">
                    <label
                        htmlFor="product-note"
                        className="mb-2 block text-sm font-medium text-gray-700"
                    >
                        ملاحظات المنتج (اختياري)
                    </label>
                    <InputTextarea
                        id="product-note"
                        ref={noteField}
                        value={productNote}
                        onChange={(e) => setProductNote(e.target.value)}
                        rows={3}
                        className="ct-in-field w-full rounded-xl border border-gray-200 p-3 text-sm focus:border-[var(--main-color)] focus:outline-none focus:ring-2 focus:ring-[var(--main-color)]/20"
                        placeholder="اكتب أي ملاحظات خاصة بالمنتج هنا..."
                    />
                </div>

                {!inStock && (
                    <p role="status" className="ct-in-note ct-in-note--bad rounded-xl bg-red-50 px-4 py-3 text-sm font-semibold text-red-700">
                        غير متاح حالياً — نفد أحد مكوناته
                    </p>
                )}

                {!selectionCheck.ok && (optionsBlocked || showOptionsHint) && (
                    <p role="alert" className="ct-in-note ct-in-note--bad rounded-xl bg-red-50 px-4 py-3 text-sm font-semibold text-red-700">
                        {selectionCheck.message}
                    </p>
                )}

                {/* Quantity Counter */}
                <div className="ct-pd__qty flex items-center justify-between">
                    <span className="text-sm font-medium text-gray-600">الكمية</span>
                    <div className="ct-in-qty flex items-center gap-3 rounded-xl border border-gray-200 bg-white px-3 py-2">
                        <button
                            ref={earlyTapRef}
                            data-early-tap=""
                            onClick={() => setCount((p) => Math.max(p - 1, 1))}
                            disabled={count <= 1}
                            aria-label="تقليل الكمية"
                            className="flex h-7 w-7 items-center justify-center rounded-full text-gray-600 transition hover:bg-gray-100 disabled:opacity-40"
                        >
                            <Minus size={14} />
                        </button>
                        <span className="min-w-[2rem] text-center text-lg font-bold text-gray-800">
                            {count}
                        </span>
                        <button
                            ref={earlyTapRef}
                            data-early-tap=""
                            onClick={() => setCount((p) => p + 1)}
                            aria-label="زيادة الكمية"
                            className="flex h-7 w-7 items-center justify-center rounded-full text-gray-600 transition hover:bg-gray-100"
                        >
                            <Plus size={14} />
                        </button>
                    </div>
                </div>

                {/* Action Buttons — fixed on mobile, inline on desktop */}
                <div
                    className={cn(
                        "ct-buybar flex gap-3",
                        "max-md:fixed max-md:bottom-0 max-md:left-0 max-md:right-0 max-md:z-30",
                        "max-md:flex-row max-md:bg-white max-md:px-4 max-md:py-4 max-md:pb-6",
                        "max-md:shadow-[0_-4px_24px_rgba(0,0,0,0.10)] max-md:border-t max-md:border-gray-100",
                        "md:flex-row md:items-stretch"
                    )}
                >
                    {/* Price on request (price 0 with the picked options): ask the store instead of
                        ordering at 0 (src/lib/price-request.ts; the server refuses it too) */}
                    {onRequest ? (
                        <AskPriceButton
                            product={product}
                            variant="page"
                            contact={{ whatsapp: resolveWhatsappNumber(settings), phone: contactPhone(settings) }}
                        />
                    ) : (
                    <>
                    {/* Add to Cart — outlined */}
                    <button
                        disabled={loading || optionsBlocked || !inStock}
                        ref={earlyTapRef}
                        data-early-tap=""
                        onClick={handleAddToCart}
                        className={cn(
                            "ct-in-btn ct-in-btn--line flex flex-1 items-center justify-center gap-2 rounded-2xl border-2 border-[var(--main-color)] px-5 py-3.5 text-sm font-bold text-[var(--main-color)] transition-all duration-200",
                            "hover:bg-[var(--main-color)]/8 active:scale-[0.98]",
                            (loading || optionsBlocked || !inStock) && "cursor-not-allowed border-gray-300 text-gray-400"
                        )}
                    >
                        {loading ? (
                            <span className="h-4 w-4 animate-spin rounded-full border-2 border-[var(--main-color)] border-t-transparent" />
                        ) : (
                            <ShoppingCart size={16} />
                        )}
                        <span>أضف للسلة</span>
                        {!isPriceOnRequest(finalPrice) && <span className="ct-buybar__price text-xs opacity-70">{finalPrice} ج.م</span>}
                    </button>

                    {/* Buy Now — filled → goes to /shop/cart */}
                    <button
                        disabled={loading || optionsBlocked || !inStock}
                        ref={earlyTapRef}
                        data-early-tap=""
                        onClick={handleBuyNow}
                        className={cn(
                            "ct-in-btn flex flex-1 items-center justify-center gap-2 rounded-2xl bg-[var(--main-color)] px-5 py-3.5 text-sm font-bold text-white shadow-md transition-all duration-200",
                            "hover:opacity-90 active:scale-[0.98]",
                            (loading || optionsBlocked || !inStock) && "cursor-not-allowed bg-gray-300"
                        )}
                    >
                        <Zap size={16} />
                        <span>اشتري الآن</span>
                    </button>
                    </>
                    )}
                </div>

                {/* Spacer so fixed bar doesn't overlap content on mobile */}
                <div className="ct-buybar__spacer h-20 md:hidden" />
            </div>

            {/* Auth Dialog — shown when user is not logged in (premium only). Mounted on demand:
                the lazy dialog can't render on the server. */}
            {storeConfig.canAuthenticate && showAuthDialog && (
                <Suspense fallback={null}>
                    <AuthDialog
                        visible={showAuthDialog}
                        onHide={() => {
                            setShowAuthDialog(false);
                            setPendingAction(null);
                        }}
                        initSettings={settings || {}}
                        onSuccess={handleLoginSuccess}
                    />
                </Suspense>
            )}
        </>
    );
});

CartActions.displayName = "CartActions";
