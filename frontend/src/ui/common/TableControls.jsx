import { ChevronLeft, ChevronRight, Search } from "lucide-react";

/** Result-count + page controls for long academic lists. */
export const Pagination = ({
  page = 1,
  pageCount = 1,
  total = 0,
  pageSize = 10,
  onPageChange,
  label = "records",
}) => {
  if (pageCount <= 1) {
    return (
      <p className="px-1 py-2 text-xs text-[var(--text-muted)]">
        {total} {label}
      </p>
    );
  }

  const first = (page - 1) * pageSize + 1;
  const last = Math.min(page * pageSize, total);
  const pages = Array.from({ length: pageCount }, (_, index) => index + 1).filter(
    (candidate) =>
      candidate === 1 ||
      candidate === pageCount ||
      Math.abs(candidate - page) <= 1,
  );

  return (
    <nav
      aria-label="Pagination"
      className="flex flex-wrap items-center justify-between gap-2 px-1 py-2"
    >
      <p className="text-xs text-[var(--text-muted)]">
        Showing <span className="font-semibold text-[var(--text-primary)]">{first}</span>–
        <span className="font-semibold text-[var(--text-primary)]">{last}</span> of{" "}
        <span className="font-semibold text-[var(--text-primary)]">{total}</span> {label}
      </p>

      <div className="flex items-center gap-1">
        <button
          type="button"
          className="ui-btn ui-btn-secondary ui-btn-sm"
          onClick={() => onPageChange?.(page - 1)}
          disabled={page <= 1}
          aria-label="Previous page"
        >
          <ChevronLeft size={14} />
        </button>

        {pages.map((candidate, index) => {
          const previous = pages[index - 1];
          const showGap = previous && candidate - previous > 1;
          return (
            <span key={candidate} className="flex items-center gap-1">
              {showGap && <span className="px-1 text-xs text-[var(--text-muted)]">…</span>}
              <button
                type="button"
                onClick={() => onPageChange?.(candidate)}
                aria-current={candidate === page ? "page" : undefined}
                className={`ui-btn ui-btn-sm ${
                  candidate === page ? "ui-btn-primary" : "ui-btn-secondary"
                }`}
              >
                {candidate}
              </button>
            </span>
          );
        })}

        <button
          type="button"
          className="ui-btn ui-btn-secondary ui-btn-sm"
          onClick={() => onPageChange?.(page + 1)}
          disabled={page >= pageCount}
          aria-label="Next page"
        >
          <ChevronRight size={14} />
        </button>
      </div>
    </nav>
  );
};

/** Search box with a labelled, debounce-free (local) filter. */
export const SearchField = ({
  value,
  onChange,
  placeholder = "Search…",
  label = "Search",
  id = "table-search",
  className = "",
}) => (
  <div className={`relative ${className}`}>
    <label htmlFor={id} className="sr-only">
      {label}
    </label>
    <Search
      size={15}
      aria-hidden="true"
      className="pointer-events-none absolute left-3 top-1/2 -translate-y-1/2 text-[var(--text-light)]"
    />
    <input
      id={id}
      type="search"
      value={value}
      onChange={(event) => onChange(event.target.value)}
      placeholder={placeholder}
      className="ui-input pl-9"
      autoComplete="off"
    />
  </div>
);

/** Small labelled select used for academic filters. */
export const FilterSelect = ({
  id,
  label,
  value,
  onChange,
  options = [],
  placeholder = "All",
  className = "",
}) => (
  <div className={className}>
    <label htmlFor={id} className="sr-only">
      {label}
    </label>
    <select
      id={id}
      value={value}
      onChange={(event) => onChange(event.target.value)}
      className="ui-select"
      aria-label={label}
    >
      <option value="">{placeholder}</option>
      {options.map((option) => (
        <option key={option.value} value={option.value}>
          {option.label}
        </option>
      ))}
    </select>
  </div>
);

export default Pagination;
