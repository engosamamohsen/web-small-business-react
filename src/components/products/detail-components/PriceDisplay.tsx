import { currency } from "@/constants/constansts";
import { ProductType } from "@/lib/types";
import { memo, useMemo } from "react";
import { getEffectiveDiscount, getLinePrices } from "@/lib/pricing-utils";
import { isPriceOnRequest, PRICE_ON_REQUEST } from "@/lib/price-display";

interface PriceDisplayProps {
    product: ProductType;
    /** Pre-discount total per piece: base + selected extras. */
    currentPrice: number;
    /** The selected paid extras inside currentPrice (never discounted). */
    extras?: number;
}

export const PriceDisplay = memo(({ product, currentPrice, extras = 0 }: PriceDisplayProps) => {
    // Discount derived from `discount` OR from price→price_after, so it still
    // shows when the API only sent a reduced price_after.
    const discount = getEffectiveDiscount(
        product.price,
        product.discount,
        product.price_after,
    );

    // Server rule: the discount applies to the base only; extras at full price.
    // price 100, +10 extra, 10% off -> 90 + 10 = 100.
    const prices = useMemo(
        () => getLinePrices(currentPrice - extras, discount, extras),
        [currentPrice, extras, discount],
    );
    const priceDiscount = prices.final;

    // Price 0 (and no paid option picked) = "price on request" (src/lib/price-display.ts)
    if (isPriceOnRequest(currentPrice)) {
        return (
            <div className="ct-pd-price flex flex-col items-start justify-start gap-1">
                <bdi className="ct-pd-price__now mb-2 text-lg font-semibold text-[var(--second-color)]">{PRICE_ON_REQUEST}</bdi>
            </div>
        );
    }

    if (discount > 0) {
        return (
            <div className="ct-pd-price flex flex-col items-start justify-start gap-1">
                <div className="ct-pd-price__old mb-2 text-lg text-gray-500">
                    <bdi>
                        <span className="ct-pd-price__word">السعر قبل الخصم</span> <span className="ct-pd-price__word"> : </span>
                        <span className="line-through">
                            {currentPrice} {currency}
                        </span>
                    </bdi>
                </div>
                <bdi className="ct-pd-price__now mb-2 text-xl font-bold text-gray-900">
                    <bdi className="ct-pd-price__word">السعر بعد الخصم</bdi> <span className="ct-pd-price__word"> : </span>
                    <span>
                        {priceDiscount} {currency}
                    </span>
                </bdi>
                <bdi className="ct-pd-price__save flex items-center text-lg font-semibold text-green-600">
                    <div className="ml-1">
                        <span>وفرْت </span>
                        <span> : </span>
                    </div>
                    <span className="ml-1">
                        {prices.saving} {currency}
                    </span>
                    <span className="ml-2 rounded bg-green-100 px-2 py-1 text-sm font-medium text-green-600">
                        {discount}% خصم
                    </span>
                </bdi>
            </div>
        );
    }

    return (
        <div className="ct-pd-price flex flex-col items-start justify-start gap-1">
            <bdi className="ct-pd-price__now mb-2 text-lg font-normal text-[var(--second-color)]">
                <bdi className="ct-pd-price__word">السعر</bdi> <span className="ct-pd-price__word"> : </span>
                <span>
                    {currentPrice} {currency}
                </span>
            </bdi>
        </div>
    );
});

PriceDisplay.displayName = "PriceDisplay";
