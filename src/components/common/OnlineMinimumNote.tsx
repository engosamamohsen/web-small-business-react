import { money, type OnlineMinimum } from "@/lib/online-minimum";

/** Under the order's total: what is paid online now, what is left for delivery, and when the money comes back. */
export default function OnlineMinimumNote({ minimum, due, total }: { minimum: OnlineMinimum; due: number; total: number }) {
  const left = Math.max(0, Math.round((total - due) * 100) / 100);
  return (
    <div className="ct-in-note ct-in-minimum mb-4 rounded-lg border border-slate-200 bg-slate-50 p-4 text-sm text-slate-800" data-testid="online-minimum">
      <div className="flex justify-between gap-3 font-bold">
        <span>ادفع الآن أونلاين</span>
        <span>{money(due)} ج.م</span>
      </div>
      <div className="mt-1 flex justify-between gap-3">
        <span>الباقي عند الاستلام</span>
        <span>{money(left)} ج.م</span>
      </div>
      {minimum.hint && <p className="mt-3 border-t border-slate-200 pt-3 leading-relaxed text-slate-600">{minimum.hint}</p>}
    </div>
  );
}
