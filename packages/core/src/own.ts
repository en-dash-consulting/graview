/*
 * A NAME IS LOOKED UP AS A NAME (Graview HQ
 * feature:f-hub-kinds-named-like-object-members). A kind, a field, a role
 * or a place may be called `constructor`, `toString` or `valueOf`: a table
 * keyed by such names answers only what it holds under that name, never
 * what every object answers to.
 */

/** What `table` holds under `name` itself, or undefined: never a member every object has. */
export function own<T>(table: Readonly<Record<string, T>> | undefined | null, name: string): T | undefined {
  return table != null && Object.hasOwn(table, name) ? table[name] : undefined;
}

/** An empty table keyed by names: no member every object has is in it. */
export function nameTable<T>(): Record<string, T> {
  return Object.create(null) as Record<string, T>;
}

/** The same table, holding only what it was given: a declaration's tables are looked up by name. */
export function asNameTable<T>(given: Readonly<Record<string, T>>): Record<string, T> {
  return Object.assign(nameTable<T>(), given);
}
