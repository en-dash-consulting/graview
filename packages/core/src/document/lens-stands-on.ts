/*
 * WHAT A VIEW A LENS DRAWS STANDS ON, WHERE IT DOES NOT SAY (format 2's
 * `of`). One rule, read by both places that write a view: the format's
 * upgrade (`upgrade-to-2.ts`), turning a titled lens into a view, and
 * `add-view` (`edit.ts`), adding one. A view written either way says the
 * same `of` for the same lens and bindings.
 *
 *   - said (`of`, or format 1's `on`): that kind;
 *   - a lens that binds a kind's fields (timeline, calendar, columns, map):
 *     each kind its bindings are keyed by, in the order they are said;
 *   - a lens that binds whole kinds (coverage, board, plan): the kind its
 *     main role binds (`rows`, `slots`, `regions`), the one its picture is
 *     of;
 *   - a lens that binds nothing (blocks, reach): none (blocks says `of`).
 *
 * Imports nothing, so the upgrade, which is history and does not change
 * once released, reads it as data. Every lens Graview draws is in these
 * tables; a lens added later says where it stands here, and no format-1
 * document can name it.
 */

type Json = Record<string, unknown>;

const isObject = (value: unknown): value is Json => typeof value === "object" && value !== null && !Array.isArray(value);

/** The lenses that bind kinds' fields, keyed by kind. */
const FIELD_LENSES: ReadonlySet<string> = new Set(["timeline", "calendar", "columns", "map"]);
/** The role a lens over whole kinds names the kind it is a picture of by. */
const KIND_ROLE: Readonly<Record<string, string>> = { coverage: "rows", board: "slots", plan: "regions" };

/** The kinds a view a lens draws stands on: what it says, else what its bindings name; only kinds the app declares. */
export function kindsALensStandsOn(lens: { readonly said?: unknown; readonly draws: unknown; readonly bindings?: unknown }, kinds: readonly string[]): readonly string[] {
  if (typeof lens.said === "string") return [lens.said];
  const bindings = isObject(lens.bindings) ? lens.bindings : {};
  const name = String(lens.draws);
  if (FIELD_LENSES.has(name)) return Object.keys(bindings).filter((kind) => isObject(bindings[kind]) && kinds.includes(kind));
  const role = KIND_ROLE[name];
  const bound = role !== undefined && isObject(bindings[role]) ? bindings[role]["kind"] : undefined;
  return typeof bound === "string" && kinds.includes(bound) ? [bound] : [];
}

/** The `of` a view says for those kinds: one kind as a word, several as a list, none unsaid. */
export const ofSaid = (of: readonly string[]): { readonly of?: string | readonly string[] } => (of.length === 1 ? { of: of[0]! } : of.length > 1 ? { of: [...of] } : {});
