// @vitest-environment jsdom
/* React's act() wants to know it is in a test environment. */
(globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT = true;
import { createSchema, defineMutation, defineNode, Store, type Principal } from "@graview/core";
import { act, type ReactNode } from "react";
import { createRoot, type Root } from "react-dom/client";
import { afterEach, beforeEach, describe, expect, it } from "vitest";
import { z } from "zod";
import { createViews, GraviewProvider } from "../../src/index.js";
import { storeWindows, useCount, useKind, useRecord, WINDOW_PAGE_MOST, WindowSourceContext, type CountRead, type KindAsk, type KindPage, type RecordRead, type WindowSource } from "../../src/windowed.js";

/**
 * A VIEW READS A KIND A PAGE AT A TIME, AS ITS SEAT SEES IT (Graview HQ
 * feature:f-page-opens-on-windows, piece 8). `useKind`, `useRecord` and
 * `useCount` answer from the provider's store today, held to the page a
 * window will hold (200): a view written against them draws the same on a
 * page that opens on windows.
 */
const team = defineNode("team", { fields: z.object({ label: z.string() }) });
const task = defineNode("task", {
  plural: "Tasks",
  fields: z.object({ label: z.string(), stage: z.enum(["idea", "building", "shipped"]), effort: z.number().optional(), open: z.boolean().optional() }),
  edges: { team: { to: ["team"] } },
});
const memo = defineNode("memo", { fields: z.object({ label: z.string() }) });
const schema = createSchema([team, task, memo]);
const addTask = defineMutation("add-task", {
  title: "Add a task",
  creates: ["task"],
  input: z.object({ id: z.string(), stage: z.enum(["idea", "building", "shipped"]) }),
  apply(ctx, args) {
    ctx.addNode({ id: args.id, kind: "task", label: args.id, stage: args.stage } as never);
  },
});
const STAGES = ["idea", "building", "shipped"] as const;

const store = (tasks: number) =>
  new Store({
    schema,
    mutations: [addTask as never],
    policy: {
      grants: [{ roles: "*", mutations: "*" }],
      sees: [
        { roles: "*", kinds: ["team"] },
        { roles: ["staff"], kinds: ["task", "memo"] },
        // A guest sees only the tasks that have shipped.
        { roles: ["guest"], kinds: ["task"], where: { field: "stage", is: ["shipped"] } },
      ],
    } as never,
    snapshot: {
      nodes: [
        { id: "team:a", kind: "team", label: "A" },
        { id: "team:b", kind: "team", label: "B" },
        ...Array.from({ length: tasks }, (_, at) => ({ id: `task:${String(at).padStart(4, "0")}`, kind: "task", label: `Task ${at}`, stage: STAGES[at % 3]!, effort: (at * 7) % 10 })),
        { id: "memo:1", kind: "memo", label: "Staff only" },
      ],
      edges: Array.from({ length: Math.min(tasks, 10) }, (_, at) => ({ id: `e${at}`, kind: "team", from: `task:${String(at).padStart(4, "0")}`, to: at < 4 ? "team:a" : "team:b" })),
    } as never,
  });

const staff: Principal = { kind: "human", id: "sam", roles: ["staff"] };
const guest: Principal = { kind: "human", id: "gil", roles: ["guest"] };

let host: HTMLDivElement;
let root: Root;
beforeEach(() => {
  host = document.createElement("div");
  document.body.append(host);
  root = createRoot(host);
});
afterEach(async () => {
  await act(async () => root.unmount());
  host.remove();
});

const draw = async (shared: Store<never>, principal: Principal, children: ReactNode) => {
  await act(async () => root.render(<GraviewProvider store={shared} views={createViews(schema) as never} principal={principal}>{children}</GraviewProvider>));
};

/** What a hook answered at its last draw, and how many times it drew. */
function probe<T>() {
  const seen = { last: undefined as T | undefined, draws: 0 };
  return seen;
}

function Kind({ kind, ask, into }: { kind: string; ask?: KindAsk; into: ReturnType<typeof probe<KindPage>> }) {
  const page = useKind(kind, ask);
  into.last = page;
  into.draws += 1;
  return <ol>{page.records.map((one) => <li key={one.id} data-record={one.id} />)}</ol>;
}
function Count({ kind, where, into }: { kind: string; where?: KindAsk["where"]; into: ReturnType<typeof probe<CountRead>> }) {
  into.last = useCount(kind, where ? { where } : {});
  into.draws += 1;
  return null;
}
function One({ id, into }: { id: string; into: ReturnType<typeof probe<RecordRead>> }) {
  into.last = useRecord(id);
  return null;
}

describe("useKind", () => {
  it("hands a kind a page of 200 at a time, says more is left, and next() adds the next page", async () => {
    const seen = probe<KindPage>();
    await draw(store(450) as never, staff, <Kind kind="task" into={seen} />);
    expect(WINDOW_PAGE_MOST).toBe(200);
    expect(seen.last!.records).toHaveLength(200);
    expect(seen.last!.records[0]!.id).toBe("task:0000");
    expect(seen.last!).toMatchObject({ more: true, loading: false, count: { count: 450, exact: true } });
    await act(async () => seen.last!.next());
    expect(seen.last!.records).toHaveLength(400);
    expect(seen.last!.more).toBe(true);
    await act(async () => seen.last!.next());
    expect(seen.last!.records).toHaveLength(450);
    expect(seen.last!.more).toBe(false);
    expect(host.querySelectorAll("li")).toHaveLength(450);
    // Past the last page, next() asks nothing and draws nothing again.
    const draws = seen.draws;
    await act(async () => seen.last!.next());
    expect(seen.draws).toBe(draws);
  });

  it("holds a page to 200 however many are asked, and to fewer where fewer are", async () => {
    const big = probe<KindPage>();
    const small = probe<KindPage>();
    await draw(store(450) as never, staff, <>
      <Kind kind="task" ask={{ page: 5000 }} into={big} />
      <Kind kind="task" ask={{ page: 25 }} into={small} />
    </>);
    expect(big.last!.records).toHaveLength(200);
    expect(small.last!.records).toHaveLength(25);
    await act(async () => small.last!.next());
    expect(small.last!.records).toHaveLength(50);
  });

  it("narrows by a field, by several of its values and by a relation, and puts the records in order", async () => {
    const building = probe<KindPage>();
    const either = probe<KindPage>();
    const ofTeamA = probe<KindPage>();
    const ordered = probe<KindPage>();
    await draw(store(30) as never, staff, <>
      <Kind kind="task" ask={{ where: { stage: "building" } }} into={building} />
      <Kind kind="task" ask={{ where: { stage: ["idea", "shipped"] } }} into={either} />
      <Kind kind="task" ask={{ where: { team: "team:a" } }} into={ofTeamA} />
      <Kind kind="task" ask={{ order: ["-effort", "label"], page: 3 }} into={ordered} />
    </>);
    expect(building.last!.count).toMatchObject({ count: 10, exact: true });
    expect(building.last!.records.every((one) => (one as { stage?: string }).stage === "building")).toBe(true);
    expect(either.last!.count.count).toBe(20);
    expect(ofTeamA.last!.records.map((one) => one.id)).toEqual(["task:0000", "task:0001", "task:0002", "task:0003"]);
    expect(ordered.last!.records.map((one) => (one as { effort?: number }).effort)).toEqual([9, 9, 9]);
    expect(ordered.last!.records.map((one) => one.label)).toEqual(["Task 7", "Task 17", "Task 27"]);
  });

  it("refuses a field the kind does not have in a sentence, and answers a kind the app does not declare as none", async () => {
    const wrong = probe<KindPage>();
    const absent = probe<KindPage>();
    await draw(store(3) as never, staff, <>
      <Kind kind="task" ask={{ where: { stag: "idea" } }} into={wrong} />
      <Kind kind="nothing" into={absent} />
    </>);
    expect(wrong.last!.refused).toContain('Tasks have no field or relation "stag"');
    expect(wrong.last!.records).toEqual([]);
    expect(absent.last!).toMatchObject({ records: [], more: false, count: { count: 0, exact: true } });
    expect(absent.last!.refused).toBeUndefined();
  });

  it("draws again on a commit: a record that enters the page is in its place", async () => {
    const shared = store(3);
    const building = probe<KindPage>();
    const counted = probe<CountRead>();
    await draw(shared as never, staff, <>
      <Kind kind="task" ask={{ where: { stage: "building" } }} into={building} />
      <Count kind="task" where={{ stage: "building" }} into={counted} />
    </>);
    expect(building.last!.records.map((one) => one.id)).toEqual(["task:0001"]);
    expect(counted.last!.count).toBe(1);
    await act(async () => {
      shared.apply({ name: "add-task", args: { id: "task:new", stage: "building" } }, { author: staff });
    });
    expect(building.last!.records.map((one) => one.id)).toEqual(["task:0001", "task:new"]);
    expect(counted.last!.count).toBe(2);
    expect(host.querySelector('[data-record="task:new"]')).not.toBeNull();
  });
});

describe("what a seat that sees less is answered", () => {
  it("counts and pages only what the seat sees, and a kind kept from it is none, as one that does not exist", async () => {
    const tasks = probe<KindPage>();
    const all = probe<CountRead>();
    const building = probe<CountRead>();
    const memos = probe<CountRead>();
    const memoPage = probe<KindPage>();
    const absent = probe<CountRead>();
    await draw(store(450) as never, guest, <>
      <Kind kind="task" into={tasks} />
      <Count kind="task" into={all} />
      <Count kind="task" where={{ stage: "building" }} into={building} />
      <Count kind="memo" into={memos} />
      <Kind kind="memo" into={memoPage} />
      <Count kind="nothing" into={absent} />
    </>);
    // 450 tasks, a third of them shipped: the guest is counted and handed those alone.
    expect(all.last!).toMatchObject({ count: 150, exact: true, loading: false });
    expect(tasks.last!.count.count).toBe(150);
    expect(tasks.last!.records).toHaveLength(150);
    expect(tasks.last!.records.every((one) => (one as { stage?: string }).stage === "shipped")).toBe(true);
    expect(tasks.last!.more).toBe(false);
    expect(building.last!.count).toBe(0);
    expect(memos.last!).toMatchObject({ count: 0, exact: true });
    expect(memoPage.last!.records).toEqual([]);
    expect({ ...memos.last!, asOf: 0 }).toEqual({ ...absent.last!, asOf: 0 });
  });

  it("reads one record as the seat is served it, and none alike for a record it may not see and one that does not exist", async () => {
    const seen = probe<RecordRead>();
    const hidden = probe<RecordRead>();
    const absent = probe<RecordRead>();
    await draw(store(6) as never, guest, <>
      <One id="task:0002" into={seen} />
      <One id="memo:1" into={hidden} />
      <One id="memo:none" into={absent} />
    </>);
    expect(seen.last!.record).toMatchObject({ id: "task:0002", stage: "shipped" });
    expect(hidden.last!).toEqual({ record: undefined, loading: false });
    expect(absent.last!).toEqual(hidden.last!);
  });
});

describe("a source a host hands", () => {
  it("is what the reads read, in place of the provider's store", async () => {
    const opened: unknown[] = [];
    const source: WindowSource = {
      open(ask) {
        opened.push(ask);
        const state = { items: [{ id: "far:1", kind: "task", label: "From the window" }], count: { count: 9, exact: false, asOf: 4 }, more: true, loading: true, asOf: 4 } as const;
        return { state: () => state, subscribe: () => () => undefined, more: () => undefined, close: () => undefined };
      },
    };
    const page = probe<KindPage>();
    await draw(store(3) as never, staff, <WindowSourceContext.Provider value={source}><Kind kind="task" ask={{ where: { stage: "idea" }, page: 50 }} into={page} /></WindowSourceContext.Provider>);
    expect(opened).toEqual([{ window: "list", kind: "task", where: { stage: "idea" }, limit: 50 }]);
    expect(page.last!).toMatchObject({ records: [{ id: "far:1" }], loading: true, more: true, count: { count: 9, exact: false } });
  });
});

describe("the windows over a store", () => {
  it("reads a change made between a draw and its subscription, and hands the same object while nothing it holds changed", () => {
    const shared = store(3);
    const handle = storeWindows(shared.seenBy(staff) as never, staff).open({ window: "list", kind: "task", where: { stage: "building" }, limit: 50 });
    const drawn = handle.state();
    shared.apply({ name: "add-task", args: { id: "task:between", stage: "building" } }, { author: staff });
    const stop = handle.subscribe(() => undefined);
    expect(handle.state().items.map((one) => one.id)).toEqual(["task:0001", "task:between"]);
    const held = handle.state();
    shared.apply({ name: "add-task", args: { id: "task:idea", stage: "idea" } }, { author: staff });
    expect(handle.state()).toBe(held);
    expect(drawn).not.toBe(held);
    stop();
  });

  it("refuses a list of more than 200 values for one key", () => {
    const handle = storeWindows(store(3).seenBy(staff) as never, staff).open({ window: "list", kind: "task", where: { stage: Array.from({ length: 201 }, () => "idea") as never }, limit: 50 });
    expect(handle.state().refused).toContain("at most 200");
  });
});

