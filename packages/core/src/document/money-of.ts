import type { GraviewDocument } from "./schema.js";

/*
 * Apart from `brand.ts`, which only a compile reads: a page handed a compiled
 * app reads its money as it opens, and the brand as the compile made it.
 */
/** The app's money (FR-100): what `{x | money}` says, from the brand's currency and locale alone — and its zone, the clock an instant is said on. */
export function moneyOf(document: GraviewDocument): { currency?: string; locale?: string; timeZone?: string } {
  const { currency, locale, timeZone } = document.brand ?? {};
  return { ...(currency ? { currency } : {}), ...(locale ? { locale } : {}), ...(timeZone ? { timeZone } : {}) };
}

