import { Trash2 } from "lucide-react";

/** Row-level destructive action. Keeps the existing red affordance. */
const DeleteButton = ({ onClick, disabled = false, label = "Delete" }) => (
  <button
    type="button"
    onClick={onClick}
    disabled={disabled}
    className={`ui-btn ui-btn-danger ui-btn-sm ${disabled ? "opacity-60" : ""}`}
  >
    <Trash2 size={13} aria-hidden="true" />
    {label}
  </button>
);

export default DeleteButton;
