import { readsTouched } from "./touched.js";

/*
 * WHAT READS WHEN A RECORD WAS MADE OR TOUCHED, THROUGH A COMPUTED VALUE:
 * what `graview check` warns of (`touched-read-kept`, `document/judge.ts`),
 * in a module of its own so a page that reads the four (`touched.ts`)
 * carries none of the checker's walk.
 */
/** The kinds' computed values, by kind, as a schema's shapes hold them. */
type ComputedShapes = ReadonlyMap<string, { readonly computed?: ReadonlyMap<string, unknown> }>;

const NAMES_READING = new WeakMap<object, ReadonlySet<string>>();

/**
 * The names of every computed value, of any kind or of the whole graph,
 * that reads one of the four, itself or through another computed value of
 * any kind it names: what `graview check` warns of (`touched-read-kept`).
 * A verdict is never judged by it, but by what an evaluation read
 * (`EvalContext.onTouched`). Worked out once per schema's shapes.
 */
export function namesReadingTouched(kinds: ComputedShapes): ReadonlySet<string> {
  const held = NAMES_READING.get(kinds);
  if (held) return held;
  const entries = [...kinds.values()].flatMap((shape) => [...(shape.computed ?? new Map<string, unknown>())]);
  const names = new Set<string>();
  for (let grew = true; grew; ) {
    grew = false;
    for (const [name, expr] of entries) {
      if (names.has(name) || !readsTouchedThrough(expr, names)) continue;
      names.add(name);
      grew = true;
    }
  }
  NAMES_READING.set(kinds, names);
  return names;
}

/**
 * Whether an expression reads one of the four, itself or through a name in
 * `names` (`namesReadingTouched`): an identifier, or a string naming one, as
 * `fact('<name>')` does; a word that happens to match only says too much.
 */
export function readsTouchedThrough(expr: unknown, names: ReadonlySet<string>): boolean {
  if (readsTouched(expr)) return true;
  const walk = (value: unknown): boolean => {
    if (typeof value === "string") return names.has(value);
    if (value === null || typeof value !== "object") return false;
    if (Array.isArray(value)) return value.some(walk);
    return Object.entries(value as Record<string, unknown>).some(([key, inner]) => key !== "t" && walk(inner));
  };
  return names.size > 0 && walk(expr);
}
