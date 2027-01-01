import { gridSortOf } from "./grid-sort.js";

/* Apart from `grid-sort.ts`, which a page's places read as they first draw: only a drawn grid and a described one put its items in order. On `@graview/core/arrange`. */

/**
 * `items` in the order `sort` says: by the field's value — numbers as
 * numbers, words and dates as words in the page's order — the ones with
 * none last whichever way it runs, and the order they came in where two are
 * the same. Unsaid, as they came.
 */
export function sortForGrid<T>(items: readonly T[], sort: unknown, read: (item: T, field: string) => unknown): readonly T[] {
  const whole = gridSortOf(sort);
  if (!whole) return items;
  const flip = whole.direction === "desc" ? -1 : 1;
  return items
    .map((item, at) => ({ item, at, value: read(item, whole.by) }))
    .sort((a, b) => {
      const none = (a.value === undefined || a.value === null || a.value === "" ? 1 : 0) - (b.value === undefined || b.value === null || b.value === "" ? 1 : 0);
      if (none !== 0) return none;
      if (a.value === b.value || a.value === undefined || a.value === null) return a.at - b.at;
      const order = typeof a.value === "number" && typeof b.value === "number" ? a.value - b.value : String(a.value).localeCompare(String(b.value), undefined, { numeric: true });
      return order === 0 ? a.at - b.at : order * flip;
    })
    .map((one) => one.item);
}
