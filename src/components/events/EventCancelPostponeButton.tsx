"use client";

// Organizer control for cancelling an event. (Postponing moved into the edit
// form: changing the dates there reschedules and notifies everyone — see
// src/lib/event-reschedule.ts.) `isPaid` changes
// the cancel-confirm copy (cancelling a paid event triggers automatic
// refunds — see event.ts's cancelEvent, and the withdrawal-hold logic in
// organizer-wallet.ts that keeps funds available for exactly this case).
import { useState } from "react";
import { useRouter } from "next/navigation";
import { useTranslations } from "next-intl";
import { cancelEvent, getEventRefundPreview } from "@/app/actions/event";
import { formatPrice } from "@/lib/format-price";

type View = "closed" | "cancel-confirm" | "cancel-result";

type CancelResult = { refundedCount: number; refundedTotalCents: number; pendingReviewCount: number };

export default function EventCancelPostponeButton({
  eventId,
  eventTitle,
  isPaid,
}: {
  eventId: string;
  eventTitle: string;
  startDateTime?: string;
  endDateTime?: string;
  isPaid: boolean;
}) {
  const t = useTranslations("EventCancelPostpone");
  const router = useRouter();
  const [view, setView] = useState<View>("closed");
  const [isLoading, setIsLoading] = useState(false);
  const [error, setError] = useState("");
  const [refundPreview, setRefundPreview] = useState<{ count: number; totalCents: number; feeChargeCents: number } | null>(null);
  const [cancelResult, setCancelResult] = useState<CancelResult | null>(null);

  function close() {
    setView("closed");
    setError("");
    setRefundPreview(null);
    setCancelResult(null);
    router.refresh();
  }

  async function openCancelConfirm() {
    setView("cancel-confirm");
    if (!isPaid) return;
    const preview = await getEventRefundPreview(eventId);
    if (!preview.error) setRefundPreview({
        count: preview.count ?? 0,
        totalCents: preview.totalCents ?? 0,
        feeChargeCents: preview.feeChargeCents ?? 0,
      });
  }

  async function handleCancel() {
    setIsLoading(true);
    setError("");
    const result = await cancelEvent(eventId);
    setIsLoading(false);
    if (result.error) {
      setError(result.error);
      return;
    }
    if (isPaid) {
      setCancelResult({
        refundedCount: result.refundedCount ?? 0,
        refundedTotalCents: result.refundedTotalCents ?? 0,
        pendingReviewCount: result.pendingReviewCount ?? 0,
      });
      setView("cancel-result");
    } else {
      close();
    }
  }



  return (
    <>
      <button
        type="button"
        onClick={openCancelConfirm}
        className="block w-full rounded-lg border border-red-200 px-4 py-3 text-center text-sm font-semibold text-red-600 hover:bg-red-50 transition-colors"
      >
        {t("buttonLabel")}
      </button>

      {view !== "closed" && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center p-4"
          style={{ backgroundColor: "rgba(0,0,0,0.45)" }}
        >
          <div className="bg-white rounded-2xl shadow-2xl w-full max-w-sm p-6 flex flex-col gap-5">
            {view === "cancel-confirm" && (
              <>
                <div>
                  <h2 className="text-lg font-extrabold text-zinc-900">{t("cancelConfirmTitle")}</h2>
                  <p className="mt-1.5 text-sm text-zinc-500">
                    {isPaid ? t("cancelConfirmPaidBody", { eventTitle }) : t("cancelConfirmBody", { eventTitle })}
                  </p>
                </div>
                {isPaid && refundPreview && refundPreview.count > 0 && (
                  <div className="rounded-lg bg-amber-50 border border-amber-200 px-4 py-3">
                    <p className="text-sm font-semibold text-amber-800">
                      {t("cancelRefundPreview", {
                        count: refundPreview.count,
                        amount: formatPrice(refundPreview.totalCents),
                      })}
                    </p>
                    {refundPreview.feeChargeCents > 0 && (
                      <p className="mt-1.5 text-sm text-amber-800">
                        {t("cancelRefundFeeCharge", { amount: formatPrice(refundPreview.feeChargeCents) })}
                      </p>
                    )}
                  </div>
                )}
                {error && <p className="text-sm font-semibold text-red-600">{error}</p>}
                <div className="flex gap-3">
                  <button
                    type="button"
                    onClick={close}
                    disabled={isLoading}
                    className="flex-1 py-2.5 text-sm font-semibold text-zinc-700 border border-zinc-200 rounded-lg hover:bg-zinc-50 transition-colors disabled:opacity-50"
                  >
                    {t("back")}
                  </button>
                  <button
                    type="button"
                    onClick={handleCancel}
                    disabled={isLoading}
                    className="flex-1 py-2.5 text-sm font-semibold text-white bg-[#e21d12] rounded-lg hover:bg-[#d41810] transition-colors disabled:opacity-60"
                  >
                    {isLoading ? t("cancelling") : t("confirmCancel")}
                  </button>
                </div>
              </>
            )}

            {view === "cancel-result" && cancelResult && (
              <>
                <div>
                  <span className="mb-3 flex size-10 items-center justify-center rounded-full bg-emerald-50">
                    <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="#059669" strokeWidth="3" strokeLinecap="round" strokeLinejoin="round">
                      <polyline points="20 6 9 17 4 12" />
                    </svg>
                  </span>
                  <h2 className="text-lg font-extrabold text-zinc-900">{t("cancelResultTitle")}</h2>
                  <p className="mt-1.5 text-sm text-zinc-500">
                    {cancelResult.refundedCount > 0
                      ? t("cancelResultRefunded", {
                          count: cancelResult.refundedCount,
                          amount: formatPrice(cancelResult.refundedTotalCents),
                        })
                      : t("cancelResultNoPayments")}
                  </p>
                  {cancelResult.pendingReviewCount > 0 && (
                    <p className="mt-2 text-sm font-semibold text-amber-700">
                      {t("cancelResultPendingReview", { count: cancelResult.pendingReviewCount })}
                    </p>
                  )}
                </div>
                <button
                  type="button"
                  onClick={close}
                  className="w-full py-2.5 text-sm font-semibold text-white bg-[#e21d12] rounded-lg hover:bg-[#d41810] transition-colors"
                >
                  {t("done")}
                </button>
              </>
            )}

          </div>
        </div>
      )}
    </>
  );
}
