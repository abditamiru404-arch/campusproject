import { CheckCircle2, Clock, FileSignature, FileX2, MinusCircle, PauseCircle } from "lucide-react";

/**
 * CostSharingStatusBadge — status pill for signing and clearance.
 *
 * `signing` and `clearance` are deliberately separate props/values: an agreement
 * can be signed while clearance is still pending, and the previous UI habit of
 * showing one "status" column hid that. Every badge carries an icon *and* text so
 * the state is not communicated by colour alone.
 */

const SIGNING = {
  signed: { tone: "success", label: "Signed", Icon: FileSignature },
  unsigned: { tone: "warning", label: "Unsigned", Icon: FileX2 },
};

const CLEARANCE = {
  APPROVED: { tone: "success", label: "Approved", Icon: CheckCircle2 },
  PENDING: { tone: "warning", label: "Pending", Icon: Clock },
  HOLD: { tone: "danger", label: "Hold", Icon: PauseCircle },
};

const UNKNOWN = { tone: "neutral", label: "Unknown", Icon: MinusCircle };

const CostSharingStatusBadge = ({ kind = "clearance", value, label, className = "" }) => {
  const isSigning = kind === "signing";
  const resolved = isSigning
    ? SIGNING[value ? "signed" : "unsigned"] || UNKNOWN
    : CLEARANCE[String(value ?? "").toUpperCase()] || UNKNOWN;

  const { tone, label: defaultLabel, Icon } = resolved;

  return (
    <span className={`ui-badge ui-badge-${tone} ${className}`}>
      <Icon size={12} aria-hidden="true" />
      {label || defaultLabel}
    </span>
  );
};

export default CostSharingStatusBadge;
