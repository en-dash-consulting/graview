/** The names an expression reads where an argument could stand: a bare name, and `$arg.<name>`. */
export function namesRead(expr: unknown, names: Set<string> = new Set()): Set<string> {
  if (!expr || typeof expr !== "object") return names;
  const node = expr as { readonly t?: string; readonly name?: string; readonly object?: { readonly t?: string; readonly name?: string } };
  if (node.t === "ident" && node.name) names.add(node.name);
  if (node.t === "member" && node.object?.t === "ident" && node.object.name === "$arg" && node.name) names.add(node.name);
  for (const value of Object.values(node)) if (value && typeof value === "object") namesRead(value, names);
  return names;
}
