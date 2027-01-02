/* A document in Node's own realm, before React is imported: the ports take only Node's bytes. */
import "../support/a-dom.js";
import { useCount, useKind, useRecord, WindowSourceContext, type WindowSource } from "@graview/react/windowed";
import { act, StrictMode, type ReactNode } from "react";
import { createRoot, type Root } from "react-dom/client";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { cacheWindows, NARROWED_NOT_YET, WholeReadRefused, WindowCache, windowedStore, type WindowedRemote } from "../../src/browser.js";
import { Host, keeper, ledger, PORTS, reader, TASKS, visitor } from "../support/windowed-ledger.js";

/*
 * A PAGE'S READS READ ITS WINDOW CACHE (Graview HQ
 * feature:f-page-opens-on-windows, piece 8). `useKind`, `useRecord` and
 * `useCount` drawn under `WindowSourceContext` with `cacheWindows(remote)`
 * read what `openWindowed` holds, over a real `portLiveProtocol` on the
 * memory port and the SQLite port: no provider, no store, no whole app.
 * `windowedStore(remote)` is the store such a page acts through.
 */

/** What one draw of the reads showed. */
interface Drawn {
  readonly tasks: readonly string[];
  readonly taskCount: number;
  readonly countLoading: boolean;
  readonly more: boolean;
  readonly secrets: readonly string[];
  readonly secretCount: number;
  readonly record: string | undefined;
  /** What the cache held at the moment this draw was made. */
  readonly held: readonly string[];
}

function Reads({ page, record, onDraw, onNext }: { readonly page: WindowedRemote; readonly record?: string; readonly onDraw: (drawn: Drawn) => void; readonly onNext?: (next: () => void) => void }) {
  const tasks = useKind("task", { page: 10 });
  const taskCount = useCount("task");
  const secrets = useKind("secret", { page: 10 });
  const secretCount = useCount("secret");
  const one = useRecord(record);
  onNext?.(tasks.next);
  onDraw({
    tasks: tasks.records.map((node) => (node as { id: string }).id),
    taskCount: taskCount.count,
    countLoading: taskCount.loading,
    more: tasks.more,
    secrets: secrets.records.map((node) => (node as { id: string }).id),
    secretCount: secretCount.count,
    record: (one.record as { id?: string } | undefined)?.id,
    held: page.cache.ids(),
  });
  return null;
}

const roots: Root[] = [];
const mountAt = async (children: ReactNode): Promise<Root> => {
  const host = document.createElement("div");
  document.body.append(host);
  const root = createRoot(host);
  roots.push(root);
  await act(async () => root.render(children));
  return root;
};
const under = (source: WindowSource, children: ReactNode) => <WindowSourceContext.Provider value={source}>{children}</WindowSourceContext.Provider>;

/** Runs the clock on, inside React's act, until `ready` holds. */
async function until(ready: () => boolean, most = 20_000): Promise<void> {
  for (let spent = 0; spent <= most; spent += 10) {
    if (ready()) return;
    await act(async () => {
      await vi.advanceTimersByTimeAsync(10);
    });
  }
  throw new Error("It never settled.");
}

beforeEach(() => vi.useFakeTimers({ toFake: ["setTimeout", "clearTimeout", "Date"] }));
afterEach(async () => {
  for (const root of roots.splice(0)) await act(async () => root.unmount());
  document.body.replaceChildren();
  vi.useRealTimers();
});

describe.each(PORTS)("a page's reads over its window cache, through %s", (_, makePort) => {
  it("shows three seats each only what they are served, and counts only what each sees", async () => {
    const host = new Host(ledger(makePort()));
    const seats = { kay: host.page("kay", keeper), rea: host.page("rea", reader), guest: host.page("guest", visitor) };
    const last: Record<string, Drawn> = {};
    for (const [name, page] of Object.entries(seats)) await mountAt(under(cacheWindows(page), <Reads page={page} record="secret-vault" onDraw={(drawn) => (last[name] = drawn)} />));
    const settled = (drawn: Drawn | undefined) => drawn !== undefined && drawn.tasks.length === 10 && !drawn.countLoading && drawn.taskCount > 0;
    await until(() => Object.keys(seats).every((name) => settled(last[name])) && last["kay"]!.record === "secret-vault" && last["kay"]!.secrets.length === 2);
    expect(last["kay"]).toMatchObject({ taskCount: TASKS, secretCount: 2, record: "secret-vault", more: true });
    for (const name of ["rea", "guest"]) {
      expect(last[name]).toMatchObject({ taskCount: TASKS / 2, secrets: [], secretCount: 0, record: undefined, more: true });
      // Every task drawn is one the seat is served: open, and held by its own cache alone.
      for (const id of last[name]!.tasks) expect((seats[name as "rea"].record(id) as { status?: string }).status).toBe("open");
      expect(last[name]!.held.some((id) => id.startsWith("secret-"))).toBe(false);
    }
    for (const page of Object.values(seats)) page.close();
  });

  it("lets go of a record that leaves the seat's sight in the same draw its cache lets go of it", async () => {
    const host = new Host(ledger(makePort()));
    const kay = host.page("kay", keeper);
    const rea = host.page("rea", reader);
    const draws: Drawn[] = [];
    const first = "task-0000";
    await mountAt(under(cacheWindows(rea), <Reads page={rea} record={first} onDraw={(drawn) => draws.push(drawn)} />));
    await until(() => draws.at(-1)?.record === first && draws.at(-1)!.tasks.includes(first));
    const before = draws.length;
    await act(async () => {
      void windowedStore(kay).act({ name: "close-task", args: { id: first } });
    });
    await until(() => draws.at(-1)!.record === undefined && !draws.at(-1)!.tasks.includes(first) && !rea.cache.has(first));
    // No draw ever showed a record its cache no longer held: the hook let go of it in the draw the cache did.
    for (const drawn of draws.slice(before)) {
      const shown = [...drawn.tasks, ...(drawn.record ? [drawn.record] : [])];
      expect(shown.filter((id) => !drawn.held.includes(id))).toEqual([]);
    }
    expect(draws.length).toBeGreaterThan(before);
    kay.close();
    rea.close();
  });

  it("pages a list on with more", async () => {
    const host = new Host(ledger(makePort()));
    const rea = host.page("rea", reader);
    const draws: Drawn[] = [];
    let next: (() => void) | undefined;
    await mountAt(under(cacheWindows(rea), <Reads page={rea} onDraw={(drawn) => draws.push(drawn)} onNext={(given) => (next = given)} />));
    await until(() => draws.at(-1)?.tasks.length === 10 && draws.at(-1)!.more);
    await act(async () => next!());
    await until(() => draws.at(-1)!.tasks.length === 20);
    expect(new Set(draws.at(-1)!.tasks).size).toBe(20);
    expect(draws.at(-1)!.tasks.every((id) => (rea.record(id) as { status?: string }).status === "open")).toBe(true);
    rea.close();
  });

  it("keeps one window open for each read through StrictMode's replay, and lets go of them once nothing reads them", async () => {
    const host = new Host(ledger(makePort()));
    // A window nothing reads is closed at once, so a replay that let go of one would close it and open another.
    const rea = host.page("rea", reader, { idleMs: 0 });
    // Online first, so a window let go of would be closed on the server and not only taken off the queue.
    await until(() => rea.status() === "online");
    const draws: Drawn[] = [];
    const root = await mountAt(
      <StrictMode>
        {under(cacheWindows(rea), <Reads page={rea} record="task-0002" onDraw={(drawn) => draws.push(drawn)} />)}
      </StrictMode>,
    );
    await until(() => draws.at(-1)?.tasks.length === 10 && draws.at(-1)!.record === "task-0002" && !draws.at(-1)!.countLoading);
    // A list of tasks, a list of secrets and a record: three windows, each opened once and never closed.
    expect(rea.cache.size().windows).toBe(3);
    const opened = host.received.filter((one) => one["t"] === "open");
    expect(new Set(opened.map((one) => one["wid"])).size).toBe(3);
    expect(opened).toHaveLength(3);
    expect(host.received.filter((one) => one["t"] === "close")).toEqual([]);
    await act(async () => root.unmount());
    await act(async () => {
      await vi.advanceTimersByTimeAsync(10);
    });
    expect(rea.cache.size()).toMatchObject({ windows: 0, records: 0 });
    rea.close();
  });

  it("empties every read the moment the seat changes, and never shows the seat after what was held for the seat before", async () => {
    const host = new Host(ledger(makePort()));
    const page = host.page("tab", keeper);
    const draws: Drawn[] = [];
    await mountAt(under(cacheWindows(page), <Reads page={page} record="secret-vault" onDraw={(drawn) => draws.push(drawn)} />));
    await until(() => draws.at(-1)?.secrets.length === 2 && draws.at(-1)!.secretCount === 2 && draws.at(-1)!.record === "secret-vault" && draws.at(-1)!.taskCount === TASKS);
    let resetAt: number | undefined;
    page.onReset(() => (resetAt ??= draws.length));
    // The keeper's role is taken away: the host says the seat changed.
    host.seats.set("tab", reader);
    host.protocol.rebound(host.peers);
    await until(() => resetAt !== undefined && draws.length > resetAt && !draws.at(-1)!.countLoading && draws.at(-1)!.tasks.length === 10 && draws.at(-1)!.taskCount === TASKS / 2);
    const after = draws.slice(resetAt);
    expect(after.length).toBeGreaterThan(0);
    // Every draw once the seat changed: no secret, no secret counted, no task the reader is not served, and no count the keeper was answered.
    for (const drawn of after) {
      expect(drawn.secrets).toEqual([]);
      expect(drawn.secretCount).toBe(0);
      expect(drawn.record).toBeUndefined();
      expect(drawn.taskCount === TASKS).toBe(false);
      for (const id of drawn.tasks) expect((page.record(id) as { status?: string }).status).toBe("open");
    }
    // The first draw after it holds nothing at all, until the windows answer as the seat it is now.
    expect(after[0]).toMatchObject({ tasks: [], secrets: [], record: undefined, held: [] });
    page.close();
  });

  it("refuses a whole read of the store a page on windows acts through, by name", async () => {
    const host = new Host(ledger(makePort()));
    const store = windowedStore(host.page("kay", keeper));
    expect(() => store.graph).toThrow(WholeReadRefused);
    expect(() => store.log).toThrow(WholeReadRefused);
    expect(() => store.snapshot()).toThrow(WholeReadRefused);
    expect(() => store.seenBy()).toThrow(WholeReadRefused);
    try {
      void store.graph;
    } catch (error) {
      expect((error as Error).name).toBe("WholeReadRefused");
      expect((error as Error).message).toMatch(/a piece at a time/);
    }
    store.remote.close();
  });

  it("makes an act sent again after its answer was lost once, and answers what a seat may do from the server", async () => {
    const port = makePort();
    const shared = ledger(port);
    const host = new Host(shared);
    const kay = windowedStore(host.page("kay", keeper));
    const rea = windowedStore(host.page("rea", reader));
    host.loseNextAck = true;
    let acked: { readonly made: readonly string[]; readonly batch?: string } | undefined;
    void kay.act({ name: "add-task", args: { label: "Only once" } }).then((value) => (acked = value));
    await until(() => acked !== undefined);
    expect(acked!.made).toHaveLength(1);
    expect(host.received.filter((one) => one["t"] === "call")).toHaveLength(2);
    expect(shared.countSeen(keeper, "task").count).toBe(TASKS + 1);
    // What each seat may do is the server's answer for it.
    let mays: { kay?: string; rea?: string } = {};
    void kay.may([{ act: "close-task", args: { id: "task-0000" } }]).then((answer) => (mays = { ...mays, kay: answer.answers[0]!.answer }));
    void rea.may([{ act: "close-task", args: { id: "task-0000" } }]).then((answer) => (mays = { ...mays, rea: answer.answers[0]!.answer }));
    await until(() => mays.kay !== undefined && mays.rea !== undefined);
    expect(mays).toEqual({ kay: "allowed", rea: "refused" });
    // And taken back through the server.
    let undone: readonly string[] | undefined;
    void kay.undo(acked!.batch!).then((value) => (undone = value.made));
    await until(() => undone !== undefined);
    expect(shared.countSeen(keeper, "task").count).toBe(TASKS);
    kay.remote.close();
    rea.remote.close();
  });
});

describe("a page's reads over its window cache, refused", () => {
  it("refuses a list narrowed or put in order in a sentence, and holds nothing for a record asked by no id", async () => {
    const host = new Host(ledger(PORTS[0]![1]()));
    const rea = host.page("rea", reader);
    let said: { refused?: string; records: number; record?: unknown; count?: string } | undefined;
    function Narrowed() {
      const list = useKind("task", { where: { status: "open" } });
      const ordered = useKind("task", { order: "-label" });
      const none = useRecord(null);
      said = { ...(list.refused !== undefined ? { refused: list.refused } : {}), records: list.records.length + ordered.records.length, record: none.record, ...(ordered.refused !== undefined ? { count: ordered.refused } : {}) };
      return null;
    }
    await mountAt(under(cacheWindows(rea), <Narrowed />));
    expect(said).toEqual({ refused: NARROWED_NOT_YET, records: 0, record: undefined, count: NARROWED_NOT_YET });
    expect(host.received.filter((one) => one["t"] === "open")).toEqual([]);
    rea.close();
  });

  it("never shows a count answered for the seat before a reset, even when its answer lands after it", async () => {
    const cache = new WindowCache({ open() {}, more() {}, close() {} }, { idleMs: 0 });
    const answers: ((count: number) => void)[] = [];
    const remote = {
      cache,
      open: (asked: never) => cache.open(asked),
      ask: () => new Promise((resolve) => answers.push((count) => resolve({ count: { count, exact: true, asOf: 1 } }))),
      onStatus: () => () => {},
    } as unknown as WindowedRemote;
    const handle = cacheWindows(remote).open({ window: "list", kind: "secret", limit: 0 });
    const shown: number[] = [];
    handle.subscribe(() => shown.push(handle.state().count.count));
    expect(answers).toHaveLength(1);
    // The seat changes while the first seat's count is on its way, and that answer lands after.
    cache.reset();
    expect(handle.state()).toMatchObject({ loading: true, count: { count: 0 } });
    answers[0]!(2);
    await Promise.resolve();
    await Promise.resolve();
    expect(handle.state().count.count).toBe(0);
    expect(shown).not.toContain(2);
    // Asked again as the seat it is now, and that answer is shown.
    expect(answers).toHaveLength(2);
    answers[1]!(0);
    await Promise.resolve();
    await Promise.resolve();
    expect(handle.state()).toMatchObject({ loading: false, count: { count: 0 } });
    handle.close();
  });

  it("empties every read once the page closes its connection", async () => {
    const host = new Host(ledger(PORTS[0]![1]()));
    const kay = host.page("kay", keeper);
    // Windows alone, no count: nothing but the windows' own word draws them again.
    const draws: { secrets: number; record?: string }[] = [];
    function Windows() {
      const secrets = useKind("secret");
      const vault = useRecord("secret-vault");
      draws.push({ secrets: secrets.records.length, ...(vault.record ? { record: (vault.record as { id: string }).id } : {}) });
      return null;
    }
    await mountAt(under(cacheWindows(kay), <Windows />));
    await until(() => draws.at(-1)?.secrets === 2 && draws.at(-1)!.record === "secret-vault");
    await act(async () => kay.close());
    expect(draws.at(-1)).toEqual({ secrets: 0 });
  });
});
