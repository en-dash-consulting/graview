/*
 * WHAT A GUEST SENT, AS PLAIN DATA: copied once, within a bound, and what is
 * judged, shown and sent on from then is the copy.
 */
export interface PlainMost {
  /** Values, however deep. */
  readonly values: number;
  /** Characters, of text and of names. */
  readonly text: number;
}

/** The most an act from a view may come to: more than any record holds, and no more than a host takes in one message. */
export const MOST_ACT: PlainMost = { values: 200_000, text: 12_000_000 };
const DEEPEST = 60;

/** Whether a value is an object of names and values, and no other kind of thing. */
export function isPlain(value: unknown): value is Record<string, unknown> {
  if (typeof value !== "object" || value === null || Array.isArray(value)) return false;
  const proto = Object.getPrototypeOf(value) as object | null;
  /* `Object.prototype`, of whichever window made it, is the one prototype with none of its own. */
  return proto === null || Object.getPrototypeOf(proto) === null;
}

/** A copy of `value` as plain data, or nothing where it holds something that is none, or more than it may. */
export function plainCopy(value: unknown, most: PlainMost): { readonly value: unknown } | undefined {
  let { values, text } = most;
  const TOO_MUCH = {};
  const copy = (one: unknown, depth: number): unknown => {
    values -= 1;
    if (typeof one === "string") text -= one.length;
    if (values < 0 || text < 0 || depth > DEEPEST) throw TOO_MUCH;
    if (one === null || one === undefined || typeof one === "string" || typeof one === "boolean" || typeof one === "number") return one;
    if (Array.isArray(one)) {
      if (one.length > values) throw TOO_MUCH;
      return Array.from(one, (each) => copy(each, depth + 1));
    }
    if (!isPlain(one)) throw TOO_MUCH;
    return Object.fromEntries(
      Object.keys(one).map((key) => {
        text -= key.length;
        return [key, copy(one[key], depth + 1)];
      }),
    );
  };
  try {
    return { value: copy(value, 0) };
  } catch (error) {
    if (error === TOO_MUCH) return undefined;
    throw error;
  }
}

/** Whether any string in a value, at any depth, is one `test` names. */
export function anyText(value: unknown, test: (text: string) => boolean): boolean {
  if (typeof value === "string") return test(value);
  if (Array.isArray(value)) return value.some((one) => anyText(one, test));
  if (typeof value === "object" && value !== null) return Object.values(value).some((one) => anyText(one, test));
  return false;
}

/**
 * Plain data with its text composed (NFC): what is put to a person is what is
 * written, letter for letter, where one letter may be stored two ways and
 * drawn the same.
 */
export function composed<T>(value: T): T {
  if (typeof value === "string") return value.normalize("NFC") as T;
  if (Array.isArray(value)) return value.map((one) => composed(one)) as T;
  if (typeof value === "object" && value !== null) return Object.fromEntries(Object.entries(value).map(([key, one]) => [key, composed(one)])) as T;
  return value;
}
