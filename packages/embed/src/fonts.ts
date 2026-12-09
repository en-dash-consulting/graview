import { DOCUMENT_FONTS, GRAVIEW_FACE, isSystemFamily, type Brand } from "@graview/core";

/**
 * The families a brand names, in the order it names them — the first family
 * of each stack, which is the one that has to be fetched, then the web fonts
 * it lends its views by family alone. `ui-sans-serif`
 * and friends are the browser's own and are left out.
 */
export function familiesOf(brand: Brand | undefined): readonly string[] {
  const stacks = [brand?.typography?.body, brand?.typography?.display, brand?.typography?.mono];
  const out: string[] = [];
  for (const stack of stacks) {
    const first = stack?.split(",")[0]?.trim().replace(/^["']|["']$/g, "");
    // A face the reader's system has (Georgia, Menlo, a `system-serif` stack) is never fetched (FR-124).
    if (!first || isSystemFamily(first)) continue;
    // Nor the framework's own face: Montserrat is named by `TYPOGRAPHY`, and the host loads it (`@graview/primitives/montserrat.css`) or the system sans stands in.
    if (first.toLowerCase() === GRAVIEW_FACE.toLowerCase()) continue;
    if (!out.includes(first)) out.push(first);
  }
  /*
   * And the faces it lends its views by family alone (HQ f-view-brand-fonts):
   * web fonts the host serves, loaded into the page as the brand's own are,
   * so a view's stylesheet names them as it names any face. A face lent with
   * its own file (src) is the view's host's to load, and a web font the host
   * serves beyond the list (or Montserrat) the host's own.
   */
  for (const font of brand?.views?.fonts ?? []) {
    if (font.src !== undefined) continue;
    // Only the web fonts on the list, by the list's spelling: one the host serves itself is the host's to load.
    const listed = DOCUMENT_FONTS.find((one) => one.toLowerCase() === font.family.toLowerCase());
    if (listed && !out.some((one) => one.toLowerCase() === listed.toLowerCase())) out.push(listed);
  }
  return out;
}

/** The weights a stack's family is asked for, and a lent face's that names none: the four a page draws text in. */
const PAGE_WEIGHTS = [400, 500, 600, 700] as const;

/**
 * The weights a lent face names, as the web-font service is asked for them:
 * "normal" 400, "bold" 700, a number itself, and a variable face's range
 * ("300 700") as its ends and each hundred between. Each asked alone, since
 * the service leaves out a weight a family lacks and keeps the rest, where
 * a range wider than the family's loses the whole family.
 */
function weightsOf(weight: unknown): readonly number[] {
  if (weight === undefined) return PAGE_WEIGHTS;
  const said = String(weight).trim().toLowerCase();
  if (said === "normal") return [400];
  if (said === "bold") return [700];
  const ends = said.split(/\s+/).map(Number);
  if (!ends.every((one) => Number.isInteger(one) && one >= 1 && one <= 1_000)) return PAGE_WEIGHTS;
  const [low, high = low] = ends as [number, number?];
  const out = new Set([low, high]);
  for (let at = Math.ceil(low / 100) * 100; at < high; at += 100) out.add(at);
  return [...out];
}

/**
 * Each family a brand names, and the weights it is asked for, upright and
 * italic (HQ f-view-served-font-weights-and-frames): a stack's family the
 * four a page draws in, upright; a face lent by its family alone the weight
 * and style it names, or the four where it names no weight, and upright 400
 * beside them. One family lent in several weights and styles is asked for
 * all of them. A browser fetches only the files its text draws in.
 */
function askedOf(brand: Brand | undefined): ReadonlyMap<string, { readonly upright: Set<number>; readonly italic: Set<number> }> {
  const asked = new Map<string, { readonly upright: Set<number>; readonly italic: Set<number> }>();
  const families = familiesOf(brand);
  const of = (family: string) => {
    const key = family.toLowerCase();
    if (!asked.has(key)) asked.set(key, { upright: new Set(), italic: new Set() });
    return asked.get(key)!;
  };
  const stacks = new Set([brand?.typography?.body, brand?.typography?.display, brand?.typography?.mono].map((stack) => stack?.split(",")[0]?.trim().replace(/^["']|["']$/g, "").toLowerCase()));
  for (const family of families) if (stacks.has(family.toLowerCase())) for (const weight of PAGE_WEIGHTS) of(family).upright.add(weight);
  for (const font of brand?.views?.fonts ?? []) {
    if (font.src !== undefined || !families.some((one) => one.toLowerCase() === font.family.toLowerCase())) continue;
    // Upright 400 always: a family asked only for what it lacks is refused whole, and alone in the link fails the link, where beside 400 what it lacks is left out.
    of(font.family).upright.add(400);
    const set = String(font.style ?? "normal").toLowerCase() === "italic" ? of(font.family).italic : of(font.family).upright;
    for (const weight of weightsOf(font.weight)) set.add(weight);
  }
  return asked;
}

/** A Google Fonts stylesheet URL for those families, each in the weights and styles it is drawn in, or null when there is nothing to fetch. */
export function fontsLink(brand: Brand | undefined): string | null {
  const families = familiesOf(brand);
  if (families.length === 0) return null;
  const asked = askedOf(brand);
  const query = families.map((family) => {
    const { upright, italic } = asked.get(family.toLowerCase())!;
    const sorted = (weights: Set<number>) => [...weights].sort((a, b) => a - b);
    // The service's form: weights alone where none is italic, else each an (italic, weight) pair, upright first, in order.
    const axes = italic.size === 0 ? `wght@${sorted(upright).join(";")}` : `ital,wght@${[...sorted(upright).map((weight) => `0,${weight}`), ...sorted(italic).map((weight) => `1,${weight}`)].join(";")}`;
    return `family=${encodeURIComponent(family).replace(/%20/g, "+")}:${axes}`;
  });
  return `https://fonts.googleapis.com/css2?${query.join("&")}&display=swap`;
}
