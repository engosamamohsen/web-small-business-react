import { PolicySection } from "./PolicySection";
import { policyHref, policyStrings, type PolicyLang, type PolicyPageKey } from "@/lib/policy-pages/strings";
import type { PolicyTexts, PolicyTextSection, ReturnTexts, ShippingTexts } from "@/lib/store-policies";

// The product page's three store policies (owner 2026-11-29: every store shows all three, never empty):
// «سياسة العائدات», «سياسة الدفع عند التسليم» and «سياسة الشحن». The texts come from the store API
// (src/lib/store-policies.ts); when an older API sends nothing, the page keeps exactly the words it always showed.
// StorePolicies.test.tsx pins that the backend's default payload renders word for word like the old page.

/** Today's COD text, used when the store API sends no `cod` (older APIs). */
export const LEGACY_COD_SECTIONS: PolicyTextSection[] = [
    { title: "تعريف الخدمة", items: ["خدمة الدفع عند الاستلام تتيح للعملاء دفع قيمة الطلب نقدًا أو عن طريق البطاقة الائتمانية عند استلام المنتج مباشرة."] },
    { title: "شروط الخدمة", items: ["هذه الخدمة متاحة في مناطق محددة فقط، وسيتم توضيحها أثناء عملية الشراء.", "قد يتم فرض رسوم إضافية على هذه الخدمة وفقًا لسياسة المتجر."] },
    { title: "إجراءات الدفع", items: ["عند تسليم الطلب، يطلب من العميل دفع كامل المبلغ نقدًا أو عن طريق بطاقة الائتمان حسب الخيارات المتاحة.", "إذا لم يكن العميل متواجدًا وقت التسليم، فقد يتم إلغاء الطلب أو إعادة جدولة التسليم."] },
    { title: "مزايا الخدمة", items: ["يمنح العملاء الثقة في استلام المنتج قبل الدفع.", "تسهيل عملية الشراء للأشخاص الذين لا يفضلون الدفع الإلكتروني."] },
    { title: "ملاحظات هامة", items: ["قد يختلف وقت إعداد الطلب والشحن عند اختيار الدفع عند الاستلام بسبب الإجراءات الإضافية.", "لا يمكن إرجاع الطلبات المدفوعة نقدًا عند الاستلام إلا وفقًا لسياسة الإرجاع العامة."] },
];

/** Today's shipping sections 5–7, used when the store API sends no `shipping.texts.*.terms` (older APIs). */
export const LEGACY_SHIPPING_TERMS: PolicyTextSection[] = [
    { title: "تأكيد الطلب", items: ["قد يتم التواصل مع العميل عبر الهاتف أو البريد الإلكتروني لتأكيد الطلب قبل الشحن."] },
    { title: "في حالة تأخر الشحن", items: ["في بعض الحالات الاستثنائية (مثل العطل الرسمية أو الظروف الجوية) قد يحدث تأخير بسيط في الشحن، وسيتم إبلاغ العميل بذلك."] },
    { title: "استلام الطلب", items: ["يرجى التأكد من سلامة المنتج عند الاستلام، وفي حال وجود أي مشكلة يرجى التواصل معنا خلال 24 ساعة من استلام الطلب."] },
];

/**
 * "Read the full …" at the end of a panel (owner 2026-12-13): a plain link to the store's full policy page
 * (/return-policy or /terms), so shoppers and search engines reach it from every product page. The panel body is
 * always in the HTML (it only folds with CSS), so the link is crawlable while the panel is closed.
 * Dark text with an underline, not the theme's main colour: orange (Classic) and red (Street) on white were below
 * the 4.5:1 contrast minimum (all-themes QC, F2, 2026-12-13).
 */
function FullPolicyLink({ page, lang }: { page: PolicyPageKey; lang: PolicyLang }) {
    return (
        <p className="mt-4 border-t border-slate-100 pt-3 text-right">
            <a
                href={policyHref(page, lang)}
                data-full-policy={page}
                className="font-semibold text-slate-800 underline decoration-slate-400 underline-offset-4 hover:decoration-slate-800"
            >
                {policyStrings(lang).fullLink[page]}
            </a>
        </p>
    );
}

/** The heading of an untitled (owner-written) shipping terms section. */
const UNTITLED_TERMS = "شروط إضافية";

function BulletList({ items }: { items: string[] }) {
    return (
        <ul className="space-y-1.5 text-slate-600">
            {items.map((item, j) => (
                <li key={j} className="flex gap-2"><span>•</span><span>{item}</span></li>
            ))}
        </ul>
    );
}

/** Titled sections as heading + bullets (an untitled section is just the bullets), then the owner's note. */
function SectionedPolicy({ texts }: { texts: PolicyTexts }) {
    return (
        <div className="space-y-4 text-right">
            {texts.sections.map((section, i) => (
                <section key={i}>
                    {section.title && <h3 className="mb-2 font-bold text-slate-700">{section.title}</h3>}
                    <BulletList items={section.items} />
                </section>
            ))}
            {texts.note && (
                <section>
                    <h3 className="mb-2 font-bold text-slate-700">شروط إضافية</h3>
                    <p className="whitespace-pre-line text-slate-600">{texts.note}</p>
                </section>
            )}
        </div>
    );
}

export interface StorePoliciesProps {
    /** null/undefined keeps the old text (older store APIs). */
    returnTexts?: ReturnTexts | null;
    codTexts?: PolicyTexts | null;
    shippingTexts?: ShippingTexts | null;
    shippingTerms?: PolicyTextSection[] | null;
    contactEmail?: string | null;
    phone?: string | null;
    whatsappNumber?: string | null;
    whatsappContactLink?: string | null;
    /** Links to the full policy pages at the end of the panels (the product page passes true; off = the old markup). */
    fullPolicyLinks?: boolean;
    /** Language of those links; the product page is Arabic. */
    lang?: PolicyLang;
}

export function StorePolicies({
    returnTexts,
    codTexts,
    shippingTexts,
    shippingTerms,
    contactEmail,
    phone,
    whatsappNumber,
    whatsappContactLink,
    fullPolicyLinks = false,
    lang = "ar",
}: StorePoliciesProps) {
    const cod: PolicyTexts = codTexts && codTexts.sections.length > 0 ? codTexts : { sections: LEGACY_COD_SECTIONS, note: null };
    const terms = shippingTerms && shippingTerms.length > 0 ? shippingTerms : LEGACY_SHIPPING_TERMS;
    // Sections 1–4 are fixed; the terms are numbered from 5 and «التواصل معنا» comes right after them.
    const contactNumber = 5 + terms.length;

    return (
        <div className="mt-6 w-full space-y-4">
            {/* Return Policy */}
            <PolicySection title="سياسة العائدات" icon="↩️">
                {returnTexts && returnTexts.sections.length > 0 ? (
                    <SectionedPolicy texts={returnTexts} />
                ) : (
                <div className="space-y-4 text-right">
                    <section>
                        <h3 className="mb-2 font-bold text-slate-700">شروط العودة</h3>
                        <ul className="space-y-1.5 text-slate-600">
                            <li className="flex gap-2"><span>•</span><span>يمكن للعملاء طلب إرجاع المنتج خلال 14 يومًا من تاريخ استلام الطلب.</span></li>
                            <li className="flex gap-2"><span>•</span><span>يجب أن يكون المنتج بحالته الأصلية وغير مستخدم ومزود بجميع الملصقات والتغليف الأصلي.</span></li>
                        </ul>
                    </section>
                    <section>
                        <h3 className="mb-2 font-bold text-slate-700">إجراءات العودة</h3>
                        <ul className="space-y-1.5 text-slate-600">
                            <li className="flex gap-2"><span>•</span><span>يجب على العميل الاتصال بخدمة العملاء لتقديم طلب الإرجاع والحصول على تعليمات التعبئة والشحن.</span></li>
                            <li className="flex gap-2"><span>•</span><span>يلتزم العميل بتغليف المنتج بشكل آمن قبل إرساله إلى مركز الإرجاع.</span></li>
                        </ul>
                    </section>
                    <section>
                        <h3 className="mb-2 font-bold text-slate-700">المبالغ المستردة</h3>
                        <ul className="space-y-1.5 text-slate-600">
                            <li className="flex gap-2"><span>•</span><span>بعد استلام المنتج ومعاينته، سيتم استرداد المبلغ المدفوع حسب طريقة الدفع المستخدمة.</span></li>
                            <li className="flex gap-2"><span>•</span><span>قد يتم خصم تكاليف الشحن من المبلغ المسترد في حالة الإرجاعات التي لا تتعلق بخطأ في المتجر.</span></li>
                        </ul>
                    </section>
                    <section>
                        <h3 className="mb-2 font-bold text-slate-700">الاستثناءات</h3>
                        <ul className="space-y-1.5 text-slate-600">
                            <li className="flex gap-2"><span>•</span><span>لا يتم قبول إرجاع المنتجات المعدلة أو المستعملة.</span></li>
                            <li className="flex gap-2"><span>•</span><span>قد لا تكون بعض المنتجات قابلة للإرجاع لأسباب تتعلق بالصحة أو السلامة، وسيتم توضيح ذلك عند الشراء.</span></li>
                        </ul>
                    </section>
                </div>
                )}
                {fullPolicyLinks && <FullPolicyLink page="return_policy" lang={lang} />}
            </PolicySection>

            {/* COD Policy */}
            <PolicySection title="سياسة الدفع عند التسليم" icon="💵">
                <SectionedPolicy texts={cod} />
                {fullPolicyLinks && <FullPolicyLink page="terms" lang={lang} />}
            </PolicySection>

            {/* Shipping Policy */}
            <PolicySection title="سياسة الشحن" icon="🚚">
                <div className="space-y-4 text-right">
                    <section>
                        <h3 className="mb-2 font-bold text-slate-700">1. مناطق الشحن</h3>
                        <p className="text-slate-600">{shippingTexts?.coverage ?? "نقوم بالشحن إلى جميع المحافظات داخل جمهورية مصر العربية."}</p>
                    </section>
                    <section>
                        <h3 className="mb-2 font-bold text-slate-700">2. مدة تجهيز الطلب</h3>
                        <p className="text-slate-600">{shippingTexts?.prep ?? "يتم تجهيز الطلب خلال مدة تتراوح بين 24 إلى 48 ساعة من تأكيد الطلب."}</p>
                    </section>
                    <section>
                        <h3 className="mb-2 font-bold text-slate-700">3. مدة الشحن والتوصيل</h3>
                        <p className="text-slate-600">{shippingTexts?.transit ?? "تتراوح مدة الشحن عادة بين 2 إلى 5 أيام عمل حسب المحافظة وموقع العميل."}</p>
                    </section>
                    <section>
                        <h3 className="mb-2 font-bold text-slate-700">4. رسوم الشحن</h3>
                        <p className="text-slate-600">{shippingTexts?.fees ?? "قد تختلف رسوم الشحن حسب موقع التوصيل ويتم توضيحها للعميل قبل إتمام عملية الشراء."}</p>
                    </section>
                    {terms.map((section, i) => (
                        <section key={i}>
                            <h3 className="mb-2 font-bold text-slate-700">{`${5 + i}. ${section.title ?? UNTITLED_TERMS}`}</h3>
                            {/* A titled one-line term is a paragraph, like the old sections 5–7; owner lines are a list. */}
                            {section.title && section.items.length === 1 ? (
                                <p className="text-slate-600">{section.items[0]}</p>
                            ) : (
                                <BulletList items={section.items} />
                            )}
                        </section>
                    ))}
                    <section>
                        <h3 className="mb-2 font-bold text-slate-700">{`${contactNumber}. التواصل معنا`}</h3>
                        <p className="text-slate-600">
                            في حال وجود أي استفسار بخصوص الشحن أو الطلبات يمكنكم التواصل معنا:
                        </p>
                        <ul className="mt-2 space-y-1.5 text-slate-600">
                            {contactEmail && (
                                <li className="flex gap-2">
                                    <span>•</span>
                                    <span>البريد الإلكتروني: <a href={`mailto:${contactEmail}`} className="text-[var(--main-color)] hover:underline">{contactEmail}</a></span>
                                </li>
                            )}
                            {whatsappContactLink && (
                                <li className="flex gap-2">
                                    <span>•</span>
                                    <span>واتساب: <a href={whatsappContactLink} target="_blank" rel="noreferrer" className="text-[var(--main-color)] hover:underline">{whatsappNumber}</a></span>
                                </li>
                            )}
                            {phone && (
                                <li className="flex gap-2">
                                    <span>•</span>
                                    <span>هاتف: <a href={`tel:${phone}`} className="text-[var(--main-color)] hover:underline">{phone}</a></span>
                                </li>
                            )}
                        </ul>
                    </section>
                </div>
                {fullPolicyLinks && <FullPolicyLink page="terms" lang={lang} />}
            </PolicySection>
        </div>
    );
}
