import { useState } from "react";
import { CheckCircle2, PauseCircle } from "lucide-react";
import { useConfirm } from "../../context/ConfirmContext";
import { FormField } from "../../ui/common/FormField";
import { InlineNotice } from "../../ui/common/States";

/**
 * CostSharingClearanceActions — approve clearance or place it on hold.
 *
 * Mirrors the API rules rather than inventing them:
 *  • approval is only offered when the agreement is signed — the backend rejects
 *    it otherwise with 422 COST_SHARING_UNSIGNED;
 *  • a Hold asks for a reason first, because the reason is what the student sees
 *    in `remarks`.
 *
 * The component never mutates local status: the parent reloads from the API after
 * the call succeeds, so a failed request cannot leave the page claiming success.
 */
const CostSharingClearanceActions = ({
  agreement,
  canApprove = false,
  submitting = false,
  onUpdate,
  compact = false,
}) => {
  const { showConfirm } = useConfirm();
  const [holdOpen, setHoldOpen] = useState(false);
  const [holdReason, setHoldReason] = useState("");
  const [holdError, setHoldError] = useState("");

  if (!agreement) return null;

  if (!canApprove) {
    return (
      <p className="text-xs text-[var(--text-muted)]">
        Clearance actions require a Registrar, Admin or Finance Officer account.
      </p>
    );
  }

  const signed = Boolean(agreement.agreement_signed);

  const handleApprove = () => {
    showConfirm({
      title: "Approve cost-sharing clearance",
      message: `Approve clearance for ${agreement.student_id} — ${agreement.academic_year} Semester ${agreement.semester}? The student becomes eligible to register for that semester.`,
      confirmLabel: "Approve clearance",
      tone: "primary",
      onConfirm: () => onUpdate?.({ clearance_status: "APPROVED" }),
    });
  };

  const submitHold = () => {
    const reason = holdReason.trim();
    if (!reason) {
      setHoldError("A reason is required so the student knows why registration is blocked.");
      return;
    }
    setHoldError("");
    onUpdate?.({ clearance_status: "HOLD", remarks: reason });
    setHoldOpen(false);
    setHoldReason("");
  };

  return (
    <div className={compact ? "flex flex-wrap gap-2" : "space-y-3"}>
      {!signed && (
        <InlineNotice tone="warning" title="Clearance cannot be approved yet">
          The agreement must be signed before clearance can be approved.
        </InlineNotice>
      )}

      <div className="flex flex-wrap gap-2">
        <button
          type="button"
          className="ui-btn ui-btn-primary ui-btn-sm"
          onClick={handleApprove}
          disabled={!signed || submitting || agreement.clearance_status === "APPROVED"}
        >
          <CheckCircle2 size={14} aria-hidden="true" />
          {agreement.clearance_status === "APPROVED" ? "Clearance approved" : "Approve clearance"}
        </button>

        <button
          type="button"
          className="ui-btn ui-btn-secondary ui-btn-sm"
          onClick={() => {
            setHoldOpen((previous) => !previous);
            setHoldReason(agreement.clearance_status === "HOLD" ? agreement.remarks || "" : "");
          }}
          disabled={submitting || agreement.clearance_status === "HOLD"}
          aria-expanded={holdOpen}
        >
          <PauseCircle size={14} aria-hidden="true" />
          {agreement.clearance_status === "HOLD" ? "On hold" : "Place on hold"}
        </button>
      </div>

      {holdOpen && agreement.clearance_status !== "HOLD" && (
        <div className="rounded-lg border border-[var(--border-color)] bg-[var(--surface-raised)] p-3">
          <FormField
            label="Reason for hold"
            htmlFor="cs-hold-reason"
            required
            error={holdError || undefined}
            hint="Stored as the agreement's administrative remarks and shown to the student."
          >
            <textarea
              id="cs-hold-reason"
              className="ui-textarea"
              rows={2}
              value={holdReason}
              onChange={(event) => setHoldReason(event.target.value)}
              disabled={submitting}
            />
          </FormField>

          <div className="mt-2 flex justify-end gap-2">
            <button
              type="button"
              className="ui-btn ui-btn-secondary ui-btn-sm"
              onClick={() => setHoldOpen(false)}
              disabled={submitting}
            >
              Cancel
            </button>
            <button
              type="button"
              className="ui-btn ui-btn-danger ui-btn-sm"
              onClick={submitHold}
              disabled={submitting}
            >
              {submitting ? "Placing on hold…" : "Place on hold"}
            </button>
          </div>
        </div>
      )}
    </div>
  );
};

export default CostSharingClearanceActions;
