import { Loader2, Save } from "lucide-react";

/** Primary save action. `loading` prevents double submissions. */
const SaveButton = ({
  onClick,
  type = "submit",
  text = "Save changes",
  loading = false,
  disabled = false,
  className = "",
}) => (
  <button
    type={type}
    onClick={onClick}
    disabled={disabled || loading}
    className={`ui-btn ui-btn-primary ${className}`}
  >
    {loading ? (
      <>
        <Loader2 size={16} className="animate-spin" aria-hidden="true" />
        Saving…
      </>
    ) : (
      <>
        <Save size={16} aria-hidden="true" />
        {text}
      </>
    )}
  </button>
);

export default SaveButton;
