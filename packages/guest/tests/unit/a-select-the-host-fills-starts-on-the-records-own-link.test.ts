// @vitest-environment jsdom
import { Store, type AnySchema, type GraviewApp, type Principal } from "@graview/core";
import { compileDocument } from "@graview/core/check";
import { describe, expect, it } from "vitest";
import { runWorkerViewHeadless, type HeadlessDescribed } from "../../src/headless/index.js";
import { nodeIsolate } from "../../src/headless/node.js";
import { checkPresses } from "../../src/headless/presses.js";
import { workerViewProps, type WorkerViewManifest } from "../../src/host/manifest.js";
import { createOpenDrawing } from "../../src/host/open-draw.js";
import { createPressReader, fillPrefills, judgePress, prefillOf, selectPrefillOf } from "../../src/host/press.js";
import { createGuestHost } from "../../src/host/session.js";
import { judgeCodeAct } from "../../src/host/writes.js";
import type { GuestDomEvent, HostMessage } from "../../src/protocol.js";

/**
 * A SELECT THE HOST FILLS STARTS ON THE RECORD'S OWN LINK (HQ
 * f-view-select-prefill). A family's carpool view drew, per run, a select of
 * the adults with the run's driver selected and a Reassign button, and the
 * same for the car. Every press was refused: the options and the `selected`
 * were the view's, so the pick was the view's. A view now marks an empty
 * select `data-prefill` with the relation (or the choice field) it shows,
 * and the HOST fills it — the records the act may link as the seat sees
 * them, or the field's choices — with the record's own selected. A press
 * sends what it shows, unchanged or picked, back to that record alone.
 */
const doc = {
  format: "graview-document",
  formatVersion: 1,
  name: "Carpool",
  roles: ["parent", "kid"],
  policy: {
    grants: [
      { roles: ["parent"], mutations: "*" },
      { roles: ["kid"], mutations: ["set-run-car"] },
    ],
    sees: [
      { roles: ["parent"], kinds: ["adult", "car", "run"] },
      { roles: ["kid"], kinds: ["car", "run"] },
    ],
  },
  kinds: {
    adult: { noun: "adult", plural: "adults", label: "{name}", fields: { name: { type: "string", required: true } } },
    car: { noun: "car", plural: "cars", label: "{name}", fields: { name: { type: "string", required: true } } },
    run: {
      noun: "run",
      plural: "runs",
      label: "{title}",
      fields: {
        title: { type: "string", required: true },
        status: { type: "enum", options: ["planned", "done", "called-off"] },
        seats: { type: "number" },
      },
      edges: {
        driver: { to: ["adult"], cardinality: "one", description: "who drives it", inverse: "the runs they drive" },
        car: { to: ["car"], cardinality: "one", description: "the car it takes", inverse: "the runs it makes" },
      },
    },
  },
  acts: {
    "reassign-run": { title: "Reassign", on: "run", effects: [{ connect: "driver", from: "$subject", to: "$to" }] },
    "set-run-car": { title: "Set the car", on: "run", effects: [{ connect: "car", from: "$subject", to: "$car" }] },
    "set-status": { title: "Set the status", on: "run", sets: { status: "$status" } },
    "set-seats": { title: "Set the seats", on: "run", sets: { seats: "$seats" } },
    "note-driver": { title: "Note a driver", on: "run", sets: { title: "$to" } },
  },
};
const compiled = compileDocument(doc);
if (!compiled.ok) throw new Error(JSON.stringify(compiled.findings.filter((one) => one.severity === "error")));
const app = compiled.app as GraviewApp<AnySchema>;
const seed = {
  nodes: [
    { id: "adult:ann", kind: "adult", name: "Ann" },
    { id: "adult:bo", kind: "adult", name: "Bo" },
    { id: "adult:cy", kind: "adult", name: "Cy" },
    { id: "car:van", kind: "car", name: "The van" },
    { id: "car:mini", kind: "car", name: "The mini" },
    { id: "run:tue", kind: "run", title: "Tuesday swim", status: "planned", seats: 4 },
    { id: "run:wed", kind: "run", title: "Wednesday choir" },
  ],
  edges: [
    { id: "e1", kind: "driver", from: "run:tue", to: "adult:bo" },
    { id: "e2", kind: "car", from: "run:tue", to: "car:van" },
  ],
};
const parent: Principal = { kind: "human", id: "adult:ann", roles: ["parent"] };
const kid: Principal = { kind: "human", id: "kid:dee", roles: ["kid"] };
const store = () => new Store({ schema: app.schema, mutations: app.mutations ?? [], policy: app.policy!, snapshot: structuredClone(seed) as never }) as unknown as Store<AnySchema>;
const manifest: WorkerViewManifest = { name: "runs", attach: "run", cardinality: "one", reads: { kinds: ["adult", "car"] }, acts: ["reassign-run", "set-run-car", "set-status", "set-seats", "note-driver"] };
const driverOf = (s: Store<AnySchema>, id = "run:tue") => s.graph.out(id, "driver").map((node) => node.id);

let ids = 0;
const element = (name: string, attributes: Record<string, string> = {}, children: unknown[] = []) => ({ id: `w${(ids += 1)}`, type: 1, element: name, attributes, children });
const text = (data: string) => ({ id: `w${(ids += 1)}`, type: 3, data });

/** A view's region as `mountWorkerView` wires it, without the worker. */
function region(s: Store<AnySchema>, principal: Principal, form: ReturnType<typeof element>, record = "run:tue", m: WorkerViewManifest = manifest) {
  const host = document.createElement("div");
  document.body.appendChild(host);
  const shadow = host.attachShadow({ mode: "open" });
  const told: GuestDomEvent[] = [];
  const props = workerViewProps(s, principal, { manifest: m, input: { node: { id: record } } });
  const shown = new Set([...(props.node ? [props.node.id] : []), ...(props.nodes ?? []).map((node) => node.id)]);
  const session = createGuestHost({
    store: s,
    principal,
    view: manifest.name,
    nonce: "n",
    send: (_: HostMessage) => {},
    props: () => workerViewProps(s, principal, { manifest, input: { node: { id: record } } }),
    judgeAct: (name, args) => judgeCodeAct(s, manifest, name, args),
  });
  const reader = createPressReader(() => true);
  const drawing = createOpenDrawing(shadow, {
    origin: "null",
    send: (message) => told.push(message),
    onFieldSet: (field) => reader.filled(field),
    before: (event, at, root) => {
      reader.heard(event, at);
      const press = reader.press(event, at, root);
      if (!press) return;
      return { pressed: { as: press.as, ...session.pressed(judgePress(s, principal, m, shown, press)) } };
    },
  });
  const done = new WeakSet<Element>();
  const draw = (records: unknown) => {
    drawing.apply(records);
    fillPrefills(shadow, reader, done, (asked) => prefillOf(s, principal, m, shown, asked), (asked) => selectPrefillOf(s, principal, m, shown, asked));
  };
  draw([[0, "~", form, 0]]);
  const select = shadow.querySelector("select")!;
  const pick = (value: string) => {
    select.value = value;
    select.dispatchEvent(new Event("change", { bubbles: true, composed: true }));
  };
  const press = (as: string) => shadow.querySelector(`[data-act="${as}"]`)!.dispatchEvent(new MouseEvent("click", { bubbles: true, composed: true }));
  const last = () => told.filter((one) => one.pressed).at(-1)?.pressed;
  return { shadow, select, pick, press, last, draw, form };
}
const reassign = (record = "run:tue", select: Record<string, string> = { name: "to", "data-prefill": "driver" }, options: unknown[] = []) =>
  element("fieldset", { "data-record": record }, [element("label", {}, [text("Driver "), element("select", select, options)]), element("button", { "data-act": "reassign-run" }, [text("Reassign")])]);

describe("a select the host fills from a relation", () => {
  it("lists the records the act may link, by label, and selects the record's own link", () => {
    const view = region(store(), parent, reassign());
    expect([...view.select.options].map((one) => [one.value, one.textContent])).toEqual([["adult:ann", "Ann"], ["adult:bo", "Bo"], ["adult:cy", "Cy"]]);
    expect(view.select.value).toBe("adult:bo");
  });

  it("is drawn as the browser draws a select, each option unstyled by the view", () => {
    const view = region(store(), parent, reassign());
    expect(view.select.style.getPropertyPriority("appearance")).toBe("important");
    for (const option of view.select.options) expect(option.style.getPropertyPriority("all") || option.getAttribute("style")).toBeTruthy();
  });

  it("sends the selected record unchanged, and the act applies", () => {
    const s = store();
    const view = region(s, parent, reassign());
    view.press("reassign-run");
    expect(view.last()).toMatchObject({ ok: true });
    expect(driverOf(s)).toEqual(["adult:bo"]);
  });

  it("sends the record the person picked", () => {
    const s = store();
    const view = region(s, parent, reassign());
    view.pick("adult:cy");
    view.press("reassign-run");
    expect(view.last()).toMatchObject({ ok: true });
    expect(driverOf(s)).toEqual(["adult:cy"]);
  });

  it("starts on a blank where nothing is linked, never on the first record, and keeps a blank placeholder the view drew", () => {
    const s = store();
    const bare = region(s, parent, reassign("run:wed"), "run:wed");
    expect(bare.select.value).toBe("");
    expect(bare.select.options[0]!.value).toBe("");
    bare.press("reassign-run");
    expect(bare.last()).toMatchObject({ ok: false });
    expect(driverOf(s, "run:wed")).toEqual([]);
    const placeholder = region(s, parent, reassign("run:wed", { name: "to", "data-prefill": "driver" }, [element("option", { value: "" }, [text("Choose a driver")])]), "run:wed");
    expect([...placeholder.select.options].map((one) => one.value)).toEqual(["", "adult:ann", "adult:bo", "adult:cy"]);
    placeholder.pick("adult:ann");
    placeholder.press("reassign-run");
    expect(driverOf(s, "run:wed")).toEqual(["adult:ann"]);
  });

  it("lists only what the seat sees, and is left alone for a seat that may not run the act", () => {
    const s = store();
    const car = element("fieldset", { "data-record": "run:tue" }, [element("select", { name: "car", "data-prefill": "car", "aria-label": "Car" }), element("button", { "data-act": "set-run-car" }, [text("Set")])]);
    const kidCar = region(s, kid, car);
    expect([...kidCar.select.options].map((one) => one.value)).toEqual(["car:mini", "car:van"]);
    expect(kidCar.select.value).toBe("car:van");
    const kidDriver = region(s, kid, reassign());
    expect(kidDriver.select.options).toHaveLength(0);
    expect(kidDriver.shadow.innerHTML).not.toContain("Ann");
  });

  it("is the view's select, as ever, where the view drew its own options, and a press of the view's pick is refused", () => {
    const s = store();
    const view = region(s, parent, reassign("run:tue", { name: "to", "data-prefill": "driver" }, [element("option", { value: "adult:cy", selected: "" }, [text("Cy")])]));
    expect(view.select.options).toHaveLength(1);
    view.press("reassign-run");
    expect(view.last()).toMatchObject({ ok: false, reason: "untyped", message: expect.stringContaining("data-prefill") });
    expect(driverOf(s)).toEqual(["adult:bo"]);
  });

  it("goes only to an act that links that relation of that record: pressed for another act that takes it, it is refused", () => {
    const s = store();
    const form = element("fieldset", { "data-record": "run:tue" }, [element("select", { name: "to", "data-prefill": "driver", "aria-label": "Driver" }), element("button", { "data-act": "reassign-run" }, [text("Reassign")]), element("button", { "data-act": "note-driver" }, [text("Note")])]);
    const view = region(s, parent, form);
    expect(view.select.value).toBe("adult:bo");
    view.press("note-driver");
    expect(view.last()).toMatchObject({ as: "note-driver", ok: false, reason: "untyped" });
    expect((s.graph.getNode("run:tue") as unknown as { title: string }).title).toBe("Tuesday swim");
  });

  it("refuses a value the host did not offer, set where the host would not see it", () => {
    const s = store();
    const view = region(s, parent, reassign());
    const option = document.createElement("option");
    option.value = "car:van";
    view.select.append(option);
    view.pick("car:van");
    view.press("reassign-run");
    expect(view.last()).toMatchObject({ ok: false, reason: "untyped" });
  });

  it("offers nothing the view was not shown: a view that does not read the far kind gets no options", () => {
    const view = region(store(), parent, reassign(), "run:tue", { ...manifest, reads: { kinds: ["car"] } });
    expect(view.select.options).toHaveLength(0);
    expect(view.shadow.innerHTML).not.toContain("Ann");
  });

  it("is the view's once the view draws an option into it after the host filled it, and a pick of that option is refused", () => {
    const s = store();
    const view = region(s, parent, reassign());
    const selectId = ((view.form.children[0] as { children: { id: string }[] }).children[1]!).id;
    view.draw([[0, selectId, element("option", { value: "adult:cy" }, [text("Cy")]), 0]]);
    view.pick("adult:cy");
    view.press("reassign-run");
    expect(view.last()).toMatchObject({ ok: false, reason: "untyped" });
    expect(driverOf(s)).toEqual(["adult:bo"]);
  });

  it("pressed untouched, keeps the link the record holds now, never the one it was filled with", () => {
    const s = store();
    const view = region(s, parent, reassign());
    s.apply({ name: "reassign-run", args: { id: "run:tue", to: "adult:ann" } }, { author: parent });
    view.press("reassign-run");
    expect(view.last()).toMatchObject({ ok: true });
    expect(driverOf(s)).toEqual(["adult:ann"]);
  });

  it("is the view's once the view sets what it shows", () => {
    const s = store();
    const view = region(s, parent, reassign());
    const selectId = ((view.form.children[0] as { children: { id: string }[] }).children[1]!).id;
    view.draw([[3, selectId, "value", "adult:cy", 2]]);
    view.press("reassign-run");
    expect(driverOf(s)).toEqual(["adult:bo"]);
  });
});

describe("a select the host fills from a choice field", () => {
  const statusForm = () => element("fieldset", { "data-record": "run:tue" }, [element("select", { name: "status", "data-prefill": "status", "aria-label": "Status" }), element("button", { "data-act": "set-status" }, [text("Save")])]);
  it("lists the field's choices in the words every face says them, and selects what it holds", () => {
    const view = region(store(), parent, statusForm());
    expect([...view.select.options].map((one) => [one.value, one.textContent])).toEqual([["planned", "Planned"], ["done", "Done"], ["called-off", "Called off"]]);
    expect(view.select.value).toBe("planned");
  });

  it("sends the choice unchanged or picked, and the act applies", () => {
    const s = store();
    const view = region(s, parent, statusForm());
    view.press("set-status");
    expect(view.last()).toMatchObject({ ok: true });
    view.pick("done");
    view.press("set-status");
    expect((s.graph.getNode("run:tue") as unknown as { status: string }).status).toBe("done");
  });
});

describe("a number typed as words", () => {
  it("is sent as a number from an input with inputmode numeric", () => {
    const s = store();
    const form = element("fieldset", { "data-record": "run:tue" }, [element("input", { name: "seats", inputmode: "numeric", "aria-label": "Seats" }), element("button", { "data-act": "set-seats" }, [text("Save")])]);
    const view = region(s, parent, form);
    const input = view.shadow.querySelector("input")!;
    input.value = "6";
    input.dispatchEvent(new Event("input", { bubbles: true, composed: true }));
    view.press("set-seats");
    expect(view.last()).toMatchObject({ ok: true });
    expect((s.graph.getNode("run:tue") as unknown as { seats: number }).seats).toBe(6);
  });
});

const checked = async (markup: string, record = "run:tue", principal = parent) => {
  const source = `graview.onProps((props) => { const node = props.node; graview.render(graview.html\`${markup}\`); });`;
  const result = await runWorkerViewHeadless({ manifest, source, store: store(), principal, run: nodeIsolate(), input: { node: { id: record } }, presses: checkPresses });
  if (!result.ok) throw new Error(`${result.reason}: ${result.detail}`);
  return (result as HeadlessDescribed).presses!;
};

describe("the press check, on a select the host fills", () => {
  const RUN = `<fieldset data-record="\${node.id}"><label>Driver <select name="to" data-prefill="driver"></select></label><button data-act="reassign-run">Reassign</button></fieldset>
<fieldset data-record="\${node.id}"><label>Car <select name="car" data-prefill="car"></select></label><button data-act="set-run-car">Set the car</button></fieldset>
<fieldset data-record="\${node.id}"><label>Status <select name="status" data-prefill="status"></select></label><button data-act="set-status">Save the status</button></fieldset>`;
  it("passes Reassign, Set the car and Save as drawn, on a run with a driver and on one with none", async () => {
    for (const record of ["run:tue", "run:wed"]) {
      const presses = await checked(RUN, record);
      expect(presses.problems).toEqual([]);
      expect(presses.controls.map((one) => one.control)).toEqual(["“Reassign”", "“Set the car”", "“Save the status”"]);
    }
  });

  it("passes a host-filled select that saves when it is changed", async () => {
    const presses = await checked(`<div data-record="\${node.id}"><label>Driver <select name="to" data-prefill="driver" data-act="reassign-run" data-save="change"></select></label></div>`);
    expect(presses.problems).toEqual([]);
  });

  it("passes a number typed into an input with inputmode numeric", async () => {
    const presses = await checked(`<fieldset data-record="\${node.id}"><label>Seats <input name="seats" inputmode="numeric"></label><button data-act="set-seats">Save seats</button></fieldset>`);
    expect(presses.problems).toEqual([]);
  });

  it("still refuses a select whose options the view drew, its first shown and never picked", async () => {
    const presses = await checked(`<fieldset data-record="\${node.id}"><label>Driver <select name="to"><option value="adult:ann">Ann</option><option value="adult:bo">Bo</option></select></label><button data-act="reassign-run">Reassign</button></fieldset>`);
    expect(presses.problems).toEqual([expect.objectContaining({ control: "“Reassign”", says: expect.stringContaining("data-prefill") })]);
  });
});

/**
 * A REVISION IS JUDGED ON THE CONTROLS IT ADDS OR CHANGES. The kept carpool
 * view's selects were the view's own, and the check, tightened since it was
 * kept, fails each Reassign; an edit to its heading was refused over them.
 */
describe("a revision of a kept view", () => {
  const OLD_PICKER = `<fieldset data-record="\${node.id}"><label>Driver <select name="to"><option value="adult:ann">Ann</option><option value="adult:bo" selected>Bo</option></select></label><button data-act="reassign-run">Reassign</button></fieldset>`;
  const sourceOf = (markup: string) => `graview.onProps((props) => { const node = props.node; graview.render(graview.html\`${markup}\`); });`;
  const revised = async (markup: string, keptMarkup = `<h2>Runs</h2>${OLD_PICKER}`, keptSource = sourceOf(keptMarkup)) => {
    const result = await runWorkerViewHeadless({ manifest, source: sourceOf(markup), store: store(), principal: parent, run: nodeIsolate(), input: { node: { id: "run:tue" } }, presses: checkPresses, kept: { source: keptSource } });
    if (!result.ok) throw new Error(`${result.reason}: ${result.detail}`);
    return result as HeadlessDescribed;
  };

  it("passes an edit that touches none of the controls the kept version already failed, and says which still fail", async () => {
    const result = await revised(`<h2>This week's runs</h2>${OLD_PICKER}`);
    expect(result.presses!.ok).toBe(true);
    expect(result.presses!.problems).toEqual([]);
    expect(result.presses!.standing).toEqual([expect.objectContaining({ control: "“Reassign”", ok: false, kept: true })]);
    expect(result.presses!.text).toContain("KEPT ");
    expect(result.description.problems).toEqual(expect.arrayContaining([expect.objectContaining({ at: "press “Reassign”", says: expect.stringContaining("failed the same way in the kept version") })]));
  });

  it("still fails a control the revision adds that does not work", async () => {
    const result = await revised(`<h2>Runs</h2>${OLD_PICKER}<fieldset data-record="\${node.id}"><label>Car <select name="car"><option value="car:van">The van</option></select></label><button data-act="set-run-car">Set the car</button></fieldset>`);
    expect(result.presses!.ok).toBe(false);
    expect(result.presses!.problems.map((one) => one.control)).toEqual(["“Set the car”"]);
    expect(result.presses!.standing!.map((one) => one.control)).toEqual(["“Reassign”"]);
  });

  it("says when the kept version cannot run, and judges every control as new", async () => {
    const result = await revised(`<h2>Runs</h2>${OLD_PICKER}`, "", "throw new Error('the kept version is broken');");
    expect(result.presses!.ok).toBe(false);
    expect(result.description.problems).toEqual(expect.arrayContaining([expect.objectContaining({ at: "kept", says: expect.stringContaining("judged as new") })]));
  });

  it("passes the revision that moves the picker onto the host's fill", async () => {
    const result = await revised(`<h2>Runs</h2><fieldset data-record="\${node.id}"><label>Driver <select name="to" data-prefill="driver"></select></label><button data-act="reassign-run">Reassign</button></fieldset>`);
    expect(result.presses!.ok).toBe(true);
    expect(result.presses!.standing).toEqual([]);
  });
});
