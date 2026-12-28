import { ArrowLeft } from "lucide-react";
import { useNavigate } from "react-router-dom";

/** Back affordance used by page headers. */
const NavigateBackButton = ({ fallback = -1, label = "Go back" }) => {
  const navigate = useNavigate();

  return (
    <button
      type="button"
      aria-label={label}
      title={label}
      onClick={() => navigate(fallback)}
      className="-ml-1 shrink-0 rounded-lg p-1.5 text-[var(--text-muted)] transition-colors hover:bg-[var(--bg-hover)] hover:text-[var(--text-primary)]"
    >
      <ArrowLeft size={18} aria-hidden="true" />
    </button>
  );
};

export default NavigateBackButton;
