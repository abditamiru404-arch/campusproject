import { useMemo, useState } from "react";

/**
 * Client-side search + sort + pagination for the lists the backend returns in
 * full (students, faculty, notifications).
 *
 * Deliberately *not* a data-fetching abstraction: pages still fetch their own
 * data with `api` and pass the array in. This only removes the duplicated
 * filter/paginate/sort code that was copy-pasted into every list page, and it
 * never invents records — an empty result always means an empty result.
 *
 * @param {Array} rows
 * @param {object} options
 * @param {Array<string>} options.searchFields  keys searched as strings
 * @param {number} options.pageSize
 * @param {object} options.sorters              { [key]: (row) => comparable }
 * @param {{key:string,direction:"asc"|"desc"}} options.initialSort
 */
export const useClientTable = (
  rows = [],
  { searchFields = [], pageSize = 10, sorters = {}, initialSort = null } = {},
) => {
  const [query, setQuery] = useState("");
  const [page, setPage] = useState(1);
  const [sort, setSort] = useState(initialSort);

  const safeRows = Array.isArray(rows) ? rows : [];

  const filtered = useMemo(() => {
    const term = query.trim().toLowerCase();
    if (!term) return safeRows;

    return safeRows.filter((row) =>
      searchFields.some((field) => {
        const value =
          typeof field === "function" ? field(row) : field.split(".").reduce(
            (accumulator, part) => (accumulator == null ? accumulator : accumulator[part]),
            row,
          );
        return String(value ?? "").toLowerCase().includes(term);
      }),
    );
  }, [safeRows, query, searchFields]);

  const sorted = useMemo(() => {
    if (!sort?.key || !sorters[sort.key]) return filtered;
    const accessor = sorters[sort.key];
    const direction = sort.direction === "desc" ? -1 : 1;

    return [...filtered].sort((left, right) => {
      const a = accessor(left);
      const b = accessor(right);
      if (a == null) return 1;
      if (b == null) return -1;
      if (typeof a === "number" && typeof b === "number") return (a - b) * direction;
      return String(a).localeCompare(String(b), undefined, { numeric: true }) * direction;
    });
  }, [filtered, sort, sorters]);

  const total = sorted.length;
  const pageCount = Math.max(1, Math.ceil(total / pageSize));
  const safePage = Math.min(Math.max(page, 1), pageCount);
  const pageItems = useMemo(
    () => sorted.slice((safePage - 1) * pageSize, safePage * pageSize),
    [sorted, safePage, pageSize],
  );

  const updateQuery = (next) => {
    setQuery(next);
    setPage(1); // a new search always restarts at page 1
  };

  return {
    query,
    setQuery: updateQuery,
    page: safePage,
    setPage,
    pageCount,
    pageSize,
    pageItems,
    filteredCount: total,
    totalCount: safeRows.length,
    sort,
    setSort,
  };
};

export default useClientTable;
