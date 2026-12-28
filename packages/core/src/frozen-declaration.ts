/*
 * A DECLARATION IS DATA, WRITTEN ONCE: a store holds its schema, each
 * kind's definition, its acts and its rules as they were handed, frozen
 * as it takes them — every plain record and list in them, down to where a
 * value is a function or a class's own (a field's parser). A host changes
 * a declaration before it makes a store from it.
 */
const WALKED = new WeakSet<object>();

/** `value`, its plain records and lists frozen all the way down. */
export function frozenDeclaration<T>(value: T): T {
  if (value === null || typeof value !== "object" || WALKED.has(value)) return value;
  const prototype = Object.getPrototypeOf(value) as object | null;
  if (!Array.isArray(value) && prototype !== Object.prototype && prototype !== null) return value;
  WALKED.add(value);
  Object.freeze(value);
  for (const key of Reflect.ownKeys(value)) {
    const held = Object.getOwnPropertyDescriptor(value, key);
    if (held && "value" in held) frozenDeclaration(held.value);
  }
  return value;
}
