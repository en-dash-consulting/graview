import type { GraphEdge } from "../../src/graph/types.js";
import type { GraviewDocument, MigrationOptions, StoredGraph } from "../../src/document/index.js";
import { rng } from "./unseen-worlds.js";

/*
 * RANDOM CHANGES TO RANDOM APPS, OVER RANDOM RECORDS: what a migration plan
 * is held to whole and record by record (Cloud PS-9). A declaration of two
 * to five kinds over most field types, unique fields held across the app,
 * as written, within a relation and within sight, required fields with
 * defaults, people, kinds never archived, a relation to another app's kind,
 * and rooms; then a change made of random edits to it (kinds, fields and
 * relations renamed, retyped, dropped, required, added with a fill, made
 * unique; a room dropped or added; a kind of the app's named `message`).
 * The records hold values of any type, archived and left alone, and the
 * framework's messages in rooms that stay, go, or are the host's, some
 * about a record and some tombstones; the links include ones of the
 * framework's own, and ones to a record nobody holds. Seeded, so a failing
 * world is named by its seed.
 */

export interface MigrationWorld {
  readonly before: GraviewDocument;
  readonly after: GraviewDocument;
  readonly graph: StoredGraph;
  readonly options: MigrationOptions;
}

type Spec = Record<string, unknown>;
type Kind = { fields: Record<string, Spec>; edges?: Record<string, Spec>; people?: boolean; archives?: boolean; renamedFrom?: string };

const TYPES = ["string", "text", "number", "integer", "boolean", "date", "datetime", "enum", "list", "image", "file", "phone", "duration", "time", "url", "email", "place"] as const;
const OPTIONS = ["red", "green", "Blue", "gray"];
const picture = (n: number) => ({ href: `/graview/files/f${n}.jpg`, name: `f${n}.jpg`, type: "image/jpeg", bytes: 100 + n });

export function migrationWorld(seed: number): MigrationWorld {
  const r = rng(seed);
  const pick = <T>(of: readonly T[]): T => of[Math.floor(r() * of.length)]!;
  const chance = (p: number) => r() < p;
  const int = (from: number, to: number) => from + Math.floor(r() * (to - from + 1));

  const kindCount = int(2, 5);
  const kindNames = Array.from({ length: kindCount }, (_, i) => `k${i}`);
  const kinds: Record<string, Kind> = {};
  for (const name of kindNames) {
    const fields: Record<string, Spec> = { name: { type: "string" } };
    for (let i = 0; i < int(1, 5); i++) {
      const type = pick(TYPES);
      const spec: Spec = { type };
      if (type === "enum") {
        spec["options"] = OPTIONS.slice(0, int(1, 4));
        if (chance(0.3)) spec["multiple"] = true;
      }
      if (type === "list") spec["of"] = pick(["string", "number"]);
      if ((type === "number" || type === "integer") && chance(0.3)) spec["min"] = 0;
      if ((type === "date" || type === "datetime") && chance(0.3)) spec["repeats"] = true;
      if (chance(0.2)) {
        spec["required"] = true;
        if (chance(0.5) && type === "string") spec["default"] = "none";
      }
      fields[`f${i}`] = spec;
    }
    if (chance(0.6)) fields["code"] = { type: pick(["string", "number", "text"]), unique: pick<unknown>([true, { asWritten: true }, { within: "rel" }, { within: "sight" }, { within: "app" }]) };
    const kind: Kind = { fields, edges: { rel: { to: kindNames, cardinality: "many" } } };
    if (chance(0.3)) kind.edges!["far"] = { to: ["@nick/house/room"], cardinality: "one" };
    if (chance(0.2)) kind.people = true;
    if (chance(0.2)) kind.archives = false;
    kinds[name] = kind;
  }
  const rooms: Record<string, Spec> = {};
  if (chance(0.6)) rooms["team"] = { title: "Team" };
  if (chance(0.4)) rooms["notes"] = { title: "Notes", about: "k0" };
  if (chance(0.3)) rooms["quiet"] = { title: "Quiet", read: ["owner"] };
  const before = { format: "graview-document", formatVersion: 2, name: "World", kinds, ...(Object.keys(rooms).length > 0 ? { rooms } : {}) } as unknown as GraviewDocument;

  // The change: random edits to a copy.
  const next = structuredClone(before) as unknown as { kinds: Record<string, Kind>; rooms?: Record<string, Spec> };
  const fills: { kind: string; field: string; value?: unknown; from?: string }[] = [];
  for (let i = 0; i < int(1, 6); i++) {
    const names = Object.keys(next.kinds);
    if (names.length === 0) break;
    const kindName = pick(names);
    const kind = next.kinds[kindName]!;
    const fieldNames = Object.keys(kind.fields);
    const fieldName = pick(fieldNames);
    switch (pick(["renameKind", "dropKind", "renameField", "retype", "dropField", "require", "add", "unique", "renameRelation", "dropRelation", "dropRoom", "addRoom", "message", "archives", "people", "nothing"] as const)) {
      case "renameKind":
        if (kind.renamedFrom !== undefined) break;
        delete next.kinds[kindName];
        next.kinds[`${kindName}x`] = { ...kind, renamedFrom: kindName };
        break;
      case "dropKind":
        if (names.length > 1 && chance(0.5)) delete next.kinds[kindName];
        break;
      case "renameField":
        if (kind.fields[fieldName]!["renamedFrom"] !== undefined) break;
        kind.fields[`${fieldName}x`] = { ...kind.fields[fieldName], renamedFrom: fieldName };
        delete kind.fields[fieldName];
        break;
      case "retype": {
        const type = pick(TYPES);
        kind.fields[fieldName] = { ...kind.fields[fieldName], type, ...(type === "enum" ? { options: OPTIONS.slice(0, int(1, 4)) } : {}) };
        break;
      }
      case "dropField":
        delete kind.fields[fieldName];
        break;
      case "require":
        kind.fields[fieldName] = { ...kind.fields[fieldName], required: true, ...(chance(0.5) ? { default: kind.fields[fieldName]!["type"] === "number" ? 0 : "none" } : {}) };
        break;
      case "add": {
        const name = `added${i}`;
        kind.fields[name] = { type: pick(["string", "number", "boolean"]) };
        fills.push(chance(0.5) ? { kind: kindName, field: name, value: pick<unknown>(["filled", 3, true, ["a"]]) } : { kind: kindName, field: name, from: "name" });
        break;
      }
      case "unique":
        kind.fields[fieldName] = { ...kind.fields[fieldName], unique: pick<unknown>([true, { asWritten: true }, { within: "rel" }, { within: "link" }, { within: "sight" }]) };
        break;
      case "renameRelation":
        for (const one of Object.values(next.kinds)) if (one.edges?.["rel"]) {
          one.edges["link"] = { ...one.edges["rel"], renamedFrom: "rel" };
          delete one.edges["rel"];
        }
        break;
      case "dropRelation":
        if (kind.edges) delete kind.edges[pick(Object.keys(kind.edges).length > 0 ? Object.keys(kind.edges) : ["rel"])];
        break;
      case "dropRoom":
        if (next.rooms && Object.keys(next.rooms).length > 0) delete next.rooms[pick(Object.keys(next.rooms))];
        break;
      case "addRoom":
        next.rooms = { ...(next.rooms ?? {}), [pick(["hall", "everyone", "owners"])]: pick([{ title: "Hall" }, { title: "Owners", to: "owners" }, { title: "Read", read: ["owner"] }, { title: "On", about: "k0" }]) };
        break;
      case "message":
        if (chance(0.3)) next.kinds["message"] = { fields: { body: { type: "text" } } };
        break;
      case "archives":
        kind.archives = chance(0.5) ? false : true;
        break;
      case "people":
        kind.people = !kind.people;
        break;
      case "nothing":
        break;
    }
  }
  const after = next as unknown as GraviewDocument;

  // The records.
  const value = (n: number): unknown =>
    pick<() => unknown>([
      () => `word ${pick(["a", "b", "c", "d"])}`,
      () => pick(["Acme", "acme", " ACME ", "Zeta", "zeta", "A-01", "A-1"]),
      () => int(-3, 40),
      () => String(int(0, 12)),
      () => pick([1.5, 0, -0, 5, 5.0]),
      () => pick([true, false, "yes", "no"]),
      () => pick(["2026-03-01", "2026-03-01T10:00:00Z", "March 3 2026 10:00 GMT", "nope"]),
      () => pick(OPTIONS.concat(["red, green", "RED", "purple"])),
      () => pick([["a", "b"], ["red"], [1, 2], []]),
      () => picture(int(0, 6)),
      () => pick(["+1 555 0100", "3 PM", "15:30", "1h 30m", "https://example.com", "a@b.co", "@nick/house"]),
      () => null,
      () => n,
    ])();
  const nodes: Record<string, unknown>[] = [];
  const count = int(0, 200);
  const roomWords = [...Object.keys(rooms), "everyone", "owners", "~asks", "gone"];
  for (let i = 0; i < count; i++) {
    if (chance(0.15)) {
      const message: Record<string, unknown> = { id: `message:${i}`, kind: "message", room: pick(roomWords), body: `said ${i}`, author: "person:ann", at: "2026-12-01T10:00:00.000Z" };
      if (chance(0.4) && i > 0) message["about"] = pick(nodes.map((one) => String(one["id"])).concat(["nobody"]));
      if (chance(0.15)) message["removed"] = true;
      if (chance(0.15)) message["picture"] = picture(int(0, 6));
      nodes.push(message);
      continue;
    }
    const kindName = pick(kindNames);
    const node: Record<string, unknown> = { id: `${kindName}:${i}`, kind: kindName };
    for (const field of Object.keys(kinds[kindName]!.fields)) if (chance(0.8)) node[field] = value(i);
    for (const field of Object.keys(kinds[kindName]!.fields)) if (chance(0.1)) node[`${field}Repeat`] = { every: "week" };
    if (chance(0.3)) node["code"] = pick(["Acme", "acme", "Zeta", "zeta ", 5, "5", 7]);
    if (kinds[kindName]!.edges?.["far"] && chance(0.5)) node["far"] = "@nick/house";
    if (chance(0.1)) node["dropped"] = "not declared";
    if (chance(0.15)) node["$archived"] = true;
    if (chance(0.1)) node["$leftAlone"] = true;
    if (chance(0.1)) node["$seat"] = "account:1";
    nodes.push(node);
  }
  const ids = nodes.map((one) => String(one["id"]));
  const edges: GraphEdge[] = [];
  if (ids.length > 0)
    for (let i = 0; i < int(0, Math.min(300, ids.length * 2)); i++) {
      const from = pick(ids);
      const to = chance(0.05) ? "nobody" : pick(ids);
      edges.push({ kind: pick(["rel", "rel", "rel", "pinned", "other"]), from, to });
    }
  const options: MigrationOptions = { ...(fills.length > 0 ? { fills } : {}), ...(chance(0.4) ? { talk: true } : {}) };
  return { before, after, graph: { nodes, edges }, options };
}
