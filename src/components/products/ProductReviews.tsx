// Product page ratings section (docs/product-reviews.md, P2), the same in every theme (Classic included, owner's
// decision 2026-12-14): the average and count of shown ratings, the newest shown ratings with "Show more", and a
// form anyone can send (name + mobile + stars + comment). A sent rating stays hidden until the store owner shows
// it, so the thank-you says so and the list does not change. Styles: reviews.css (form, loaded by the product page) + product-rating.css (Layout.astro).
import { useEffect, useId, useRef, useState } from "react";
import { getApiUrl } from "@/lib/config";
import {
    FIRST_PAGE,
    getProductReviews,
    ReviewApiError,
    reviewDate,
    sendProductReview,
    validateProductReview,
    type ProductRating,
    type ProductReviewInput,
    type ProductReviewsPage,
} from "@/lib/product-reviews/api";
import { productReviewsStrings } from "@/lib/product-reviews/strings";
import type { PublicReview } from "@/lib/reviews/api";
import type { ReviewsLang } from "@/lib/reviews/strings";
import { earlyTapRef } from "@/lib/early-tap";
import RatingStars from "@/components/Reviews/RatingStars";

interface Props {
    productId: number;
    /** First page from the server (null: it was slow or failed, so the browser loads it). */
    initial: ProductReviewsPage | null;
    /** The product API's rating (shown ratings only); used until the list answers. */
    rating: ProductRating | null;
    lang?: ReviewsLang;
    /** Tests: the API base (the browser uses getApiUrl()). */
    apiBase?: string;
}

type FieldErrors = Partial<Record<keyof ProductReviewInput, string>>;
const EMPTY: ProductReviewInput = { name: "", phone: "", rating: 0, message: "", website: "" };

function Stars({ value }: { value: number }) {
    return (
        <span className="ct-pr__stars" aria-hidden="true">
            {"★".repeat(value)}
            <span className="ct-pr__stars-off">{"★".repeat(5 - value)}</span>
        </span>
    );
}

export default function ProductReviews({ productId, initial, rating, lang = "ar", apiBase }: Props) {
    const t = productReviewsStrings(lang);
    const uid = useId();
    const [reviews, setReviews] = useState<PublicReview[]>(initial?.reviews ?? []);
    const [page, setPage] = useState(initial?.page ?? 0);
    const [lastPage, setLastPage] = useState(initial?.lastPage ?? 1);
    const [summary, setSummary] = useState<ProductRating | null>(
        initial ? (initial.count > 0 ? { count: initial.count, average: initial.average } : null) : rating,
    );
    const [loading, setLoading] = useState(false);
    const [loadError, setLoadError] = useState(false);

    const [open, setOpen] = useState(false);
    const [form, setForm] = useState<ProductReviewInput>(EMPTY);
    const [errors, setErrors] = useState<FieldErrors>({});
    const [formError, setFormError] = useState<string | null>(null);
    const [sending, setSending] = useState(false);
    const [sent, setSent] = useState(false);
    const [hover, setHover] = useState(0);
    const formRef = useRef<HTMLFormElement>(null);
    const sentRef = useRef<HTMLDivElement>(null);

    const base = () => apiBase ?? getApiUrl();

    async function load(next: number) {
        setLoading(true);
        setLoadError(false);
        try {
            const result = await getProductReviews(base(), productId, next, FIRST_PAGE);
            setReviews((list) => {
                const seen = new Set(list.map((r) => r.id));
                return next === 1 ? result.reviews : [...list, ...result.reviews.filter((r) => !seen.has(r.id))];
            });
            setPage(result.page);
            setLastPage(result.lastPage);
            setSummary(result.count > 0 ? { count: result.count, average: result.average } : null);
        } catch {
            setLoadError(true);
        } finally {
            setLoading(false);
        }
    }

    // The server could not get the list in time, but the product has shown ratings: load them here
    useEffect(() => {
        if (initial === null && rating && rating.count > 0) void load(1);
        // eslint-disable-next-line react-hooks/exhaustive-deps
    }, []);

    useEffect(() => {
        if (sent) sentRef.current?.focus();
    }, [sent]);

    function set<K extends keyof ProductReviewInput>(key: K, value: ProductReviewInput[K]) {
        setForm((f) => ({ ...f, [key]: value }));
        if (errors[key]) setErrors((e) => ({ ...e, [key]: undefined }));
    }

    async function submit(event: { preventDefault: () => void }) {
        event.preventDefault();
        if (sending) return;
        setFormError(null);
        const local = validateProductReview(form);
        const messages: Record<keyof ProductReviewInput, string> = { rating: t.errRating, name: t.errName, phone: t.errPhone, message: t.errMessage, website: "" };
        const found = (Object.keys(local) as (keyof ProductReviewInput)[]).filter((k) => k in messages);
        if (found.length) {
            setErrors(Object.fromEntries(found.map((k) => [k, messages[k]])));
            const first = formRef.current?.querySelector<HTMLElement>(`[data-field="${found[0]}"]`);
            first?.focus({ preventScroll: true });
            first?.scrollIntoView?.({ block: "center" });
            return;
        }
        setSending(true);
        try {
            await sendProductReview(base(), productId, form, lang, { network: t.errNetwork, unknown: t.errUnknown, tooMany: t.errTooMany, closed: t.errClosed });
            setSent(true);
            setOpen(false);
            setForm(EMPTY);
        } catch (error) {
            if (error instanceof ReviewApiError && error.kind === "invalid" && Object.keys(error.fields).length) setErrors(error.fields as FieldErrors);
            else setFormError(error instanceof ReviewApiError ? error.message : t.errUnknown);
        } finally {
            setSending(false);
        }
    }

    const shownStars = hover || form.rating;
    const hasMore = page > 0 && page < lastPage;

    return (
        <section className="ct-rv ct-pr" aria-labelledby={`${uid}-title`} lang={lang} dir={t.dir}>
            <div className="ct-rv-card">
                <div className="ct-pr__head">
                    <h2 id={`${uid}-title`} className="ct-pr__title">{t.sectionTitle}</h2>
                    <div className="ct-pr__summary">
                        {summary && <RatingStars rating={summary} size="lg" lang={lang} />}
                        {!open && (
                            <button type="button" ref={earlyTapRef} data-early-tap="" className="ct-rv-btn" onClick={() => { setOpen(true); setSent(false); }} aria-expanded={false} aria-controls={`${uid}-form`}>
                                {t.write}
                            </button>
                        )}
                    </div>
                </div>

                {sent && (
                    <div className="ct-rv-sent ct-pr__sent" role="status" tabIndex={-1} ref={sentRef}>
                        <span className="ct-rv-sent__icon" aria-hidden="true">✓</span>
                        <h3>{t.sentTitle}</h3>
                        <p>{t.sentBody}</p>
                    </div>
                )}

                {open && (
                    <form id={`${uid}-form`} ref={formRef} className="ct-pr__form" onSubmit={submit} noValidate aria-labelledby={`${uid}-form-title`}>
                        <h3 id={`${uid}-form-title`} className="ct-rv-h2">{t.formTitle}</h3>
                        <p className="ct-rv-muted">{t.formLead}</p>

                        <fieldset className="ct-rv-field" aria-describedby={errors.rating ? `${uid}-rating-err` : undefined}>
                            <legend>
                                {t.ratingLegend} <span aria-hidden="true">*</span>
                            </legend>
                            <div className="ct-rv-picker" onMouseLeave={() => setHover(0)}>
                                {[1, 2, 3, 4, 5].map((n) => (
                                    <label key={n} className={n <= shownStars ? "is-on" : ""} onMouseEnter={() => setHover(n)}>
                                        <input
                                            type="radio"
                                            name={`${uid}-rating`}
                                            value={n}
                                            checked={form.rating === n}
                                            onChange={() => set("rating", n)}
                                            data-field={n === 1 ? "rating" : undefined}
                                            aria-label={t.starsLabel(n)}
                                        />
                                        <span aria-hidden="true">★</span>
                                    </label>
                                ))}
                                <span className="ct-rv-muted ct-rv-picker__hint">{form.rating ? t.starsLabel(form.rating) : t.ratingHint}</span>
                            </div>
                            {errors.rating && <p id={`${uid}-rating-err`} className="ct-rv-err">{errors.rating}</p>}
                        </fieldset>

                        <div className="ct-rv-field">
                            <label htmlFor={`${uid}-name`}>
                                {t.name} <span aria-hidden="true">*</span>
                            </label>
                            <input
                                id={`${uid}-name`}
                                data-field="name"
                                type="text"
                                autoComplete="name"
                                maxLength={80}
                                value={form.name}
                                placeholder={t.namePlaceholder}
                                onChange={(e) => set("name", e.target.value)}
                                aria-invalid={Boolean(errors.name)}
                                aria-describedby={errors.name ? `${uid}-name-err` : undefined}
                                required
                            />
                            {errors.name && <p id={`${uid}-name-err`} className="ct-rv-err">{errors.name}</p>}
                        </div>

                        <div className="ct-rv-field">
                            <label htmlFor={`${uid}-phone`}>
                                {t.phone} <span aria-hidden="true">*</span>
                            </label>
                            <input
                                id={`${uid}-phone`}
                                data-field="phone"
                                type="tel"
                                inputMode="tel"
                                dir="ltr"
                                autoComplete="tel"
                                maxLength={20}
                                value={form.phone}
                                placeholder={t.phonePlaceholder}
                                onChange={(e) => set("phone", e.target.value)}
                                aria-invalid={Boolean(errors.phone)}
                                aria-describedby={`${uid}-phone-hint${errors.phone ? ` ${uid}-phone-err` : ""}`}
                                required
                            />
                            <p id={`${uid}-phone-hint`} className="ct-rv-muted ct-rv-hint">{t.phoneHint}</p>
                            {errors.phone && <p id={`${uid}-phone-err`} className="ct-rv-err">{errors.phone}</p>}
                        </div>

                        <div className="ct-rv-field">
                            <label htmlFor={`${uid}-message`}>
                                {t.message} <span aria-hidden="true">*</span>
                            </label>
                            <textarea
                                id={`${uid}-message`}
                                data-field="message"
                                rows={4}
                                maxLength={1000}
                                value={form.message}
                                placeholder={t.messagePlaceholder}
                                onChange={(e) => set("message", e.target.value)}
                                aria-invalid={Boolean(errors.message)}
                                aria-describedby={errors.message ? `${uid}-message-err` : undefined}
                                required
                            />
                            <p className="ct-rv-muted ct-rv-count" aria-hidden="true">{form.message.length}/1000</p>
                            {errors.message && <p id={`${uid}-message-err`} className="ct-rv-err">{errors.message}</p>}
                        </div>

                        {/* Honeypot: hidden from people and screen readers; bots fill it */}
                        <div className="ct-rv-hp" aria-hidden="true">
                            <label htmlFor={`${uid}-website`}>Website</label>
                            <input id={`${uid}-website`} type="text" tabIndex={-1} autoComplete="off" value={form.website} onChange={(e) => set("website", e.target.value)} />
                        </div>

                        {formError && <p className="ct-rv-alert" role="alert">{formError}</p>}

                        <div className="ct-pr__form-actions">
                            <button type="submit" className="ct-rv-btn" disabled={sending}>{sending ? t.sending : t.send}</button>
                            <button type="button" className="ct-rv-btn ct-rv-btn--ghost" onClick={() => setOpen(false)} disabled={sending}>{t.cancel}</button>
                        </div>
                    </form>
                )}

                {reviews.length > 0 ? (
                    <ul className="ct-pr__list">
                        {reviews.map((r) => (
                            <li key={r.id} className="ct-pr__item">
                                <div className="ct-pr__meta">
                                    <span className="ct-pr__name">{r.name}</span>
                                    <span role="img" aria-label={t.starsLabel(r.rating)}><Stars value={r.rating} /></span>
                                    {reviewDate(r.created_at, lang) && <span className="ct-pr__date">{reviewDate(r.created_at, lang)}</span>}
                                </div>
                                {r.message && <p className="ct-pr__msg">{r.message}</p>}
                            </li>
                        ))}
                    </ul>
                ) : (
                    !loading && !summary && !open && <p className="ct-rv-muted ct-pr__none">{t.none}</p>
                )}

                {loadError && (
                    <p className="ct-rv-alert" role="alert">
                        {t.loadFailed}
                        <button type="button" className="ct-rv-btn ct-rv-btn--ghost" onClick={() => load(page > 0 ? page + 1 : 1)}>{t.retry}</button>
                    </p>
                )}

                {(hasMore || loading) && (
                    <div className="ct-pr__actions">
                        <button type="button" className="ct-rv-btn ct-rv-btn--ghost" onClick={() => load(page + 1)} disabled={loading}>
                            {loading ? t.loading : t.more}
                        </button>
                    </div>
                )}
            </div>
        </section>
    );
}
