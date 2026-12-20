// @vitest-environment jsdom
(globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT = true;
import { deferLongText, setDeferredFiller, Store, textPreview, type AnySchema, type GraviewApp, type Principal } from "@graview/core";
import { compileDocument } from "@graview/core/check";
import { deriveAffordances } from "@graview/tools";
import { act } from "react";
import { createRoot } from "react-dom/client";
import { describe, expect, it } from "vitest";
import { AnswerArgs } from "../../src/index.js";

/*
 * A RECORD'S CHANGE WAITS FOR ITS WHOLE TEXT (Graview HQ
 * feature:f-page-keeps-its-copy). "Change the note" in the scene asks from
 * what the record holds; where its long text arrived as its first words,
 * the ask waits for the rest, asked for at once, and opens on the whole
 * text, so a save never writes a preview as the whole text.
 */
const compiled = (doc: unknown): GraviewApp<AnySchema> => {
  const result = compileDocument(doc, { today: () => "2026-12-20" });
  if (!result.ok) throw new Error(JSON.stringify(result.findings.filter((one) => one.severity === "error")));
  return result.app as GraviewApp<AnySchema>;
};
const app = compiled({
  format: "graview-document",
  formatVersion: 1,
  name: "Notes",
  kinds: { note: { label: "{title}", fields: { title: { type: "string", required: true }, body: { type: "text" } } } },
  acts: { "add-note": { creates: "note" } },
});
const LONG = `${Array.from({ length: 150 }, (_, at) => `word${at}`).join(" ")} the end`;
const OWNER: Principal = { kind: "human", id: "u:ada", roles: ["owner"] };

describe("the derived edit's ask over text still on its way", () => {
  it("waits, asks for the record's text, and opens on the whole of it", async () => {
    const sent = deferLongText({ nodes: [{ id: "n1", kind: "note", title: "One", body: LONG }], edges: [] } as never, 280);
    const store = new Store<AnySchema>({ schema: app.schema, mutations: app.mutations ?? [], snapshot: sent.snapshot as never, deferred: sent.deferred! });
    let arrive: () => void = () => undefined;
    const asked: (readonly string[] | undefined)[] = [];
    setDeferredFiller(store, (ids) => {
      asked.push(ids);
      return new Promise<void>((done) => {
        arrive = () => {
          store.fill({ n1: { body: LONG } });
          done();
        };
      });
    });
    const affordance = deriveAffordances(store, ["n1"], { principal: OWNER } as never).affordances.find((one) => one.mutation === "edit-note")!;
    const host = document.createElement("div");
    document.body.append(host);
    const root = createRoot(host);
    await act(async () => root.render(<AnswerArgs store={store} affordance={affordance} onApply={() => undefined} onCancel={() => undefined} />));
    expect(asked).toEqual([["n1"]]);
    expect(host.querySelector("[data-testid=loading-text]")).not.toBeNull();
    // Nothing to type into, and no box anywhere holds the preview.
    expect(host.querySelector("form textarea, form input")).toBeNull();
    expect(host.innerHTML).not.toContain(textPreview(LONG).slice(-30));
    await act(async () => arrive());
    expect(host.querySelector("[data-testid=loading-text]")).toBeNull();
    // Walks to the body's question: it opens on the whole text.
    for (let at = 0; at < 5; at++) {
      const box = host.querySelector<HTMLInputElement | HTMLTextAreaElement>("form input, form textarea");
      if (!box) break;
      if (box.name === "body") {
        expect(box.value).toBe(LONG);
        break;
      }
      await act(async () => void box.closest("form")!.requestSubmit());
    }
    expect(host.querySelector<HTMLTextAreaElement>("form textarea[name=body], form input[name=body]")?.value).toBe(LONG);
    await act(async () => root.unmount());
    host.remove();
  });
});
