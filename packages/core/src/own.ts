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

/*
 * WHAT IS HANDED OUT IS PLAIN DATA (Graview HQ
 * feature:f-public-values-cross-workerd-rpc). A table keyed by names has no
 * prototype so a lookup inside answers only what it holds, but a value a
 * host is handed crosses a Workers RPC call, a worker's message or a
 * structured clone, and the strictest of those copies only objects whose
 * prototype is Object's. Reads of what is handed out go through `own`.
 */

/** A table of names as plain data: each key its own, `constructor` and `toString` among them, never a prototype's. */
export function plainTable<T>(entries: Iterable<readonly [string, T]>): Record<string, T> {
  // `fromEntries` defines each key: even one spelled like a member is the table's own.
  return Object.fromEntries(entries) as Record<string, T>;
}

/**
 * `value` with every object in it that has no prototype made a plain one,
 * as plain data: what is already plain is handed back as it is, and an
 * instance of a class (a Map, a Date) is left alone.
 */
export function plainData<T>(value: T): T {
  return plained(value, new Map()) as T;
}

function plained(value: unknown, seen: Map<object, unknown>): unknown {
  if (value === null || typeof value !== "object") return value;
  const done = seen.get(value);
  if (done !== undefined) return done;
  if (Array.isArray(value)) {
    seen.set(value, value);
    let changed = false;
    const items = value.map((item) => {
      const made = plained(item, seen);
      if (made !== item) changed = true;
      return made;
    });
    const out = changed ? items : value;
    seen.set(value, out);
    return out;
  }
  const prototype = Object.getPrototypeOf(value) as unknown;
  if (prototype !== null && prototype !== Object.prototype) return value;
  seen.set(value, value);
  let changed = prototype === null;
  const entries = Object.entries(value).map(([key, item]) => {
    const made = plained(item, seen);
    if (made !== item) changed = true;
    return [key, made] as const;
  });
  const out = changed ? Object.fromEntries(entries) : value;
  seen.set(value, out);
  return out;
}
