// @vitest-environment jsdom
import { Store, type AnySchema } from "@graview/core";
import { describe, expect, it } from "vitest";
import { nick, workshopApp, workshopSeed } from "../../../../scripts/fixtures/workshop-app.js";
import { workerViewProps, type WorkerViewManifest } from "../../src/host/manifest.js";
import { prefillOf } from "../../src/host/press.js";

/**
 * A VIEW OF A READ-ONLY STORE IS TOLD NO ACT (Graview HQ
 * feature:f-embed-read-only-mount). A worker view learns the acts the viewer
 * may take from `props.acts`, and draws its own `data-act` buttons from it.
 * Over a store opened read-only (`readOnly: true`, as `mount`'s `readOnly`
 * opens one) that list is empty for every seat, so the view can hide or
 * disable its buttons rather than draw them to be refused, and the host
 * fills no field for an act.
 */
const open = (readOnly: boolean) =>
  new Store({ schema: workshopApp.schema, mutations: workshopApp.mutations ?? [], policy: workshopApp.policy!, snapshot: structuredClone(workshopSeed) as never, readOnly }) as unknown as Store<AnySchema>;
const manifest: WorkerViewManifest = { name: "deliverable", attach: "deliverable", cardinality: "one", acts: ["set-draft", "set-subject", "quote-draft"] };
const EMAIL = "deliverable:email";

describe("a worker view over a read-only store", () => {
  it("is handed no act, where the same seat over the store as it is takes three", () => {
    expect(workerViewProps(open(false), nick, { manifest, input: { node: { id: EMAIL } } }).acts.map((one) => one.name).sort()).toEqual(["quote-draft", "set-draft", "set-subject"]);
    const props = workerViewProps(open(true), nick, { manifest, input: { node: { id: EMAIL } } });
    expect(props.acts).toEqual([]);
    // The record is still handed whole: read-only is no less to read.
    expect(props.node?.id).toBe(EMAIL);
  });

  it("has no field filled for an act, where the store as it is fills it", () => {
    expect(prefillOf(open(false), nick, manifest, new Set([EMAIL]), { record: EMAIL, field: "draft", acts: ["set-draft"] })).toBeDefined();
    expect(prefillOf(open(true), nick, manifest, new Set([EMAIL]), { record: EMAIL, field: "draft", acts: ["set-draft"] })).toBeUndefined();
  });
});
