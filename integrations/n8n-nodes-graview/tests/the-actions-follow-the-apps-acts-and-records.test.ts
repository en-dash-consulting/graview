import type { ServerResponse } from "node:http";
import { afterEach, describe, expect, it } from "vitest";
import { Graview } from "../nodes/Graview/Graview.node";
import { argumentsOf, mapperFieldsOf, type HostAct } from "../nodes/Graview/shared/arguments";
import { executeContext, listen, loadOptionsContext, type FakeNode } from "./fake-n8n";

/**
 * THE GRAVIEW NODE'S ACTIONS (Graview HQ feature:f-n8n-node). Its fields
 * follow the app: the acts it may run come from the host as options, and
 * the chosen act's arguments as the resource mapper's fields, from the
 * act's JSON Schema. It finds records a page at a time, runs an act with
 * what a person filled in read back as the act takes it, and posts a
 * message — each as the credential's seat, and a refusal said in words.
 */

const ACTS: HostAct[] = [
  {
    name: "add-task",
    title: "Add a task",
    description: "Put something new on a list.",
    schema: { type: "object", properties: { listId: { type: "string", description: "A list" }, label: { type: "string" }, estimate: { type: "number" }, urgent: { type: "boolean" }, tags: { type: "array", items: { type: "string" } }, size: { type: "string", enum: ["s", "m", "l"] } }, required: ["listId", "label"] },
  },
  { name: "post-message", title: "Post a message", schema: { type: "object", properties: { room: { type: "string", enum: ["household"] }, body: { type: "string" } }, required: ["room"] } },
];
const RECORDS = Array.from({ length: 5 }, (_, n) => ({ id: `task:${n}`, kind: "task", label: `Task ${n}`, fields: { label: `Task ${n}`, status: "open" } }));

async function fakeHost() {
  const asked: { method: string; path: string; query: Record<string, string>; body: unknown }[] = [];
  const reply = (response: ServerResponse, status: number, body: unknown): void => void response.writeHead(status, { "content-type": "application/json" }).end(JSON.stringify(body));
  const host = await listen((request, body, response) => {
    const url = new URL(request.url ?? "/", "http://host");
    asked.push({ method: request.method ?? "GET", path: url.pathname, query: Object.fromEntries(url.searchParams), body: body ? JSON.parse(body) : undefined });
    if (url.pathname === "/api/apps") return reply(response, 200, { apps: [{ id: "chores", name: "Chores", url: "http://host" }] });
    if (url.pathname === "/api/apps/chores/acts") return reply(response, 200, { acts: ACTS });
    if (url.pathname === "/api/apps/chores/records") {
      const limit = Number(url.searchParams.get("limit") ?? 25);
      const offset = Number(url.searchParams.get("offset") ?? 0);
      const page = RECORDS.slice(offset, offset + limit);
      return reply(response, 200, { records: page, total: RECORDS.length, ...(offset + limit < RECORDS.length ? { next: offset + limit } : {}) });
    }
    const act = /^\/api\/apps\/chores\/acts\/(.+)$/.exec(url.pathname);
    if (act && request.method === "POST") {
      if (act[1] === "drop-everything") return reply(response, 409, { error: "forbidden", said: "Only the keeper may drop everything." });
      return reply(response, 200, { ok: true, act: act[1], batch: "b1", records: [{ id: "task:new", kind: "task", label: "New", fields: {} }] });
    }
    return reply(response, 404, { error: "not_found", said: "Nothing here." });
  });
  return { ...host, asked };
}

let closing: (() => Promise<void>)[] = [];
afterEach(async () => {
  for (const close of closing) await close();
  closing = [];
});

const nodeOn = (host: string, parameters: Record<string, unknown>): FakeNode => ({
  parameters: { authentication: "accessToken", app: { mode: "list", value: "chores" }, ...parameters },
  credential: { type: "graviewApi", values: { host, token: "the-key", seat: "nora", roles: "keeper" } },
  staticData: {},
});

describe("the node's fields", () => {
  it("offer the apps the host lists, the acts the seat may run, and the rooms it may post in", async () => {
    const host = await fakeHost();
    closing.push(host.close);
    const graview = new Graview();
    const context = loadOptionsContext(nodeOn(host.url, {}));
    expect(await graview.methods.listSearch.searchApps.call(context)).toEqual({ results: [{ name: "Chores", value: "chores", url: "http://host" }] });
    expect((await graview.methods.loadOptions.getActs.call(context)).map((option) => option.value)).toEqual(["add-task", "post-message"]);
    expect(await graview.methods.loadOptions.getRooms.call(context)).toEqual([{ name: "household", value: "household" }]);
  });

  it("make the chosen act's arguments the resource mapper's fields, typed and required as its schema says", async () => {
    const host = await fakeHost();
    closing.push(host.close);
    const mapped = await new Graview().methods.resourceMapping.getActArguments.call(loadOptionsContext(nodeOn(host.url, { act: "add-task" })));
    expect(mapped.fields.map((field) => [field.id, field.displayName, field.type, field.required])).toEqual([
      ["listId", "List id", "string", true],
      ["label", "Label", "string", true],
      ["estimate", "Estimate", "number", false],
      ["urgent", "Urgent", "boolean", false],
      ["tags", "Tags", "array", false],
      ["size", "Size", "options", false],
    ]);
    expect(mapped.fields.find((field) => field.id === "size")?.options?.map((option) => option.value)).toEqual(["s", "m", "l"]);
  });

  it("read back what a person filled in as the act takes it: blanks left out, numbers, booleans and lists typed", () => {
    expect(argumentsOf({ listId: "today", label: "Van", estimate: "3", urgent: "true", tags: '["a"]', size: "", due: null }, ACTS[0]!.schema)).toEqual({ listId: "today", label: "Van", estimate: 3, urgent: true, tags: ["a"] });
    expect(mapperFieldsOf(undefined)).toEqual([]);
  });
});

describe("the node's operations", () => {
  it("find records a page at a time, up to the limit, by kind, words and exact values", async () => {
    const host = await fakeHost();
    closing.push(host.close);
    const node = nodeOn(host.url, { resource: "record", operation: "getAll", kind: "task", text: "van", returnAll: false, limit: 3, options: { where: '{"status":"open"}' } });
    const [items] = await new Graview().execute.call(executeContext(node));
    expect(items!.map((item) => item.json["id"])).toEqual(["task:0", "task:1", "task:2"]);
    expect(host.asked.filter((one) => one.path.endsWith("/records")).map((one) => one.query)).toEqual([{ kind: "task", text: "van", where: '{"status":"open"}', limit: "3", offset: "0" }]);

    node.parameters["returnAll"] = true;
    const [all] = await new Graview().execute.call(executeContext(node));
    expect(all).toHaveLength(5);
  });

  it("run an act with its arguments typed by its schema, and say a refusal in the host's words", async () => {
    const host = await fakeHost();
    closing.push(host.close);
    const node = nodeOn(host.url, { resource: "act", operation: "run", act: "add-task", arguments: { mappingMode: "defineBelow", value: { listId: "today", label: "Book the van", estimate: "2" } } });
    const [items] = await new Graview().execute.call(executeContext(node));
    expect(items![0]!.json).toMatchObject({ ok: true, act: "add-task" });
    expect(host.asked.find((one) => one.method === "POST")).toMatchObject({ path: "/api/apps/chores/acts/add-task", body: { args: { listId: "today", label: "Book the van", estimate: 2 } } });

    node.parameters["act"] = "drop-everything";
    const failed = await new Graview().execute.call(executeContext(node)).catch((error: unknown) => error as { message: string; description: string });
    expect(failed).toMatchObject({ message: "Graview refused to run drop-everything", description: "Only the keeper may drop everything." });
  });

  it("post a message in a room, on a record when one is named", async () => {
    const host = await fakeHost();
    closing.push(host.close);
    const node = nodeOn(host.url, { resource: "message", operation: "post", room: "household", body: "Dinner at 7", messageOptions: { about: "task:0" } });
    await new Graview().execute.call(executeContext(node));
    expect(host.asked.find((one) => one.method === "POST")).toMatchObject({ path: "/api/apps/chores/acts/post-message", body: { args: { room: "household", body: "Dinner at 7", about: "task:0" } } });
  });
});
