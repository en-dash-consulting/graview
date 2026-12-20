import { describe, expect, it } from "vitest";
import { checkApp, compileDocument } from "../../src/check.js";
import { editDocument } from "../../src/document/edit.js";
import { sightSentence } from "../../src/document/policy-words.js";
import type { GraviewDocument } from "../../src/document/schema.js";
import { seenBy, Store, type AnySchema, type Principal } from "../../src/index.js";
import { CREDENTIALS as DOC } from "../support/credentials.js";

/**
 * A DOCUMENT SAYS WHICH KINDS A REQUEST IS LET IN BY (Graview HQ
 * feature:f-principal-names-its-grant). A kind says `credential: true` —
 * a chat's grant, a token — and a sight asks of the one record a seat came
 * in on: `credential: true` (only it), `reachedFrom.credential` (only it
 * reaches) and `whileCredential` (held only while it is seen). `graview
 * check` holds each to a kind the document says is one, and the edits say
 * one in words, keep it through a rename, and take it away.
 */
type Doc = typeof DOC;
const changed = (change: (doc: Doc) => void): Doc => {
  const doc = structuredClone(DOC);
  change(doc);
  return doc;
};
const codes = (doc: unknown) => compileDocument(doc).findings.map((finding) => finding.code.replace(/^check:/, ""));
const asDocument = (doc: unknown) => doc as unknown as GraviewDocument;

describe("a document says which kinds a request is let in by", () => {
  it("compiles, and gathers its credential kinds into the policy", () => {
    const compiled = compileDocument(DOC);
    expect(compiled.findings.filter((finding) => finding.severity === "error")).toEqual([]);
    expect(compiled.ok && compiled.app.policy?.credentials).toEqual(["agent-grant"]);
  });

  it("judges the compiled sights by the seat's own credential", () => {
    const compiled = compileDocument(DOC);
    if (!compiled.ok) throw new Error("did not compile");
    const store = new Store<AnySchema>({ schema: compiled.app.schema as AnySchema, policy: compiled.app.policy!, sightClock: () => Date.parse("2026-12-17T12:00:00Z") });
    store.applyPrimitives(
      [
        { op: "add-node", node: { id: "app:1", kind: "app", title: "One" } },
        { op: "add-node", node: { id: "app:2", kind: "app", title: "Two" } },
        { op: "add-node", node: { id: "agent-grant:a", kind: "agent-grant", title: "A" } },
        { op: "add-node", node: { id: "agent-grant:b", kind: "agent-grant", title: "B" } },
        { op: "add-edge", edge: { id: "edge:a", kind: "namedApps", from: "agent-grant:a", to: "app:1" } },
        { op: "add-edge", edge: { id: "edge:b", kind: "namedApps", from: "agent-grant:b", to: "app:2" } },
      ],
      { author: { kind: "system", id: "host" } },
    );
    const chat = (credential: string, roles = ["chat"]): Principal => ({ kind: "agent", id: "account:nick", roles, credential });
    const held = (seat: Principal) => seenBy(store, seat).graph.allNodes().map((one) => one.id).sort();
    expect(held(chat("agent-grant:a"))).toEqual(["agent-grant:a", "app:1"]);
    expect(held(chat("agent-grant:b"))).toEqual(["agent-grant:b", "app:2"]);
    expect(held(chat("agent-grant:b", ["chat", "chat-all"]))).toEqual(["agent-grant:b", "app:1", "app:2"]);
  });

  describe("graview check", () => {
    it("refuses a sight asking of a credential of a kind no request is let in by", () => {
      const loose = changed((doc) => delete (doc.kinds["agent-grant"] as { credential?: boolean }).credential);
      const found = compileDocument(loose).findings.filter((finding) => finding.code.endsWith("sight-credential-not-a-credential"));
      expect(found.map((finding) => finding.path).sort()).toEqual(["policy.sees.0.credential", "policy.sees.1.reachedFrom.credential", "policy.sees.2.whileCredential.kind"]);
      expect(found[0]!.fix).toContain('"op": "set-credential"');
      expect(codes(changed((doc) => ((doc.policy.sees[2] as { whileCredential: { kind: string } }).whileCredential.kind = "nothing")))).toContain("sight-credential-not-a-credential");
    });

    it("holds a whileCredential's seenBy to sights the policy has that show the credential's kind", () => {
      expect(codes(changed((doc) => ((doc.policy.sees[2] as { whileCredential: { seenBy: string[] } }).whileCredential.seenBy = ["no-such-sight"])))).toContain("sight-seen-by-unknown");
      expect(codes(changed((doc) => ((doc.policy.sees[2] as { whileCredential: { seenBy: string[] } }).whileCredential.seenBy = ["named-apps"])))).toContain("sight-seen-by-wrong-kind");
    });

    it("warns where a whileCredential is held by a sight that no revocation or time test can end", () => {
      const findingsOf = (doc: unknown) => compileDocument(doc).findings.filter((finding) => finding.code.endsWith("credential-sight-never-ends"));
      const ANY = { name: "chat-sees-any-grant", roles: ["chat"], kinds: ["agent-grant"], credential: true };
      const unsaid = (doc: Doc) => delete (doc.policy.sees[2] as { whileCredential: { seenBy?: string[] } }).whileCredential.seenBy;
      // Held only by the sight that tests the grant's revocation and its end: nothing to warn of, said or unsaid.
      expect(findingsOf(DOC)).toEqual([]);
      expect(findingsOf(changed(unsaid))).toEqual([]);
      // Unsaid, any sight of the kind holds it, and one with no test never ends.
      const loose = findingsOf(
        changed((doc) => {
          unsaid(doc);
          (doc.policy.sees as unknown[]).push(ANY);
        }),
      );
      expect(loose).toHaveLength(1);
      expect(loose[0]).toMatchObject({ severity: "warning", path: "policy.sees.2.whileCredential" });
      expect(loose[0]!.message).toContain('"chat-sees-any-grant"');
      expect(loose[0]!.message).toContain("revoked");
      expect(loose[0]!.fix).toContain("seenBy");
      // Named in seenBy, the untested sight is warned of too; the tested one beside it is not named.
      const named = findingsOf(
        changed((doc) => {
          (doc.policy.sees as unknown[]).push(ANY);
          (doc.policy.sees[2] as { whileCredential: { seenBy: string[] } }).whileCredential.seenBy = ["chat-sees-its-live-grant", "chat-sees-any-grant"];
        }),
      );
      expect(named).toHaveLength(1);
      expect(named[0]!.message).toContain('"chat-sees-any-grant"');
      expect(named[0]!.message).not.toContain('"chat-sees-its-live-grant"');
      // The sight that carries it is never what holds it, even of the credential's own kind.
      expect(findingsOf(changed((doc) => {
        unsaid(doc);
        (doc.policy.sees[2] as { kinds: string[] }).kinds = ["app", "agent-grant"];
      }))).toEqual([]);
      // A policy in code is held alike.
      const compiled = compileDocument(DOC);
      if (!compiled.ok) throw new Error("did not compile");
      const sees = compiled.app.policy!.sees!.map((sight) => (sight.whileCredential ? { ...sight, whileCredential: { kind: sight.whileCredential.kind } } : sight));
      const code = { ...compiled.app, policy: { ...compiled.app.policy!, sees: [...sees, { roles: ["chat"], kinds: ["agent-grant"], credential: true as const }] } };
      expect(checkApp(code as never).findings).toContainEqual(expect.objectContaining({ code: "credential-sight-never-ends", severity: "warning", where: "policy.sees.2.whileCredential" }));
    });

    it("refuses a credential said as anything but true", () => {
      expect(compileDocument(changed((doc) => ((doc.policy.sees[0] as { credential: unknown }).credential = false))).ok).toBe(false);
      expect(compileDocument(changed((doc) => ((doc.policy.sees[1] as { reachedFrom: { credential: unknown } }).reachedFrom.credential = "yes"))).ok).toBe(false);
    });

    it("holds a policy in code alike, and warns where a role a credential sight is for could change its own credential", () => {
      const compiled = compileDocument(DOC);
      if (!compiled.ok) throw new Error("did not compile");
      const app = compiled.app;
      const unknown = { ...app, policy: { ...app.policy!, credentials: ["agent-grant", "ghost"] } };
      expect(checkApp(unknown as never).findings.map((finding) => finding.code)).toContain("credential-kind-unknown");
      const none = { ...app, policy: { ...app.policy!, credentials: [] } };
      expect(checkApp(none as never).findings.filter((finding) => finding.code === "sight-credential-not-a-credential")).toHaveLength(3);
      const writes = { ...app, policy: { ...app.policy!, grants: [...app.policy!.grants, { roles: ["chat"], mutations: ["edit-agent-grant"] }] } };
      expect(checkApp(writes as never).findings).toContainEqual(expect.objectContaining({ code: "credential-self-granted", severity: "warning", message: expect.stringContaining('"edit-agent-grant"') }));
      expect(checkApp(app as never).findings.map((finding) => finding.code)).not.toContain("credential-self-granted");
    });
  });

  describe("the edits", () => {
    it("say a kind is one a request is let in by, and that it no longer is", () => {
      const off = editDocument(asDocument(DOC), [{ op: "set-credential", kind: "note", credential: true }]);
      expect(off.ok).toBe(true);
      if (off.ok) {
        expect(off.document.kinds["note"]!.credential).toBe(true);
        expect(off.said.join(" ")).toContain("A note is what a request may be let in by");
      }
    });

    it("refuse taking it from a kind a sight still asks of, and let it go with the sights", () => {
      const refused = editDocument(asDocument(DOC), [{ op: "set-credential", kind: "agent-grant", credential: false }]);
      expect(refused.ok).toBe(false);
      if (!refused.ok) expect(refused.findings.map((finding) => finding.code)).toContain("sight-credential-not-a-credential");
      const whole = editDocument(asDocument(DOC), [
        { op: "remove-sight", name: "all-apps" },
        { op: "remove-sight", name: "named-apps" },
        { op: "remove-sight", name: "chat-sees-its-live-grant" },
        { op: "add-sight", roles: ["chat"], kinds: ["app"] },
        { op: "set-credential", kind: "agent-grant", credential: false },
      ]);
      expect(whole.ok).toBe(true);
    });

    it("add a sight that asks of the credential, and say it in words", () => {
      const added = editDocument(asDocument(DOC), [{ op: "add-sight", roles: ["chat"], kinds: ["note"], reachedFrom: { kind: "agent-grant", relation: "namedApps", credential: true } }]);
      expect(added.ok).toBe(false);
      const sentence = sightSentence(asDocument(DOC), DOC.policy.sees[2] as never);
      expect(sentence).toContain("only while they see the agent grant they came in on");
      expect(sightSentence(asDocument(DOC), DOC.policy.sees[0] as never)).toContain("only the one they came in on");
      expect(sightSentence(asDocument(DOC), DOC.policy.sees[1] as never)).toContain("the agent grant they came in on names");
    });

    it("keep a whileCredential's kind through a rename", () => {
      const renamed = editDocument(asDocument(DOC), [{ op: "rename-kind", kind: "agent-grant", to: "chat-grant" }]);
      expect(renamed.ok).toBe(true);
      if (renamed.ok) {
        const sees = renamed.document.policy!.sees!;
        expect(sees.find((sight) => sight.name === "all-apps")!.whileCredential).toEqual({ kind: "chat-grant", seenBy: ["chat-sees-its-live-grant"] });
        expect(compileDocument(renamed.document).findings.filter((finding) => finding.severity === "error")).toEqual([]);
      }
    });
  });
});
