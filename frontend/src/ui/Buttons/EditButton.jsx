import { Pencil } from "lucide-react";

/**
 * Row-level edit action.
 * Adds `disabled` support (callers already passed it, but it was ignored) and a
 * consistent accessible name for icon+label use.
 */
const EditButton = ({ onClick, disabled = false, label = "Edit", compact = false }) => (
  <button
    type="button"
    onClick={onClick}
    disabled={disabled}
    aria-label={compact ? label : undefined}
    className={`ui-btn ui-btn-secondary ui-btn-sm ${disabled ? "opacity-60" : ""}`}
  >
    <Pencil size={13} aria-hidden="true" />
    {label}
  </button>
);

export default EditButton;
