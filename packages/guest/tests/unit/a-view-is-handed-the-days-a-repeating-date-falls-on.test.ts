import { Store, type AnySchema, type GraviewApp, type Principal } from "@graview/core";
import { compileDocument } from "@graview/core/check";
import type { GraviewDocument } from "@graview/core/document";
import { describe, expect, it } from "vitest";
import { runWorkerViewHeadless } from "../../src/headless/index.js";
import { nodeIsolate } from "../../src/headless/node.js";
import { workerViewProps, type WorkerViewManifest } from "../../src/host/manifest.js";

/**
 * A VIEW IS HANDED THE DAYS A REPEATING DATE FALLS ON (HQ
 * feature:f-views-share-derived-logic). Homeflow's views each worked a
 * pickup's weekly rule out again, and only one of them knew a skipped day.
 * The host works out each handed record's occurrences — core's, the
 * calendar's own — from a month before the app's today to three months
 * after, skipped and detached days left out, and hands them beside the
 * records (`props.occurrences`); a view reads them with
 * `graview.occurrences(node, field)` rather than working the rule out itself.
 */
const document = {
  format: "graview-document",
  formatVersion: 1,
  name: "Pickups",
  kinds: {
    pickup: { label: "{title}", fields: { title: { type: "string" }, startsAt: { type: "datetime", required: true, repeats: true } } },
    note: { label: "{title}", fields: { title: { type: "string" }, on: { type: "date" } } },
  },
  acts: { "add-pickup": { title: "Add a pickup", creates: "pickup" } },
} as unknown as GraviewDocument;
const compiled = compileDocument(document);
if (!compiled.ok) throw new Error("the pickups document compiles");
const app = compiled.app as GraviewApp<AnySchema>;
/* 2026-10-20 is a Tuesday: the pickup is every Tuesday at three, and the 27th is skipped. */
const store = () =>
  new Store<AnySchema>({
    schema: app.schema,
    mutations: app.mutations ?? [],
    invariantOptions: { today: "2026-10-21" },
    snapshot: {
      nodes: [
        { id: "pickup:school", kind: "pickup", title: "School pickup", startsAt: "2026-10-20T15:00", startsAtRepeat: { every: "week", on: ["tue"], except: ["2026-10-27"] } },
        { id: "note:dentist", kind: "note", title: "Dentist", on: "2026-10-23" },
      ],
      edges: [],
    } as never,
  });
const system: Principal = { kind: "system", id: "test" };
const manifest: WorkerViewManifest = { name: "week", title: "The week", attach: "pickup", cardinality: "many", reads: { kinds: ["note"] } };

describe("a view of records whose date repeats", () => {
  it("is handed each occurrence in its window, the skipped day left out", () => {
    const props = workerViewProps(store(), system, { manifest });
    const days = props.occurrences?.["pickup:school"]?.["startsAt"];
    expect(days?.slice(0, 3)).toEqual(["2026-10-20T15:00", "2026-11-03T15:00", "2026-11-10T15:00"]);
    expect(days).not.toContain("2026-10-27T15:00");
    /* Three months ahead of today, and no further. */
    expect(days?.at(-1)).toBe("2027-01-19T15:00");
    expect(props.occurrences?.["note:dentist"]).toBeUndefined();
  });

  it("reads them through graview.occurrences, a date that does not repeat as itself, and what is no date as none", async () => {
    const result = await runWorkerViewHeadless({
      store: store(),
      principal: system,
      manifest,
      run: nodeIsolate(),
      source: `graview.onProps((props) => {
        const pickup = props.nodes.find((node) => node.kind === "pickup");
        const note = props.nodes.find((node) => node.kind === "note");
        const next = graview.occurrences(pickup, "startsAt").filter((day) => day.slice(0, 10) > graview.today).slice(0, 2);
        graview.render(graview.html\`<p>Next: \${next.join(", ")}</p><p>Dentist: \${graview.occurrences(note, "on").join(", ")}</p><p>A title is no date: \${graview.occurrences(note, "title").length === 0}</p>\`);
      });`,
    });
    if (!result.ok) throw new Error(`${result.reason}: ${result.detail}`);
    expect(result.description.text).toContain("Next: 2026-11-03T15:00, 2026-11-10T15:00");
    expect(result.description.text).toContain("Dentist: 2026-10-23");
    expect(result.description.text).toContain("A title is no date: true");
  });
});
