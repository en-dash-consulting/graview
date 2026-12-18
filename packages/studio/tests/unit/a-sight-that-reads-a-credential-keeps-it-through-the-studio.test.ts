import { compileDocument } from "@graview/core/check";
import type { GraviewDocument } from "@graview/core/document";
import { describe, expect, it } from "vitest";
import { CREDENTIALS } from "../../../core/tests/support/credentials.js";
import { createStudio, declarationFiles } from "../../src/index.js";
import { sightHeld, sightHeldFields } from "../../src/sight-held.js";

/**
 * A SIGHT THAT READS A CREDENTIAL KEEPS IT THROUGH THE STUDIO (Graview HQ
 * feature:f-principal-names-its-grant). A kind a request is let in by,
 * and a sight's `credential`, `reachedFrom.credential` and
 * `whileCredential`, come back from the studio's graph as they went in:
 * dropped, a sight would show every grant, be reached from any grant, or
 * hold for every seat. What it cannot read holds for nothing; a kind made
 * one, or no longer one, is the named edit `set-credential`.
 */
const document = CREDENTIALS as unknown as GraviewDocument;
const compiled = compileDocument(document);
if (!compiled.ok) throw new Error("the fixture must compile");

describe("a sight that reads a credential, in the studio", () => {
  it("comes back from the studio's graph as it went in: the sights and the credential kinds", () => {
    const studio = createStudio(compiled.app as never, { document });
    const back = studio.declaration().policy!;
    const named = (sees: typeof back.sees) => (sees ?? []).filter((sight) => sight.name !== undefined);
    expect(named(back.sees)).toEqual(named(compiled.app.policy!.sees));
    expect(named(back.sees)).toHaveLength(3);
    expect(back.credentials).toEqual(["agent-grant"]);
    expect(studio.edits()).toEqual([]);
  });

  it("writes the credential kinds back into the policy it writes as code", () => {
    const studio = createStudio(compiled.app as never, { document });
    const policy = declarationFiles(studio.store.snapshot(), { name: "Chats", schemaVar: "chatsSchema" }).find((file) => file.path === "src/domain/policy.ts")!;
    expect(policy.contents).toContain('  credentials: ["agent-grant"],');
    expect(policy.contents).toContain("whileCredential: ");
  });

  it("reads a whileCredential it cannot read as holding for nothing, never as none", () => {
    for (const whileCredential of ["{not json", "{}", '{"kind": 2}', '{"kind": "a", "seenBy": "b"}', '{"kind": "a", "more": 1}', "null"]) {
      expect(sightHeld({ whileCredential }).whileCredential, whileCredential).toEqual({ kind: "", seenBy: ["unreadable"] });
    }
    expect(sightHeld({ reachedFrom: '{"kind": "a", "relation": "b", "credential": "yes"}' }).reachedFrom).toEqual({ kind: "", relation: "", seenBy: ["unreadable"] });
    const sight = { roles: ["chat"], kinds: ["agent-grant"], credential: true, whileCredential: { kind: "agent-grant" } };
    expect(sightHeld(sightHeldFields(sight as never))).toEqual({ credential: true, whileCredential: { kind: "agent-grant" } });
  });

  it("says a kind made a credential, or no longer one, as set-credential", () => {
    const studio = createStudio(compiled.app as never, { document });
    const note = studio.store.graph.allNodes().find((node) => node.kind === "kind" && (node as { label?: string }).label === "note")!;
    studio.store.apply({ name: "edit-kind", args: { id: note.id, credential: true } } as never);
    expect(studio.edits()).toContainEqual({ op: "set-credential", kind: "note", credential: true });
  });
});
