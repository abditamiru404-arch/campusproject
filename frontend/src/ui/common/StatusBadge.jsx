import { CheckCircle2, CircleSlash, Clock, MinusCircle, XCircle } from "lucide-react";

/**
 * StatusBadge — never communicates state with colour alone.
 *
 * Every badge renders an icon **and** a text label, so attendance, account and
 * academic standing remain distinguishable for colour-blind users and in
 * high-contrast mode.
 */

const TONES = {
  active: { tone: "success", Icon: CheckCircle2 },
  present: { tone: "success", Icon: CheckCircle2 },
  enrolled: { tone: "success", Icon: CheckCircle2 },
  completed: { tone: "success", Icon: CheckCircle2 },
  passed: { tone: "success", Icon: CheckCircle2 },
  approved: { tone: "success", Icon: CheckCircle2 },

  inactive: { tone: "danger", Icon: XCircle },
  absent: { tone: "danger", Icon: XCircle },
  dropped: { tone: "danger", Icon: XCircle },
  failed: { tone: "danger", Icon: XCircle },
  suspended: { tone: "danger", Icon: XCircle },
  withdrawn: { tone: "danger", Icon: XCircle },
  rejected: { tone: "danger", Icon: XCircle },

  pending: { tone: "warning", Icon: Clock },
  probation: { tone: "warning", Icon: Clock },
  late: { tone: "warning", Icon: Clock },
  upcoming: { tone: "warning", Icon: Clock },
  closed: { tone: "neutral", Icon: CircleSlash },

  excused: { tone: "info", Icon: MinusCircle },
  info: { tone: "info", Icon: MinusCircle },
};

const LABELS = {
  active: "Active",
  inactive: "Inactive",
  present: "Present",
  absent: "Absent",
  late: "Late",
  excused: "Excused",
  probation: "Probation",
  graduated: "Graduated",
  suspended: "Suspended",
  withdrawn: "Withdrawn",
};

export const StatusBadge = ({ status, label, className = "" }) => {
  const key = String(status ?? "").trim().toLowerCase();
  const config = TONES[key] || { tone: "neutral", Icon: MinusCircle };
  const { tone, Icon } = config;
  const text = label || LABELS[key] || (key ? key.charAt(0).toUpperCase() + key.slice(1) : "Unknown");

  return (
    <span className={`ui-badge ui-badge-${tone} ${className}`}>
      <Icon size={12} aria-hidden="true" />
      {text}
    </span>
  );
};

/** Attendance percentage pill with an explicit textual qualifier. */
export const AttendanceBadge = ({ percentage }) => {
  const value = Number(percentage);
  if (!Number.isFinite(value)) return <span className="text-[var(--text-muted)]">—</span>;

  const tone = value >= 85 ? "success" : value >= 75 ? "warning" : "danger";
  const qualifier = value >= 85 ? "Good" : value >= 75 ? "At risk" : "Below requirement";

  return (
    <span className={`ui-badge ui-badge-${tone}`} title={`${value.toFixed(1)}% — ${qualifier}`}>
      {value.toFixed(1)}% · {qualifier}
    </span>
  );
};

export default StatusBadge;
