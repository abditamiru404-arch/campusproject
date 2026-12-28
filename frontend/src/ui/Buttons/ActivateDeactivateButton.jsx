import { UserCheck, UserX } from "lucide-react";

/**
 * Account status toggle.
 *
 * The label now states the action that will happen ("Deactivate"/"Activate")
 * and the icon + text make the current state legible without relying on colour.
 */
const ActivateDeactivateButton = ({ status, onClick, disabled = false }) => {
  const isActive = status === "active";

  return (
    <button
      type="button"
      onClick={onClick}
      disabled={disabled}
      className={`ui-btn ui-btn-sm ${
        isActive ? "ui-btn-secondary" : "ui-btn-primary"
      } ${disabled ? "opacity-60" : ""}`}
    >
      {isActive ? (
        <UserX size={13} aria-hidden="true" />
      ) : (
        <UserCheck size={13} aria-hidden="true" />
      )}
      {isActive ? "Deactivate" : "Activate"}
    </button>
  );
};

export default ActivateDeactivateButton;
