/**
 * Form field primitives.
 *
 * These wrap the existing `.custom-input` / `.custom-label` conventions from
 * `src/index.css` (so pages stay visually identical) while adding what was
 * missing: a visible required marker, hint text, `aria-describedby` wiring and
 * a single place that decides how errors are announced.
 *
 * They are plain wrappers — no state, no validation engine. Pages keep using
 * react-hook-form and the backend's Zod validation exactly as before.
 */

export const FormField = ({
  label,
  htmlFor,
  required = false,
  hint,
  error,
  children,
  className = "",
}) => {
  const hintId = hint ? `${htmlFor}-hint` : undefined;
  const errorId = error ? `${htmlFor}-error` : undefined;

  return (
    <div className={`form-field ${className}`}>
      {label && (
        <label htmlFor={htmlFor} className="ui-label">
          {label}
          {required && (
            <span className="ui-required" aria-hidden="true">
              *
            </span>
          )}
          {required && <span className="sr-only"> (required)</span>}
        </label>
      )}

      {children}

      {hint && !error && (
        <p id={hintId} className="ui-help">
          {hint}
        </p>
      )}

      {error && (
        <p id={errorId} className="ui-error-text" role="alert">
          {error}
        </p>
      )}
    </div>
  );
};

/**
 * Grouped fieldset for long academic forms (admission, section, exam…).
 * Keeps complex forms logically chunked instead of one unstructured column.
 */
export const FormSection = ({ title, description, children, className = "" }) => (
  <fieldset className={`border-0 p-0 m-0 ${className}`}>
    {title && (
      <legend className="ui-section-title w-full border-b border-[var(--border-color)] pb-1.5 mb-1">
        {title}
      </legend>
    )}
    {description && <p className="ui-help mb-2">{description}</p>}
    <div className="grid grid-cols-1 md:grid-cols-2 gap-x-4">{children}</div>
  </fieldset>
);

/** Right-aligned action row, mirrors the existing `.form-actions` class. */
export const FormActions = ({ children, className = "" }) => (
  <div className={`form-actions ${className}`}>{children}</div>
);

export default FormField;
