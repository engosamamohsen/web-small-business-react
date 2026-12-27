"use client";
import parse from "html-react-parser";
import { ProductType } from "@/lib/types";
import { useProductOptions } from "./hooks/useProductOptions";
import { useMemo, useState, lazy, Suspense } from "react";
import { useSettingsData } from "@/providers/SettingsProvider";
import type { SettingsData } from "@/providers/SettingsProvider";
import { buildWhatsAppLink, contactPhone, floatingWhatsappNumber } from "@/lib/whatsapp-order";
import { toCartVariations } from "@/lib/product/variations";
import type { PolicyTexts, PolicyTextSection, ReturnTexts, ShippingTexts } from "@/lib/store-policies";

// Detail sub-components
import {
    ProductGallery,
    PriceDisplay,
    VariationsSelector,
    ProductOptions,
    CartActions,
    ProductSpecifications,
    StorePolicies,
    ShareButton,
} from "./detail-components";

import ProductReviews from "./ProductReviews";
import { productRating, type ProductReviewsPage } from "@/lib/product-reviews/api";

// Cart panel (lazy — not needed until user clicks "Add to Cart")
const CartPanel = lazy(() => import("@/components/Cart/CartPanel"));

export default function DetailPage({
    product,
    settings: settingsProp,
    shippingTexts,
    returnTexts,
    codTexts,
    shippingTerms,
    reviews = null,
}: {
    product: ProductType;
    settings?: SettingsData | null;
    /** The store's shipping policy lines from the store API (S1, src/lib/store-policies.ts); null keeps the old text. */
    shippingTexts?: ShippingTexts | null;
    /** The store's return policy from the store API (S2, src/lib/store-policies.ts); null keeps the old text. */
    returnTexts?: ReturnTexts | null;
    /** The store's cash on delivery policy from the store API (src/lib/store-policies.ts); null keeps the old text. */
    codTexts?: PolicyTexts | null;
    /** The store's extra shipping terms (sections 5…); null keeps the old sections 5–7. */
    shippingTerms?: PolicyTextSection[] | null;
    /** First page of the product's shown ratings from the server (docs/product-reviews.md); null loads them here. */
    reviews?: ProductReviewsPage | null;
}) {
    const [isCartOpen, setIsCartOpen] = useState(false);
    // Prefer explicitly-passed prop (works across Astro island boundaries)
    // Fall back to context (works when rendered inside a SettingsProvider)
    const contextSettings = useSettingsData();
    const settings = settingsProp ?? contextSettings;
    // null for missing/placeholder numbers so we never link to the default line
    const whatsappNumber = floatingWhatsappNumber(settings);
    const whatsappContactLink = buildWhatsAppLink(whatsappNumber);


    const {
        selectedSize,
        setSelectedSize,
        selectedColor,
        setSelectedColor,
        selectedVariations,
        handleRadioChange,
        handleOptionalChange,
        isChoiceSelected,
        selectionCheck,
        basePrice,
        optionsExtra,
        currentPrice,
    } = useProductOptions(product);

    const formattedVariations = useMemo(() => {
        // Carry the human-readable variation/choice names + prices so the local
        // (BASIC-plan) cart and the WhatsApp order message can show the selection.
        // The API paths send choice ids only (src/lib/product/variations.ts → toApiVariations).
        return { variations: toCartVariations(product.variations, selectedVariations) };
    }, [selectedVariations, product.variations]);

    const parsedDescription = useMemo(() => {
        return parse(product?.description || "");
    }, [product?.description]);

    return (
        <>
            <div className="ct-in ct-pd container flex min-h-screen flex-col items-center justify-center py-10">
                {/* ── Main product card ── */}
                <div className="ct-pd__card grid w-full grid-cols-1 gap-8 rounded-2xl bg-gray-50 p-6 shadow-sm lg:grid-cols-2 lg:p-10">
                    {/* Gallery */}
                    <div className="ct-pd__photo">
                        <ProductGallery product={product} />
                    </div>

                    {/* Info */}
                    <div className="ct-pd__info flex flex-col gap-2">
                        <div className="flex items-start justify-between gap-4">
                            <h1 className="text-2xl font-bold text-slate-900">{product.name}</h1>
                            <ShareButton productName={product.name} />
                        </div>

                        {/* Category / Sub-category badges */}
                        <div className="flex flex-wrap gap-2">
                            {product?.brand?.name && (
                                <a
                                    href={`/?brand=${product.brand.id}#products`}
                                    className="ct-pd__brand rounded-lg bg-white px-4 py-1.5 text-sm font-semibold text-slate-900 shadow-sm ring-1 ring-slate-200"
                                >
                                    <span className="font-normal text-slate-500">الماركة: </span>
                                    {product.brand.name}
                                </a>
                            )}
                            {product?.category?.name && (
                                <span className="ct-pd__cat rounded-lg bg-white px-4 py-1.5 text-sm font-medium text-slate-700 shadow-sm ring-1 ring-slate-200">
                                    {product.category.name}
                                </span>
                            )}
                            {product?.sub_category?.name && (
                                <span className="ct-pd__cat rounded-lg bg-white px-4 py-1.5 text-sm font-medium text-slate-500 shadow-sm ring-1 ring-slate-200">
                                    {product.sub_category.name}
                                </span>
                            )}
                        </div>

                        {/* Tags */}
                        {product?.tags && product.tags.length > 0 && (
                            <div className="flex flex-wrap gap-1.5">
                                {product.tags.map((tag) => (
                                    <span
                                        key={tag.id}
                                        className="rounded-full bg-[var(--main-color)]/10 px-3 py-0.5 text-xs font-medium text-[var(--main-color)]"
                                    >
                                        #{tag.name}
                                    </span>
                                ))}
                            </div>
                        )}

                        {/* Price */}
                        <PriceDisplay product={product} currentPrice={currentPrice} extras={optionsExtra} />

                        {/* Description */}
                        {product?.description && (
                            <div className="ct-pd__desc mt-2 text-sm leading-relaxed text-slate-600">
                                {parsedDescription}
                            </div>
                        )}

                        {/* Description steps */}
                        {product?.description_steps && product.description_steps.length > 0 && (
                            <div className="mt-3">
                                <h3 className="mb-2 text-base font-semibold text-slate-800">
                                    المواصفات الأساسية
                                </h3>
                                <ul className="space-y-1.5">
                                    {product.description_steps.map((step, i) => (
                                        <li key={i} className="flex items-start gap-2">
                                            <span className="mt-1.5 h-2 w-2 flex-shrink-0 rounded-full bg-[var(--main-color)]" />
                                            <span className="text-sm text-slate-700">{step}</span>
                                        </li>
                                    ))}
                                </ul>
                            </div>
                        )}

                        {/* Variations */}
                        {product.variations && product.variations.length > 0 && (
                            <VariationsSelector
                                variations={product.variations}
                                handleRadioChange={handleRadioChange}
                                handleOptionalChange={handleOptionalChange}
                                isChoiceSelected={isChoiceSelected}
                            />
                        )}

                        {/* Size / Color options */}
                        <ProductOptions
                            sizes={product.sizes}
                            colors={product.colors}
                            selectedSize={selectedSize}
                            selectedColor={selectedColor}
                            onSizeSelect={setSelectedSize}
                            onColorSelect={setSelectedColor}
                        />

                        {/* Cart actions (two buttons) */}
                        <CartActions
                            product={product}
                            selectionCheck={selectionCheck}
                            basePrice={basePrice}
                            extrasPrice={optionsExtra}
                            currentColor={selectedColor}
                            currentSize={selectedSize}
                            selectedVariations={formattedVariations}
                            onAddedToCart={() => setIsCartOpen(true)}
                            settings={settings}
                        />
                    </div>
                </div>

                {/* ── Technical specifications ── */}
                {product.technicalInformation && product.technicalInformation.length > 0 && (
                    <div className="mt-8 w-full">
                        <ProductSpecifications
                            specifications={product.technicalInformation}
                            className="w-full"
                        />
                    </div>
                )}

                {/* ── Ratings and comments (every theme, Classic included: owner's decision 2026-12-14) ── */}
                <ProductReviews productId={product.id} initial={reviews} rating={productRating(product.rating)} />

                {/* ── Policy sections (returns, cash on delivery, shipping): detail-components/StorePolicies.tsx ── */}
                <div className="ct-pd__policies contents">
                <StorePolicies
                    returnTexts={returnTexts}
                    codTexts={codTexts}
                    shippingTexts={shippingTexts}
                    shippingTerms={shippingTerms}
                    contactEmail={settings?.contact_email}
                    phone={contactPhone(settings)}
                    whatsappNumber={whatsappNumber}
                    whatsappContactLink={whatsappContactLink}
                    fullPolicyLinks
                />
                </div>
            </div>

            {/* Cart Panel (lazy-loaded) */}
            <Suspense fallback={null}>
                <CartPanel isOpen={isCartOpen} onClose={() => setIsCartOpen(false)} />
            </Suspense>
        </>
    );
}
