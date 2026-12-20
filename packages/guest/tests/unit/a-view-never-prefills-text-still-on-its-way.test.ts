// @vitest-environment jsdom
import { deferLongText, setDeferredFiller, Store, textPreview, type AnySchema } from "@graview/core";
import { describe, expect, it } from "vitest";
import { EMAIL_DRAFT, nick, workshopApp, workshopSeed } from "../../../../scripts/fixtures/workshop-app.js";
import { workerViewProps, type WorkerViewManifest } from "../../src/host/manifest.js";
import { createOpenDrawing } from "../../src/host/open-draw.js";
import { createPressReader, fillPrefills, prefillOf } from "../../src/host/press.js";

/*
 * A VIEW NEVER PREFILLS TEXT STILL ON ITS WAY (Graview HQ
 * feature:f-page-keeps-its-copy): where a host sent a record's long text as
 * its first words, a field the host fills from it waits, empty and
 * read-only, and is filled whole once the text is here, so a save never
 * writes a preview as the whole text.
 */
const manifest: WorkerViewManifest = { name: "deliverable", attach: "deliverable", cardinality: "one", acts: ["set-draft", "set-subject", "quote-draft"] };
const EMAIL = "deliverable:email";
const opened = () => {
  const sent = deferLongText(structuredClone(workshopSeed) as never, 280);
  return new Store({ schema: workshopApp.schema, mutations: workshopApp.mutations ?? [], policy: workshopApp.policy!, snapshot: sent.snapshot as never, deferred: sent.deferred! }) as unknown as Store<AnySchema>;
};
const shownTo = (s: Store<AnySchema>) => {
  const props = workerViewProps(s, nick, { manifest, input: { node: { id: EMAIL } } });
  return new Set([...(props.node ? [props.node.id] : []), ...(props.nodes ?? []).map((node) => node.id)]);
};

describe("a field the host fills from text still on its way", () => {
  it("is never handed the preview", () => {
    const s = opened();
    expect(s.isDeferred(EMAIL, "draft")).toBe(true);
    expect(prefillOf(s, nick, manifest, shownTo(s), { record: EMAIL, field: "draft", acts: ["set-draft"] })).toBeUndefined();
  });

  it("waits empty and read-only, then is filled whole and writable once the text is here", () => {
    const s = opened();
    setDeferredFiller(s, async () => undefined);
    const host = document.createElement("div");
    document.body.appendChild(host);
    const shadow = host.attachShadow({ mode: "open" });
    const reader = createPressReader(() => true);
    const drawing = createOpenDrawing(shadow, { origin: "null", send: () => {}, onFieldSet: (field) => reader.filled(field) });
    drawing.apply([[0, "~", { id: "w1", type: 1, element: "fieldset", attributes: { "data-record": EMAIL }, children: [{ id: "w2", type: 1, element: "textarea", attributes: { name: "draft", "data-prefill": "draft" }, children: [] }, { id: "w3", type: 1, element: "button", attributes: { "data-act": "set-draft" }, children: [] }] }, 0]]);
    const shown = shownTo(s);
    const done = new WeakSet<Element>();
    const fill = () => fillPrefills(shadow, reader, done, (asked) => prefillOf(s, nick, manifest, shown, asked), undefined, (asked) => s.isDeferred(asked.record, asked.field));
    const field = shadow.querySelector("textarea")!;
    fill();
    expect(field.value).toBe("");
    expect(field.value).not.toBe(textPreview(EMAIL_DRAFT));
    expect(field.readOnly).toBe(true);
    s.fill({ [EMAIL]: { draft: EMAIL_DRAFT } });
    fill();
    expect(field.value).toBe(EMAIL_DRAFT);
    expect(field.readOnly).toBe(false);
    host.remove();
  });

  it("waits read-only even where something was put in it before the host first filled it, and starts from the whole text", () => {
    const s = opened();
    setDeferredFiller(s, async () => undefined);
    const host = document.createElement("div");
    document.body.appendChild(host);
    const shadow = host.attachShadow({ mode: "open" });
    const reader = createPressReader(() => true);
    const drawing = createOpenDrawing(shadow, { origin: "null", send: () => {}, onFieldSet: (field) => reader.filled(field) });
    drawing.apply([[0, "~", { id: "w1", type: 1, element: "fieldset", attributes: { "data-record": EMAIL }, children: [{ id: "w2", type: 1, element: "textarea", attributes: { name: "draft", "data-prefill": "draft" }, children: [] }, { id: "w3", type: 1, element: "button", attributes: { "data-act": "set-draft" }, children: [] }] }, 0]]);
    const shown = shownTo(s);
    const done = new WeakSet<Element>();
    const fill = () => fillPrefills(shadow, reader, done, (asked) => prefillOf(s, nick, manifest, shown, asked), undefined, (asked) => s.isDeferred(asked.record, asked.field));
    const field = shadow.querySelector("textarea")!;
    field.value = "Typed before the host filled it";
    fill();
    expect(field.readOnly).toBe(true);
    s.fill({ [EMAIL]: { draft: EMAIL_DRAFT } });
    fill();
    expect(field.value).toBe(EMAIL_DRAFT);
    expect(field.readOnly).toBe(false);
    host.remove();
  });
});
