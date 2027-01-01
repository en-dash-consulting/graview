// @vitest-environment jsdom
import "@graview/core/serving";
import { describe, expect, it } from "vitest";
import { createFormPresses, formValues } from "../../src/host/form-press.js";
import { createPressReader } from "../../src/host/press.js";
import { sendsForm } from "../../src/host/pressable.js";
import { committee, fair, fairApp, formsOver, passerBy } from "./fair.js";
import { nodeIsolate } from "../../src/headless/node.js";
import { runWorkerViewHeadless } from "../../src/headless/index.js";
import { checkPresses } from "../../src/headless/presses.js";
import { checkManifest } from "../../src/host/manifest.js";

/**
 * `<button data-form="coming">` IN A WORKER VIEW (HQ
 * feature:f-frame-view-window-open-form-file) sends the fields in its scope
 * as the form's own page does. The press is the host's own to hear; that a
 * real one in a real page lands is held by `scripts/guest-sandbox.mjs`.
 */
const draw = (html: string) => {
  const root = document.createElement("div");
  root.innerHTML = html;
  document.body.replaceChildren(root);
  return { root, button: root.querySelector("[data-form]")!, field: (name: string) => root.querySelector<HTMLInputElement>(`[name="${name}"]`)! };
};
const type = (reader: ReturnType<typeof createPressReader>, field: HTMLInputElement, value: string) => {
  field.value = value;
  reader.heard({ type: "input", isTrusted: true } as Event, field);
};
const reading = () => createPressReader(() => true);

describe("a worker view's data-form", () => {
  it("sends the fields beside it, and makes the record the form's page makes", async () => {
    const { root, button, field } = draw('<fieldset><input name="label"><input name="people" type="number"><select name="lunch"><option value=""></option><option value="pie">Pie</option></select><button data-form="coming">Send</button></fieldset><input name="note" value="not its own">');
    const reader = reading();
    type(reader, field("label"), "Ada Byron");
    type(reader, field("people"), "2");
    const store = fair();
    const forms = formsOver(store);
    const presses = createFormPresses({ window: window as never, schema: fairApp.schema, title: "Home", view: "home", forms: ["coming"], hostForms: () => forms, confirm: () => Promise.resolve(true), act: () => true });
    const { values, theirs } = formValues(button, root, reader.fields(button, root));
    expect(values).toEqual({ label: "Ada Byron", people: 2, lunch: "" });
    expect(theirs).toBe(false); // the select's pick is the view's words
    expect(await presses.send("coming", values, { shown: false, signal: new AbortController().signal })).toEqual({ ok: true, intent: "Received — thank you. The gate opens at ten." });
    expect(store.graph.nodesOfKind("coming").find((one) => one.label === "Ada Byron")).toMatchObject({ people: 2 });
    expect(await presses.send("other", values, { shown: false, signal: new AbortController().signal })).toMatchObject({ ok: false, reason: "undeclared" });
  });

  it("knows what the person typed from what the view wrote, so a member is shown the second first", async () => {
    const { root, button, field } = draw('<input name="label"><input name="people" type="number"><button data-form="coming">Send</button>');
    const reader = reading();
    type(reader, field("label"), "Ada");
    expect(formValues(button, root, reader.fields(button, root)).theirs).toBe(true);
    field("people").value = "4";
    reader.filled(field("people"));
    expect(formValues(button, root, reader.fields(button, root)).theirs).toBe(false);
    const asked: unknown[] = [];
    const store = fair();
    const presses = createFormPresses({ window: window as never, schema: fairApp.schema, title: "Home", view: "home", forms: ["coming"], hostForms: () => formsOver(store), confirm: (said) => (asked.push(said), Promise.resolve(false)), act: () => true });
    expect(await presses.send("coming", { label: "Ada", people: 4 }, { shown: true, signal: new AbortController().signal })).toMatchObject({ ok: false, reason: "declined" });
    expect(asked).toHaveLength(1);
    expect(store.graph.nodesOfKind("coming")).toHaveLength(1);
  });

  it("is a button's alone: the mark on anything else is no press", () => {
    expect(sendsForm(draw('<button data-form="coming">Send</button>').button)).toBe(true);
    expect(sendsForm(draw('<div data-form="coming">Send</div>').button)).toBe(false);
    expect(sendsForm(draw('<button data-form="coming" data-act="say-coming">Send</button>').button)).toBe(false);
  });

  it("never takes a list the view picked from for the person's own words", () => {
    const { root, button } = draw('<select multiple name="days"><option value="" selected></option><option value="what the view read" selected></option></select><button data-form="coming">Send</button>');
    expect(formValues(button, root, reading().fields(button, root)).theirs).toBe(false);
  });

  it("sends several boxes of one name as the list of those ticked", () => {
    const { root, button } = draw('<input type="checkbox" name="days" value="sat" checked><input type="checkbox" name="days" value="sun"><button data-form="coming">Send</button>');
    expect(formValues(button, root, reading().fields(button, root)).values).toEqual({ days: ["sat"] });
  });
});

describe("graview view check of a view that sends a form", () => {
  const run = (html: string, forms?: readonly string[], principal = passerBy) =>
    runWorkerViewHeadless({
      app: fairApp as never,
      store: fair() as never,
      principal,
      manifest: { name: "home", attach: "home", cardinality: "many", ...(forms ? { forms } : {}) },
      source: `graview.onProps(() => graview.render(graview.html\`${html}\`));`,
      run: nodeIsolate(),
      presses: checkPresses,
    });
  const fields = '<fieldset><input name="label"><input name="people" type="number">';

  it("presses it, and says what becomes of a sample answer", async () => {
    const ran = await run(`${fields}<button data-form="coming">I am coming</button></fieldset>`, ["coming"]);
    expect(ran.ok && ran.presses?.controls).toMatchObject([{ does: "form", ok: true, says: expect.stringContaining("sends the form “coming”") }]);
  });

  it("fails a form the manifest does not name, and fields the form does not take", async () => {
    const unnamed = await run(`${fields}<button data-form="coming">Go</button></fieldset>`);
    expect(unnamed.ok && unnamed.presses?.problems).toMatchObject([{ does: "form", says: expect.stringContaining("the manifest does not name") }]);
    const wrong = await run('<input name="label"><input name="shoe"><button data-form="coming">Go</button>', ["coming"]);
    expect(wrong.ok && wrong.presses?.problems).toMatchObject([{ does: "form", says: expect.stringContaining("does not ask for “shoe”") }]);
  });

  it("refuses a manifest that names no form of the app", async () => {
    expect(checkManifest({ name: "home", attach: "home", cardinality: "many", forms: ["going"] }, fair(), fairApp.forms)).toEqual(['The view\'s forms names "going", which is no visitor form of this app.']);
    expect(await run("<p>Hi</p>", ["going"], committee)).toMatchObject({ ok: false, reason: "manifest" });
  });
});
