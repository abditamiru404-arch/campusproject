import { useMemo } from "react";
import { ArrowDown, ArrowUp, ChevronsUpDown } from "lucide-react";
import { EmptyState, ErrorState, LoadingState } from "./States";

/**
 * DataTable — the single responsive table implementation for the SIS.
 *
 * Replaces the copy-pasted `<table className="w-full border table-wrapper …">`
 * markup found across ~15 pages, and standardises:
 *   • horizontal scroll container (never overflows the viewport)
 *   • optional sticky first column for wide academic tables
 *   • loading / error / empty states inside the table body
 *   • optional mobile card rendering (`renderMobileCard`) so no academic
 *     information is hidden just to "look responsive"
 *   • accessible caption + sortable headers
 *
 * Columns:
 *   { key, header, render?, align?, className?, headerClassName?, sortable?, sortValue? }
 */
const DataTable = ({
  columns = [],
  rows = [],
  rowKey = (row, index) => row?.id ?? index,
  caption,
  loading = false,
  error = null,
  onRetry,
  emptyTitle = "Nothing to show",
  emptyDescription,
  emptyAction = null,
  stickyFirstColumn = false,
  renderMobileCard,
  rowClassName,
  footer = null,
  dense = false,
  sort = null, // { key, direction } controlled from outside
  onSortChange,
}) => {
  const columnCount = columns.length || 1;

  const sortState = useMemo(() => sort || null, [sort]);

  const handleSort = (column) => {
    if (!column.sortable || !onSortChange) return;
    const isActive = sortState?.key === column.key;
    const nextDirection = isActive && sortState.direction === "asc" ? "desc" : "asc";
    onSortChange({ key: column.key, direction: nextDirection });
  };

  const renderSortIcon = (column) => {
    if (!column.sortable) return null;
    if (sortState?.key !== column.key) {
      return <ChevronsUpDown size={12} aria-hidden="true" className="opacity-50" />;
    }
    return sortState.direction === "asc" ? (
      <ArrowUp size={12} aria-hidden="true" />
    ) : (
      <ArrowDown size={12} aria-hidden="true" />
    );
  };

  const bodyState = loading ? (
    <tr>
      <td colSpan={columnCount}>
        <LoadingState label="Loading records…" variant="skeleton" rows={5} />
      </td>
    </tr>
  ) : error ? (
    <tr>
      <td colSpan={columnCount}>
        <ErrorState message={error} onRetry={onRetry} />
      </td>
    </tr>
  ) : rows.length === 0 ? (
    <tr>
      <td colSpan={columnCount}>
        <EmptyState
          title={emptyTitle}
          description={emptyDescription}
          action={emptyAction}
        />
      </td>
    </tr>
  ) : null;

  const table = (
    <div className="ui-table-scroll">
      <table className="ui-table" aria-busy={loading || undefined}>
        {caption && <caption className="sr-only">{caption}</caption>}
        <thead>
          <tr>
            {columns.map((column, index) => {
              const isSticky = stickyFirstColumn && index === 0;
              const ariaSort = column.sortable
                ? sortState?.key === column.key
                  ? sortState.direction === "asc"
                    ? "ascending"
                    : "descending"
                  : "none"
                : undefined;
              return (
                <th
                  key={column.key}
                  scope="col"
                  aria-sort={ariaSort}
                  className={[
                    column.headerClassName || "",
                    isSticky ? "ui-col-sticky" : "",
                    column.align === "right" ? "text-right" : "",
                    column.align === "center" ? "text-center" : "",
                  ]
                    .filter(Boolean)
                    .join(" ")}
                >
                  {column.sortable && onSortChange ? (
                    <button
                      type="button"
                      onClick={() => handleSort(column)}
                      className="inline-flex items-center gap-1 uppercase tracking-wide hover:text-[var(--text-primary)]"
                    >
                      {column.header}
                      {renderSortIcon(column)}
                    </button>
                  ) : (
                    column.header
                  )}
                </th>
              );
            })}
          </tr>
        </thead>
        <tbody>
          {bodyState ||
            rows.map((row, index) => (
              <tr
                key={rowKey(row, index)}
                className={rowClassName ? rowClassName(row, index) : undefined}
              >
                {columns.map((column, columnIndex) => {
                  const isSticky = stickyFirstColumn && columnIndex === 0;
                  const value = column.render
                    ? column.render(row, index)
                    : row[column.key];
                  return (
                    <td
                      key={column.key}
                      className={[
                        column.className || "",
                        isSticky ? "ui-col-sticky bg-[var(--surface-raised)]" : "",
                        column.align === "right" ? "text-right" : "",
                        column.align === "center" ? "text-center" : "",
                        dense ? "py-1.5" : "",
                      ]
                        .filter(Boolean)
                        .join(" ")}
                    >
                      {value ?? "—"}
                    </td>
                  );
                })}
              </tr>
            ))}
        </tbody>
        {footer}
      </table>
    </div>
  );

  const showCards = renderMobileCard && !loading && !error && rows.length > 0;

  return (
    <div className="ui-card overflow-hidden">
      {/* Mobile card view — keeps every important field readable at 360px */}
      {showCards && (
        <div className="divide-y divide-[var(--border-color)] md:hidden">
          {rows.map((row, index) => (
            <div key={rowKey(row, index)} className="p-3">
              {renderMobileCard(row, index)}
            </div>
          ))}
        </div>
      )}

      {loading || error || rows.length === 0 || !showCards ? (
        table
      ) : (
        <div className="hidden md:block">{table}</div>
      )}
    </div>
  );
};

export default DataTable;
