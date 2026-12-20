// @vitest-environment jsdom
(globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT = true;
import { bindSchema, createSchema, deferLongText, defineNode, nodeRef, setDeferredFiller, Store, textPreview, z } from "@graview/core";
import { act } from "react";
import { createRoot } from "react-dom/client";
import { describe, expect, it } from "vitest";
import { DerivedForm } from "../../src/index.js";

/*
 * AN EDIT FORM WAITS FOR THE WHOLE TEXT (Graview HQ
 * feature:f-page-keeps-its-copy): a record whose long text arrived as its
 * first words is never changed from them. Its form asks for the rest at
 * once, says it is loading, cannot be sent meanwhile, and then starts from
 * the whole text, keeping what the person already typed elsewhere.
 */
const LONG = `${Array.from({ length: 120 }, (_, at) => `word${at}`).join(" ")} the end`;
const brief = defineNode("brief", { fields: z.object({ title: z.string(), body: z.string().max(20000) }), plural: "Briefs" });
const schema = createSchema([brief]);
const { defineMutation } = bindSchema(schema);
// As the framework's own "Edit" is: a form that starts from what the record holds.
const made = defineMutation("edit-brief", {
  writes: ["title", "body"],
  title: "Edit the brief",
  subject: { kinds: ["brief"], arg: "id" },
  input: z.object({ id: nodeRef(["brief"]), title: z.string().optional(), body: z.string().max(20000).optional() }),
  apply(ctx, args) {
    ctx.patchNode(args.id, { ...(args.title !== undefined ? { title: args.title } : {}), ...(args.body !== undefined ? { body: args.body } : {}) });
  },
});
const edit: typeof made = { ...made, derived: { act: "edit", kind: "brief" } };

describe("an edit form opened on a record whose long text has not arrived", () => {
  it("asks for it, cannot be sent until it is here, and starts from the whole text", async () => {
    const sent = deferLongText({ nodes: [{ id: "b1", kind: "brief", title: "One", body: LONG }], edges: [] } as never, 100);
    const store = new Store({ schema, mutations: [edit], snapshot: sent.snapshot as never, deferred: sent.deferred! });
    let arrive: () => void = () => undefined;
    const asked: (readonly string[] | undefined)[] = [];
    setDeferredFiller(store, (ids) => {
      asked.push(ids);
      return new Promise<void>((done) => {
        arrive = () => {
          store.fill({ b1: { body: LONG } });
          done();
        };
      });
    });
    const host = document.createElement("div");
    document.body.append(host);
    const root = createRoot(host);
    await act(async () => root.render(<DerivedForm store={store} mutation={edit} prefilled={{ id: "b1" }} />));
    expect(asked).toEqual([["b1"]]);
    expect(host.querySelector("[data-testid=loading-text]")).not.toBeNull();
    const submit = host.querySelector<HTMLButtonElement>("[data-graview-part=submit]")!;
    expect(submit.disabled).toBe(true);
    const body = host.querySelector<HTMLTextAreaElement | HTMLInputElement>("[name=body], textarea")!;
    expect(body.value).toBe(textPreview(LONG));
    await act(async () => arrive());
    expect(host.querySelector("[data-testid=loading-text]")).toBeNull();
    expect(host.querySelector<HTMLTextAreaElement | HTMLInputElement>("[name=body], textarea")!.value).toBe(LONG);
    expect(host.querySelector<HTMLButtonElement>("[data-graview-part=submit]")!.disabled).toBe(false);
    await act(async () => root.unmount());
    host.remove();
  });
});
