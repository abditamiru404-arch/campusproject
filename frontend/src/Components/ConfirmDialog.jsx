import { useEffect, useId, useRef } from "react";

/**
 * Accessible confirmation dialog.
 *
 * Improvements over the original:
 *  • focus moves to the *cancel* action on open (safe default) and returns to
 *    the previously focused element on close
 *  • Esc closes, backdrop click closes, content clicks do not
 *  • `aria-describedby` + unique ids so multiple dialogs never collide
 *  • configurable confirm label / tone, and a busy state for async actions
 *  • renders through a fixed overlay that fits small viewports (max-h + scroll)
 */
const ConfirmDialog = ({
  isOpen,
  title,
  message,
  onConfirm,
  onCancel,
  confirmLabel = "Confirm",
  cancelLabel = "Cancel",
  tone = "danger",
  busy = false,
}) => {
  const titleId = useId();
  const descriptionId = useId();
  const cancelRef = useRef(null);
  const previouslyFocused = useRef(null);

  useEffect(() => {
    if (!isOpen) return undefined;

    previouslyFocused.current = document.activeElement;
    // Defer so the element is mounted before focusing.
    const focusTimer = window.setTimeout(() => cancelRef.current?.focus(), 0);

    const onKeyDown = (event) => {
      if (event.key === "Escape") {
        event.stopPropagation();
        onCancel?.();
      }
    };
    window.addEventListener("keydown", onKeyDown);

    const { overflow } = document.body.style;
    document.body.style.overflow = "hidden";

    return () => {
      window.clearTimeout(focusTimer);
      window.removeEventListener("keydown", onKeyDown);
      document.body.style.overflow = overflow;
      if (previouslyFocused.current instanceof HTMLElement) {
        previouslyFocused.current.focus();
      }
    };
  }, [isOpen, onCancel]);

  if (!isOpen) return null;

  const confirmClass =
    tone === "primary"
      ? "ui-btn ui-btn-primary"
      : tone === "neutral"
        ? "ui-btn ui-btn-secondary"
        : "ui-btn ui-btn-danger";

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-black/50 p-4 backdrop-blur-[1px]"
      onClick={onCancel}
      role="presentation"
    >
      <div
        role="dialog"
        aria-modal="true"
        aria-labelledby={titleId}
        aria-describedby={message ? descriptionId : undefined}
        onClick={(event) => event.stopPropagation()}
        className="max-h-[85vh] w-full max-w-md overflow-y-auto rounded-xl border border-[var(--border-color)]
          bg-[var(--surface-raised)] p-5 text-[var(--text-primary)] shadow-xl"
      >
        <h2 id={titleId} className="text-base font-bold">
          {title}
        </h2>
        {message && (
          <p
            id={descriptionId}
            className="mt-2 text-sm leading-relaxed text-[var(--text-secondary)]"
          >
            {message}
          </p>
        )}

        <div className="mt-5 flex flex-col-reverse justify-end gap-2 sm:flex-row">
          <button
            ref={cancelRef}
            type="button"
            onClick={onCancel}
            className="ui-btn ui-btn-secondary"
          >
            {cancelLabel}
          </button>
          <button
            type="button"
            onClick={onConfirm}
            disabled={busy}
            className={confirmClass}
          >
            {confirmLabel}
          </button>
        </div>
      </div>
    </div>
  );
};

export default ConfirmDialog;
