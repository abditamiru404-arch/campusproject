/** Secondary, non-destructive action. */
const CancelButton = ({ onClick, text = "Cancel", type = "button", disabled = false }) => (
  <button type={type} onClick={onClick} disabled={disabled} className="ui-btn ui-btn-secondary">
    {text}
  </button>
);

export default CancelButton;
