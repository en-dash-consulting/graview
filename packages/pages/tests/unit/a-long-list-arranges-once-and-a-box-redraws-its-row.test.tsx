// @vitest-environment jsdom
/* React's act() wants to know it is in a test environment. */
(globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT = true;
import { bindSchema, createSchema, defineNode, nodeRef, Store, z } from "@graview/core";
import { act } from "react";
import { createRoot } from "react-dom/client";
import { describe, expect, it } from "vitest";
import { PagesApp } from "../../src/index.js";

/**
 * A LONG LIST ARRANGES ONCE, AND A BOX REDRAWS ITS ROW.
 *
 * Choosing the second of three talks out of two thousand took 1.5 seconds a
 * press on a slow machine: each press sorted the whole list again and drew
 * every row, though nothing but one box had changed. The list is arranged
 * when its records, its address or the seat change; a box chosen redraws
 * that box.
 */
let named = 0;
const task = defineNode("task", {
  fields: z.object({ label: z.string(), done: z.boolean().default(false) }),
  plural: "Tasks",
  label: (node: { label: string }) => {
    named += 1;
    return node.label;
  },
});
const schema = createSchema([task]);
const { defineMutation } = bindSchema(schema);
const finish = defineMutation("finish", {
  title: "Mark it done",
  subject: { kinds: ["task"], arg: "taskId" },
  writes: ["done"],
  input: z.object({ taskId: nodeRef(["task"]) }),
  apply: (ctx, args) => ctx.patchNode(args.taskId, { done: true }),
});
const add = defineMutation("add-task", {
  title: "Add a task",
  creates: ["task"],
  input: z.object({ id: z.string(), label: z.string() }),
  apply: (ctx, args) => ctx.addNode({ id: args.id, kind: "task", label: args.label, done: false } as never),
});
// Large: past forty, so it opens sorted by name, which reads every name.
const store = () =>
  new Store({
    schema,
    mutations: [finish, add],
    snapshot: { nodes: Array.from({ length: 120 }, (_, at) => ({ id: `t${at}`, kind: "task", label: `Task ${String(119 - at).padStart(3, "0")}`, done: false })) as never, edges: [] },
  });

async function open(path: string, held = store()) {
  const host = document.createElement("div");
  document.body.append(host);
  const root = createRoot(host);
  await act(async () => root.render(<PagesApp context={{ store: held }} initialPath={path} />));
  await act(async () => new Promise<void>((done) => setTimeout(done, 50)));
  return { host, unmount: async () => { await act(async () => root.unmount()); host.remove(); } };
}

const box = (host: HTMLElement, id: string) => host.querySelector<HTMLInputElement>(`[data-graview-choose-box="${id}"]`)!;

describe("a long list", () => {
  it("does not arrange itself again, or say any record's name again, when a box is chosen", async () => {
    const { host, unmount } = await open("/tasks");
    expect(host.querySelectorAll("[data-graview-choose-box]").length).toBe(120);
    named = 0;
    await act(async () => box(host, "t5").click());
    await act(async () => box(host, "t9").click());
    expect(box(host, "t5").checked).toBe(true);
    expect(box(host, "t9").checked).toBe(true);
    expect(box(host, "t7").checked).toBe(false);
    // Two presses said no name: the rows and the order were kept, not drawn again.
    expect(named).toBe(0);
    await act(async () => box(host, "t5").click());
    expect(box(host, "t5").checked).toBe(false);
    expect(box(host, "t9").checked).toBe(true);
    await unmount();
  });

  it("moves the one Tab stop among the boxes to the box last reached", async () => {
    const { host, unmount } = await open("/tasks");
    const stop = () => [...host.querySelectorAll<HTMLInputElement>("[data-graview-choose-box]")].filter((one) => one.tabIndex === 0).map((one) => one.dataset["graviewChooseBox"]);
    expect(stop()).toHaveLength(1);
    await act(async () => box(host, "t40").focus());
    expect(stop()).toEqual(["t40"]);
    await unmount();
  });

  it("draws again only the row whose record an act changed", async () => {
    const held = store();
    // Unsorted, so the order reads no name and every name said is a row drawn.
    const { host, unmount } = await open("/tasks?sort=", held);
    const row = (id: string) => host.querySelector<HTMLElement>(`[data-graview-choose="${id}"]`)!;
    expect(row("t5").textContent).toMatch(/Done: no/);
    named = 0;
    await act(async () => {
      held.apply({ name: "finish", args: { taskId: "t5" } });
    });
    expect(named).toBeLessThan(5);
    expect(row("t5").textContent).toMatch(/Done: yes/);
    await unmount();
  });

  it("is arranged again when its records change", async () => {
    const held = store();
    const { host, unmount } = await open("/tasks", held);
    await act(async () => box(host, "t3").click());
    await act(async () => {
      held.apply({ name: "add-task", args: { id: "t-first", label: "Task -01" } });
    });
    const rows = [...host.querySelectorAll<HTMLElement>("[data-graview-choose]")].map((row) => row.dataset["graviewChoose"]);
    expect(rows).toHaveLength(121);
    expect(rows[0]).toBe("t-first");
    // What was chosen stays chosen.
    expect(box(host, "t3").checked).toBe(true);
    await unmount();
  });
});
