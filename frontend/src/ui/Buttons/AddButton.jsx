import { Loader2, Plus } from "lucide-react";

/**
 * Primary submit/create button.
 *
 * Restyled onto the shared design tokens while keeping the original
 * `text` / `disabled` contract that every form already passes.
 */
const AddButton = ({ text = "Add", disabled = false, type = "submit", onClick }) => {
  return (
    <button
      type={type}
      onClick={onClick}
      disabled={disabled}
      className="ui-btn ui-btn-primary"
    >
      {disabled ? (
        <>
          <Loader2 size={16} className="animate-spin" aria-hidden="true" />
          Saving…
        </>
      ) : (
        <>
          <Plus size={16} aria-hidden="true" />
          {text}
        </>
      )}
    </button>
  );
};

export default AddButton;
