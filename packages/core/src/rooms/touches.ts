import { labelOf } from "../schema/define-node.js";
import type { AnySchema } from "../schema/schema.js";
import { MESSAGE_KIND } from "./shape.js";

/*
 * THE RECORDS A MESSAGE NAMES (Graview HQ feature:f-talk-to-the-app): each
 * `@` followed by a record's whole name, and each link whose path names a
 * record's id — read once, when the message is said (and again when its
 * author edits it), and kept on it as `touches`. Read against the graph the
 * acting seat is handed, so a record it may not see is never named.
 */

interface GraphLike {
  getNode(id: string): unknown;
  nodesOfKind(kind: string): readonly unknown[];
}

const WORD = /[\p{L}\p{N}_'-]/u;
/** A link's target in markdown (`[words](target)`), or a bare address or path. */
const LINKS = /\]\(([^)\s]+)\)|\bhttps?:\/\/[^\s<>()]+|(?:^|\s)(\/[^\s<>()]+)/g;
/** The most records a message is read as naming: talk, not an index. */
const MOST_TOUCHES = 24;

/** Each record a link names: a segment of its path that is a record's id. */
function linkedIn(body: string, graph: GraphLike, schema: AnySchema): string[] {
  const found: string[] = [];
  for (const match of body.matchAll(LINKS)) {
    const target = match[1] ?? match[2] ?? match[0];
    const path = target.replace(/^\s+/, "").replace(/^https?:\/\/[^/]+/, "").split(/[?#]/)[0] ?? "";
    for (const segment of path.split("/").reverse()) {
      if (segment === "") continue;
      let id: string;
      try {
        id = decodeURIComponent(segment);
      } catch {
        continue;
      }
      const node = graph.getNode(id) as { readonly id: string; readonly kind: string } | undefined;
      if (node && node.kind !== MESSAGE_KIND && schema.tryDefinition(node.kind)) {
        found.push(node.id);
        break;
      }
    }
  }
  return found;
}

/** Each record named after an `@` by its whole name — the longest name first, so "@Sam Rivera" is Sam Rivera before anybody called Sam. */
function namedIn(body: string, graph: GraphLike, schema: AnySchema): string[] {
  if (!body.includes("@")) return [];
  const names: { readonly id: string; readonly name: string }[] = [];
  for (const definition of schema.definitions) {
    if (definition.kind === MESSAGE_KIND) continue;
    for (const node of graph.nodesOfKind(definition.kind) as { readonly id: string }[]) {
      const name = labelOf(definition as never, node as never).trim().toLowerCase();
      if (name !== "" && name !== node.id.toLowerCase()) names.push({ id: node.id, name });
    }
  }
  names.sort((a, b) => b.name.length - a.name.length);
  const lower = body.toLowerCase();
  const found: string[] = [];
  for (let at = lower.indexOf("@"); at >= 0; at = lower.indexOf("@", at + 1)) {
    if (at > 0 && WORD.test(lower[at - 1]!)) continue;
    const rest = lower.slice(at + 1);
    const whole = names.filter((one) => rest.startsWith(one.name) && !WORD.test(rest[one.name.length] ?? " "));
    // Two records of one name are named by neither.
    if (whole.length > 0 && whole.filter((one) => one.name === whole[0]!.name).length === 1) found.push(whole[0]!.id);
  }
  return found;
}

/**
 * THE RECORDS A BODY NAMES, each once, in the order first named: its
 * `@` mentions of a record by its whole name, then its links to one. The
 * record it is said about (`about`) is not counted again.
 */
export function touchesIn(body: string, graph: GraphLike, schema: AnySchema, about?: string): readonly string[] {
  const all = [...namedIn(body, graph, schema), ...linkedIn(body, graph, schema)];
  return [...new Set(all)].filter((id) => id !== about).slice(0, MOST_TOUCHES);
}
