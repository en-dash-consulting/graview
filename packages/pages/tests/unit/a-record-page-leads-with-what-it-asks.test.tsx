// @vitest-environment jsdom
(globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT = true;
import "@graview/core/field-sight";
import { bindSchema, createSchema, defineNode, nodeRef, Store, type AnySchema, type Policy, type Principal } from "@graview/core";
import { createViews } from "@graview/react";
import { act } from "react";
import { createRoot } from "react-dom/client";
import { describe, expect, it } from "vitest";
import { z } from "zod";
import { PagesApp, type PageContext } from "../../src/index.js";
import { coach, parent, world } from "../../../core/tests/support/hidden-phones.js";

/**
 * A RECORD'S PAGE LEADS WITH WHAT IT ASKS OF THE READER, AND SHOWS EMPTY
 * FIELDS ONLY TO SOMEONE FILLING THEM IN (Graview HQ
 * feature:f-record-page-leads-with-what-it-asks).
 *
 * HQ's feature page, as Nick read it: "Add public id", "Add target", "Add
 * waiting on a human for" one under another, so a reader waded through a
 * form to find the few facts there were; "Requests behind it 0" a row of
 * its own; a second "Details"; and a shipped feature opening on an empty
 * prompt. The fixture is that page's kind, cut down.
 */
const feature = defineNode("feature", {
  fields: z.object({
    name: z.string(),
    stage: z.enum(["planned", "waiting", "shipped"]),
    waitingFor: z.string().max(20_000).optional(),
    priority: z.enum(["now", "next", "later"]).optional(),
    target: z.string().optional(),
    publicId: z.string().optional(),
  }),
  computed: { requestsBehind: { expr: "count(in('dependsOn'))", label: "Requests behind it" }, docketOrder: { expr: "0", label: "Docket order" } },
  edges: { dependsOn: { to: ["feature"], description: "what has to ship first" } },
  display: { labels: { waitingFor: "Waiting on a human for", publicId: "Public id" }, page: { lead: ["waitingFor"], groups: [{ title: "Details", fields: ["priority"] }] } },
  label: (node) => node.name,
  plural: "Features",
});
const schema = createSchema([feature]);
const { defineMutation } = bindSchema(schema);
const edit = defineMutation("change-feature", {
  title: "Change the feature",
  subject: { kinds: ["feature"], arg: "feature" },
  writes: ["waitingFor", "priority", "target", "publicId"],
  input: z.object({ feature: nodeRef(["feature"]), waitingFor: z.string().optional(), priority: z.enum(["now", "next", "later"]).optional(), target: z.string().optional(), publicId: z.string().optional() }),
  apply: (ctx, { feature: id, ...rest }) => void ctx.patchNode(id, rest),
});
const needs = defineMutation("needs-first", {
  title: "Needs another feature first",
  subject: { kinds: ["feature"], arg: "feature" },
  connects: ["dependsOn"],
  input: z.object({ feature: nodeRef(["feature"]), first: nodeRef(["feature"]) }),
  apply: (ctx, args) => void ctx.addEdge({ kind: "dependsOn", from: args.feature, to: args.first }),
});
const policy: Policy = { roles: ["maker", "reader"], grants: [{ roles: ["maker"], mutations: ["change-feature", "needs-first"] }] };
const MAKER: Principal = { kind: "human", id: "user-ana", roles: ["maker"] };
const READER: Principal = { kind: "human", id: "user-rui", roles: ["reader"] };

const NODES = [
  { id: "f-wait", kind: "feature", name: "Decide what a large app goes without", stage: "waiting", waitingFor: "Which screens go first.", priority: "now" },
  { id: "f-done", kind: "feature", name: "The held day everywhere", stage: "shipped", priority: "later" },
  { id: "f-next", kind: "feature", name: "A page opens on windows", stage: "planned" },
];

async function opened(principal: Principal, path: string, store?: Store<AnySchema>) {
  const held = store ?? (new Store({ schema, mutations: [edit, needs], policy, snapshot: { nodes: NODES as never, edges: [{ kind: "dependsOn", from: "f-next", to: "f-wait" }] } }) as unknown as Store<AnySchema>);
  const context = { store: held, views: createViews(held.schema), principal } as unknown as PageContext<AnySchema>;
  const host = document.createElement("div");
  document.body.appendChild(host);
  const root = createRoot(host);
  await act(async () => root.render(<PagesApp context={context} initialPath={path} />));
  const done = async () => {
    await act(async () => root.unmount());
    host.remove();
  };
  return { store: held, host, done };
}

/** What a person reads on the page: its words, not its stylesheets. */
const words = (host: HTMLElement) => {
  const copy = host.cloneNode(true) as HTMLElement;
  copy.querySelectorAll("style, script").forEach((one) => one.remove());
  return copy.textContent ?? "";
};
const fold = (host: HTMLElement) => host.querySelector<HTMLButtonElement>('[data-testid="record-empty-fields"]');

describe("a record's page, read", () => {
  it("leads with what the record asks where it is set, above everything else the page says", async () => {
    const { host, done } = await opened(MAKER, "/features/f-wait");
    const lead = host.querySelector('[data-testid="record-lead"]');
    expect(lead?.querySelector('[data-graview-fact="waitingFor"], [data-graview-long="waitingFor"], [data-graview-field="waitingFor"]')).not.toBeNull();
    expect(lead?.textContent).toContain("Which screens go first.");
    // Said once: the facts below do not say it again.
    expect(host.querySelector('[data-testid="record-fields"]')?.textContent ?? "").not.toContain("Which screens go first.");
    const facts = host.querySelector('[data-testid="record-fields"]')!;
    expect(lead!.compareDocumentPosition(facts) & Node.DOCUMENT_POSITION_FOLLOWING).toBeTruthy();
    await done();
  });

  it("draws no empty field as a prompt until someone asks to fill one in", async () => {
    const { host, done } = await opened(MAKER, "/features/f-wait");
    expect(host.querySelector("[data-graview-blank-fact]")).toBeNull();
    expect(words(host)).not.toContain("Add target");
    const press = fold(host)!;
    expect(press).not.toBeNull();
    expect(press.getAttribute("aria-expanded")).toBe("false");
    // Two fields and one relation to fill in.
    expect(press.textContent).toBe("More fields (3 empty)");
    await done();
  });

  it("gives every empty field in one press, keeps the keyboard on what was filled, and folds again", async () => {
    const { store, host, done } = await opened(MAKER, "/features/f-wait");
    await act(async () => fold(host)!.click());
    expect(fold(host)!.getAttribute("aria-expanded")).toBe("true");
    const panel = document.getElementById(fold(host)!.getAttribute("aria-controls")!)!;
    expect(panel.querySelector('[data-graview-blank-fact="target"]')).not.toBeNull();
    expect(panel.querySelector('[data-graview-blank-fact="publicId"]')).not.toBeNull();
    expect(panel.querySelector('[data-graview-relation="dependsOn"][data-graview-direction="out"]')).not.toBeNull();
    const slot = panel.querySelector<HTMLButtonElement>('[data-graview-blank-fact="target"] button[data-graview-blank]')!;
    await act(async () => slot.click());
    const box = panel.querySelector<HTMLInputElement>('[data-graview-blank-fact="target"] input')!;
    await act(async () => {
      Object.getOwnPropertyDescriptor(HTMLInputElement.prototype, "value")!.set!.call(box, "0.5");
      box.dispatchEvent(new Event("input", { bubbles: true }));
    });
    await act(async () => box.closest("form")!.requestSubmit());
    expect((store.graph.getNode("f-wait") as { target?: string }).target).toBe("0.5");
    // Filled while the fold is open, it stays where it was filled: nothing jumps from under the keyboard.
    expect(panel.querySelector('[data-graview-fact="target"]')?.textContent).toContain("0.5");
    await act(async () => fold(host)!.click());
    expect(fold(host)!.getAttribute("aria-expanded")).toBe("false");
    // Folded again, the filled one is a fact like any other, and one fewer is left to fill.
    expect(host.querySelector('[data-testid="record-fields"] [data-graview-fact="target"]')).not.toBeNull();
    expect(fold(host)!.textContent).toBe("More fields (2 empty)");
    await done();
  });

  it("offers the act that ties a relation behind the closed fold among the page's acts, and only there", async () => {
    const { host, done } = await opened(MAKER, "/features/f-wait");
    const offered = () => [...host.querySelectorAll<HTMLElement>("[data-affordance]")].filter((one) => one.textContent?.includes("Needs another feature first"));
    // The relation's row waits behind "More fields"; tying this feature to another is still one press on the page.
    expect(host.querySelector('[data-testid="record-fields"] [data-graview-relation="dependsOn"][data-graview-direction="out"]')).toBeNull();
    expect(offered()).toHaveLength(1);
    // Opened, the row is drawn with its own way to add one, and the act is not offered a second time.
    await act(async () => fold(host)!.click());
    expect(host.querySelector('[data-graview-empty-fields] [data-graview-relation="dependsOn"][data-graview-direction="out"]')).not.toBeNull();
    expect(offered()).toHaveLength(0);
    await act(async () => fold(host)!.click());
    expect(offered()).toHaveLength(1);
    await done();
  });

  it("ties from the act it offers, and then does it from the row alone, the keyboard on the facts", async () => {
    const { store, host, done } = await opened(MAKER, "/features/f-wait");
    const offered = () => [...host.querySelectorAll<HTMLElement>("[data-affordance]")].filter((one) => one.textContent?.includes("Needs another feature first"));
    await act(async () => offered()[0]!.click());
    const select = host.querySelector<HTMLSelectElement>('[data-testid="record-actions"] select')!;
    await act(async () => {
      const option = [...select.options].find((one) => one.text.includes("The held day everywhere"))!;
      Object.getOwnPropertyDescriptor(HTMLSelectElement.prototype, "value")!.set!.call(select, option.value);
      select.dispatchEvent(new Event("change", { bubbles: true }));
    });
    await act(async () => select.closest("form")!.dispatchEvent(new Event("submit", { bubbles: true, cancelable: true })));
    await act(async () => new Promise((settle) => requestAnimationFrame(() => settle(undefined))));
    expect(store.graph.allEdges().some((edge) => edge.kind === "dependsOn" && edge.from === "f-wait" && edge.to === "f-done")).toBe(true);
    // Tied, the row is drawn where it stands, and the act is its, not offered a second time.
    expect(host.querySelector('[data-testid="record-fields"] [data-graview-relation="dependsOn"][data-graview-direction="out"] [data-graview-chip="f-done"]')).not.toBeNull();
    expect(offered()).toHaveLength(0);
    expect(document.activeElement).not.toBe(document.body);
    await done();
  });

  it("closes a tie's form opened from the acts when the fold opens, and does not bring it back open", async () => {
    const { host, done } = await opened(MAKER, "/features/f-wait");
    const offered = () => [...host.querySelectorAll<HTMLElement>("[data-affordance]")].filter((one) => one.textContent?.includes("Needs another feature first"));
    await act(async () => offered()[0]!.click());
    expect(host.querySelector('[data-testid="record-actions"] form')).not.toBeNull();
    await act(async () => fold(host)!.click());
    await act(async () => fold(host)!.click());
    expect(offered()).toHaveLength(1);
    expect(host.querySelector('[data-testid="record-actions"] form')).toBeNull();
    await done();
  });

  it("does not offer the act a reader may not take", async () => {
    const { host, done } = await opened(READER, "/features/f-wait");
    expect([...host.querySelectorAll<HTMLElement>("[data-affordance]")].some((one) => one.textContent?.includes("Needs another feature first"))).toBe(false);
    await done();
  });

  it("offers a reader nothing to fill in", async () => {
    const { host, done } = await opened(READER, "/features/f-wait");
    expect(fold(host)).toBeNull();
    expect(host.querySelector("[data-graview-blank-fact]")).toBeNull();
    await done();
  });

  it("does not open a shipped feature on an empty prompt: what it would ask waits in the fold", async () => {
    const { host, done } = await opened(MAKER, "/features/f-done");
    expect(host.querySelector('[data-testid="record-lead"]')).toBeNull();
    expect(words(host)).not.toContain("Waiting on a human for");
    await act(async () => fold(host)!.click());
    expect(host.querySelector('[data-graview-blank-fact="waitingFor"]')).not.toBeNull();
    await done();
  });

  it("gives a worked-out 0 no row, and draws one Details", async () => {
    const { host, done } = await opened(MAKER, "/features/f-done");
    expect(host.querySelector('[data-graview-fact="requestsBehind"]')).toBeNull();
    expect(host.querySelector('[data-graview-fact="docketOrder"]')).toBeNull();
    expect([...host.querySelectorAll("[data-graview-field-group]")].map((group) => group.textContent)).toEqual(["Details"]);
    await done();
  });

  it("heads a relation read from its far end with what it lists, never the near end's words", async () => {
    const { host, done } = await opened(MAKER, "/features/f-wait");
    const row = host.querySelector('[data-graview-relation="dependsOn"][data-graview-direction="in"]');
    expect(row?.querySelector("dt")?.textContent).toBe("Features that list this as what has to ship first");
    await done();
  });
});

describe("the fold, as someone fills it in", () => {
  const storeWith = (nodes: readonly Record<string, unknown>[], edges: readonly Record<string, unknown>[] = []) =>
    new Store({ schema, mutations: [edit, needs], policy, snapshot: { nodes: nodes as never, edges: edges as never } }) as unknown as Store<AnySchema>;
  const type = async (box: HTMLInputElement | HTMLTextAreaElement, text: string) => {
    await act(async () => {
      Object.getOwnPropertyDescriptor(Object.getPrototypeOf(box), "value")!.set!.call(box, text);
      box.dispatchEvent(new Event("input", { bubbles: true }));
    });
  };

  it("opens closed on the next record, whatever was open on the last", async () => {
    const { host, done } = await opened(MAKER, "/features/f-wait");
    await act(async () => fold(host)!.click());
    const chip = host.querySelector<HTMLAnchorElement>('[data-graview-relation="dependsOn"][data-graview-direction="in"] [data-graview-chip="f-next"] a')!;
    await act(async () => chip.click());
    expect(host.querySelector("[data-graview-page-title]")?.textContent).toContain("A page opens on windows");
    expect(fold(host)!.getAttribute("aria-expanded")).toBe("false");
    expect(host.querySelector("[data-graview-blank-fact]")).toBeNull();
    await done();
  });

  it("gives the keyboard to the facts, never <body>, when the last empty field is filled and the fold put away", async () => {
    const store = storeWith([{ ...NODES[0]!, target: "0.5" }, NODES[1]!], [{ kind: "dependsOn", from: "f-wait", to: "f-done" }]);
    const { host, done } = await opened(MAKER, "/features/f-wait", store);
    expect(fold(host)!.textContent).toBe("More fields (1 empty)");
    await act(async () => fold(host)!.click());
    await act(async () => host.querySelector<HTMLButtonElement>('[data-graview-blank-fact="publicId"] button[data-graview-blank]')!.click());
    const box = host.querySelector<HTMLInputElement>('[data-graview-blank-fact="publicId"] input')!;
    await type(box, "f-wait");
    await act(async () => box.closest("form")!.requestSubmit());
    expect((store.graph.getNode("f-wait") as { publicId?: string }).publicId).toBe("f-wait");
    fold(host)!.focus();
    await act(async () => fold(host)!.click());
    await act(async () => new Promise((resolve) => requestAnimationFrame(() => resolve(undefined))));
    expect(fold(host)).toBeNull();
    expect(document.activeElement).not.toBe(document.body);
    expect(document.activeElement?.closest('[data-testid="record-fields"]')).not.toBeNull();
    await done();
  });

  it("keeps a lead filled from the fold where it was filled, and one emptied where it leads where it leads", async () => {
    const { store, host, done } = await opened(MAKER, "/features/f-done");
    await act(async () => fold(host)!.click());
    await act(async () => host.querySelector<HTMLButtonElement>('[data-graview-blank-fact="waitingFor"] button[data-graview-blank]')!.click());
    const box = host.querySelector<HTMLInputElement | HTMLTextAreaElement>('[data-graview-blank-fact="waitingFor"] textarea, [data-graview-blank-fact="waitingFor"] input')!;
    await type(box, "Nothing now.");
    await act(async () => box.closest("form")!.requestSubmit());
    expect((store.graph.getNode("f-done") as { waitingFor?: string }).waitingFor).toBe("Nothing now.");
    expect(host.querySelector('[data-testid="record-lead"]')).toBeNull();
    expect(host.querySelector("[data-graview-empty-fields]")?.textContent).toContain("Nothing now.");
    await done();
    const leading = await opened(MAKER, "/features/f-wait");
    await act(async () => void leading.store.apply({ name: "change-feature", args: { feature: "f-wait", waitingFor: "" } }, { author: MAKER }));
    expect(leading.host.querySelector('[data-testid="record-lead"] [data-graview-blank-fact="waitingFor"]')).not.toBeNull();
    await leading.done();
  });
});

describe("the fold, under a sight that hides a field", () => {
  it("never names or counts a field the seat may not see", async () => {
    const seen = world("555 0101").seenBy(parent);
    const { host, done } = await opened(parent, "/players/player%3Aann", seen as unknown as Store<AnySchema>);
    const press = fold(host);
    if (press) await act(async () => press.click());
    // The facts and their fold (the fixture's own rule about a phone says its words above them, as the seat reads it).
    expect(words(host.querySelector<HTMLElement>('[data-testid="record-fields"]')!)).not.toMatch(/phone|medical/i);
    expect(host.querySelector('[data-graview-blank-fact="phone"], [data-graview-blank-fact="medical"]')).toBeNull();
    await done();
    // The coach, who sees it, is offered it.
    const whole = await opened(coach, "/players/player%3Aann", world(undefined).seenBy(coach) as unknown as Store<AnySchema>);
    await act(async () => fold(whole.host)!.click());
    expect(whole.host.querySelector('[data-graview-blank-fact="phone"]')).not.toBeNull();
    await whole.done();
  });
});
