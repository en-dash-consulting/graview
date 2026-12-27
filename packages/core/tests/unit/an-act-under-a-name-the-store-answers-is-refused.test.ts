import { describe, expect, it } from "vitest";
import { checkApp, compileDocument } from "../../src/check.js";
import { compileDocumentWithoutCheck, editDocument } from "../../src/document/index.js";
import { createSchema, defineApp, defineMutation, defineNode, KEEP_LINK, Store, z, type AnySchema, type GraviewApp } from "../../src/index.js";
import { STORE_ACTS } from "../../src/store-act-names.js";
import { TYPE_TEXT } from "../../src/text/typing-hook.js";

/*
 * AN ACT UNDER A NAME THE STORE OR A ROOM ANSWERS IS REFUSED (Graview HQ
 * feature:f-refuse-shadowing-store-acts). Every store answers `keep-link`,
 * `vote-suggestion` and `propose-changes`, and the host's talk posts with
 * `post-message`; an app's own act by one of those names took the
 * framework's place without a word. A new one is refused, with another
 * name to take; a document that already holds one still loads, warned; and
 * a store opened over one keeps the app's act as it did.
 */

const NAMES = [KEEP_LINK, "vote-suggestion", "propose-changes", "type-text", "post-message", "edit-message", "remove-message"];
const TALK = ["post-message", "edit-message", "remove-message"];

const task = defineNode("task", { fields: z.object({ title: z.string().min(1) }), plural: "Tasks" });
const ownAct = (name: string) =>
  defineMutation(name, {
    title: "Mine",
    creates: ["task"],
    input: z.object({ title: z.string().min(1) }),
    apply(ctx, args) {
      ctx.addNode({ id: ctx.freshId(args.title, "task"), kind: "task", title: args.title } as never);
    },
  });
const appWith = (name: string, rooms = false): GraviewApp<AnySchema> =>
  defineApp({ name: "shadow", schema: createSchema([task]), mutations: [ownAct(name)] as never, ...(rooms ? { rooms: { household: { title: "Household" } } } : {}) });

const doc = {
  format: "graview-document",
  formatVersion: 2,
  name: "Shadow",
  kinds: { task: { fields: { title: { type: "string", required: true } } } },
  acts: { "add-task": { title: "Add a task", creates: "task" } },
};
const docAct = { title: "Mine", creates: "task" };
const holding = (name: string) => ({ ...doc, acts: { ...doc.acts, [name]: docAct } });

describe("an app's act under a name the store or a room answers", () => {
  it("is refused by graview check of an app in code, with another name to take", () => {
    for (const name of NAMES) {
      const found = checkApp(appWith(name)).findings.filter((one) => one.code === "store-act-taken");
      expect(found, name).toHaveLength(1);
      expect(found[0]!.severity).toBe("error");
      expect(found[0]!.where).toBe(`mutations.${name}`);
      expect(found[0]!.fix).toMatch(/another name, like "[a-z-]+"/);
    }
  });

  it("leaves an app that declares rooms to be told of a room's acts once, by room-act-taken", () => {
    const codes = checkApp(appWith("post-message", true)).findings.map((one) => one.code);
    expect(codes).toContain("room-act-taken");
    expect(codes).not.toContain("store-act-taken");
  });

  it("leaves a room's act alone in an app with a message kind of its own, which talk never folds over", () => {
    const message = defineNode("message", { fields: z.object({ body: z.string().min(1) }), plural: "Messages" });
    for (const name of TALK) {
      const app = defineApp({ name: "noticeboard", schema: createSchema([message]), mutations: [ownAct(name)] as never });
      expect(checkApp(app).findings.map((one) => one.code), name).not.toContain("store-act-taken");
      const noticeboard = { ...doc, kinds: { message: { fields: { body: { type: "string", required: true } } } }, acts: {} };
      expect(editDocument(noticeboard as never, [{ op: "add-act", act: name, title: "Mine", creates: "message" }] as never).ok, name).toBe(true);
    }
  });

  it("names the acts a store opened with none of the app's own answers by", () => {
    const store = new Store<AnySchema>({ schema: createSchema([task]), mutations: [] });
    for (const name of STORE_ACTS.filter((one) => one !== "type-text")) expect(store.mutation(name), name).toBeDefined();
    expect(STORE_ACTS).toContain(TYPE_TEXT);
  });

  it("leaves an act under any other name alone", () => {
    expect(checkApp(appWith("keep-a-link")).findings.map((one) => one.code)).not.toContain("store-act-taken");
  });

  it("is refused as an edit adds it, with another name to take", () => {
    for (const name of NAMES) {
      const edited = editDocument(doc as never, [{ op: "add-act", act: name, ...docAct }] as never);
      expect(edited.ok, name).toBe(false);
      const said = edited.ok ? undefined : edited.findings.find((one) => one.code === "store-act-taken");
      expect(said?.fix, name).toMatch(/another name, like "[a-z-]+"/);
    }
  });

  it("is never what an act named for a kind becomes as the kind is renamed", () => {
    const named = { ...doc, kinds: { ...doc.kinds, bookmark: { fields: { url: { type: "string", required: true } } } }, acts: { ...doc.acts, "keep-bookmark": { title: "Keep", creates: "bookmark" } } };
    const edited = editDocument(named as never, [{ op: "rename-kind", kind: "bookmark", to: "link" }] as never);
    expect(edited.ok).toBe(true);
    expect(Object.keys(edited.ok ? (edited.document.acts ?? {}) : {})).not.toContain(KEEP_LINK);
  });

  it("is refused by the checked compile of a change that gains it over the version it follows", () => {
    const made = compileDocument(holding("vote-suggestion") as never, { previous: doc as never });
    expect(made.ok).toBe(false);
    expect(made.findings.find((one) => one.code === "store-act-taken")?.severity).toBe("error");
  });

  it("still loads where a stored document already holds it, with a warning", () => {
    for (const name of NAMES) {
      for (const made of [compileDocument(holding(name) as never), compileDocument(holding(name) as never, { previous: holding(name) as never })]) {
        expect(made.ok, name).toBe(true);
        const said = made.findings.filter((one) => one.code === "store-act-taken" || one.code === "check:store-act-taken");
        expect(said.map((one) => [one.code, one.severity]), name).toEqual([["store-act-taken", "warning"]]);
      }
      expect(compileDocumentWithoutCheck(holding(name) as never).ok, name).toBe(true);
      // An edit that changes the act it already holds is not refused.
      expect(editDocument(holding(name) as never, [{ op: "add-act", act: name, replace: true, ...docAct, title: "Mine, changed" }] as never).ok, name).toBe(true);
    }
  });

  it("is kept by a store opened over it, as before", () => {
    for (const name of NAMES) {
      const app = appWith(name);
      const store = new Store<AnySchema>({ schema: app.schema, mutations: app.mutations as never });
      expect(store.mutation(name), name).toBe(app.mutations![0]);
    }
  });
});
