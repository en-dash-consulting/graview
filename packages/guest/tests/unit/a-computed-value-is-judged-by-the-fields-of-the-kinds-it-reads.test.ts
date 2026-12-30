import { Store, type AnySchema, type GraviewApp, type Principal } from "@graview/core";
import { compileDocument } from "@graview/core/check";
import type { GraviewDocument } from "@graview/core/document";
import { describe, expect, it } from "vitest";
import { computedOn } from "../../src/host/computed.js";
import { workerViewProps, type WorkerViewManifest } from "../../src/host/manifest.js";

/**
 * A COMPUTED VALUE IS JUDGED BY THE FIELDS OF THE KINDS IT READS. A view that
 * lists a kind's fields is handed a computed value only with every field it
 * is worked out from, each judged by its kind and its name: a field of the
 * value's own kind, of a kind a relation it walks reaches, or of a kind it
 * names. A field of the same name on a kind it cannot read leaves it handed,
 * and one on a kind it walks to keeps it back.
 */
const app = {
  format: "graview-document",
  formatVersion: 2,
  name: "Scores",
  kinds: {
    round: { noun: "round", plural: "rounds", label: "{name}", fields: { name: { type: "string", required: true }, points: { type: "number" } }, edges: { scored: { to: ["card"] } }, computed: { double: { expr: "either(points, 0) * 2", label: "Double" }, cardPoints: { expr: "first(out('scored')).points", label: "The card's" } } },
    card: { noun: "card", plural: "cards", label: "{name}", fields: { name: { type: "string", required: true }, points: { type: "number" } } },
    vault: { noun: "vault", plural: "vaults", label: "{name}", fields: { name: { type: "string", required: true }, points: { type: "number" } } },
  },
  policy: { grants: [{ roles: "*", mutations: "*" }] },
} as unknown as GraviewDocument;
const seat: Principal = { kind: "human", id: "person:cora", roles: [] };

function opened(): Store<AnySchema> {
  const compiled = compileDocument(app);
  if (!compiled.ok) throw new Error(JSON.stringify(compiled.findings));
  const declared = compiled.app as GraviewApp<AnySchema>;
  return new Store<AnySchema>({
    schema: declared.schema,
    mutations: declared.mutations ?? [],
    ...(declared.policy ? { policy: declared.policy } : {}),
    snapshot: {
      nodes: [
        { id: "round:one", kind: "round", name: "One", points: 3 },
        { id: "card:a", kind: "card", name: "A", points: 40 },
        { id: "vault:v", kind: "vault", name: "V", points: 900 },
      ] as never,
      edges: [{ kind: "scored", from: "round:one", to: "card:a" }] as never,
    },
  });
}

const round = (fields: Record<string, readonly string[]>, kinds: readonly string[] = ["card", "vault"]) => {
  const store = opened();
  const manifest: WorkerViewManifest = { name: "round", attach: "round", cardinality: "one", reads: { kinds, edges: ["scored"], fields } };
  return workerViewProps(store, seat, { manifest, input: { node: { id: "round:one" } }, computed: computedOn(store.schema) }).node!;
};

describe("a computed value a view lists", () => {
  it("is handed where a kind it never reads has an unread field of the same name as one it is worked out from", () => {
    expect(round({ round: ["name", "points", "double"], vault: ["name"], card: ["name", "points"] })).toMatchObject({ double: 6 });
  });

  it("is kept back where a kind it walks to has that field unread", () => {
    const one = round({ round: ["name", "points", "double", "cardPoints"], vault: ["name", "points"], card: ["name"] });
    expect(one).toMatchObject({ double: 6 });
    expect(one).not.toHaveProperty("cardPoints");
    expect(JSON.stringify(one)).not.toContain("40");
    expect(round({ round: ["name", "points", "cardPoints"], card: ["name", "points"], vault: ["name"] })).toMatchObject({ cardPoints: 40 });
  });
});
