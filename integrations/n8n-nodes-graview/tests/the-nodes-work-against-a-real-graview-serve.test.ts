import { spawn, type ChildProcess } from "node:child_process";
import { existsSync, mkdtempSync, rmSync } from "node:fs";
import { createServer } from "node:net";
import { tmpdir } from "node:os";
import { join, resolve } from "node:path";
import { afterAll, beforeAll, describe, expect, it } from "vitest";
import type { INodeExecutionData } from "n8n-workflow";
import { Graview } from "../nodes/Graview/Graview.node";
import { GraviewTrigger } from "../nodes/GraviewTrigger/GraviewTrigger.node";
import { executeContext, hookContext, listen, webhookContext, type FakeNode } from "./fake-n8n";

/**
 * AGAINST A REAL `graview serve` (Graview HQ feature:f-n8n-node). The
 * example to-do app served from a scratch folder, the nodes run as n8n
 * would run them: two triggers make their own webhooks there, a message
 * posted and a task finished through the action node start each workflow
 * once, and turning the workflows off takes the webhooks away.
 */
const repo = resolve(import.meta.dirname, "../../..");
const cli = join(repo, "packages/graview/dist/cli.js");
const entry = join(repo, "apps/todo/dist/domain/app.js");
const seed = join(repo, "apps/todo/src/data/example.json");
const KEY = "an-n8n-test-key-for-this-run-only";

const freePort = () =>
  new Promise<number>((found) => {
    const probe = createServer();
    probe.listen(0, "127.0.0.1", () => {
      const { port } = probe.address() as { port: number };
      probe.close(() => found(port));
    });
  });

let serve: ChildProcess | undefined;
let host = "";
let data = "";
const started: Record<string, INodeExecutionData[][]> = {};
let receiver: Awaited<ReturnType<typeof listen>> | undefined;
const triggers: Record<string, FakeNode> = {};

const until = async (holds: () => boolean, ms = 5000) => {
  const end = Date.now() + ms;
  while (!holds() && Date.now() < end) await new Promise((settle) => setTimeout(settle, 25));
};

const credential = () => ({ type: "graviewApi" as const, values: { host, token: KEY, seat: "n8n", roles: "keeper" } });

beforeAll(async () => {
  if (!existsSync(cli) || !existsSync(entry)) throw new Error("Build the framework and the example app first: pnpm build.");
  data = mkdtempSync(join(tmpdir(), "graview-n8n-"));
  const port = await freePort();
  serve = spawn(process.execPath, [cli, "serve", entry, "--data", data, "--seed", seed, "--port", String(port), "--no-sync"], { env: { ...process.env, GRAVIEW_SERVE_KEY: KEY }, stdio: ["ignore", "pipe", "pipe"] });
  let said = "";
  serve.stdout!.on("data", (chunk) => (said += chunk));
  serve.stderr!.on("data", (chunk) => (said += chunk));
  await until(() => /on http:\/\/\S+/.test(said), 20_000);
  const at = /on (http:\/\/\S+)/.exec(said)?.[1];
  if (!at) throw new Error(`graview serve did not start:\n${said}`);
  host = at.replace("localhost", "127.0.0.1");

  // n8n's webhook endpoint: each delivery handed to the trigger it was made for, as n8n hands it.
  receiver = await listen(async (request, raw, response) => {
    const name = (request.url ?? "/").slice(1);
    const node = triggers[name];
    if (!node) return void response.writeHead(404).end();
    const headers = Object.fromEntries(Object.entries(request.headers).map(([key, value]) => [key, String(value)]));
    const answer = await new GraviewTrigger().webhook.call(webhookContext(node, { headers, raw }).context);
    if (answer.workflowData) (started[name] ??= []).push(...answer.workflowData);
    response.writeHead(200).end("OK");
  });
}, 30_000);

afterAll(async () => {
  await receiver?.close();
  serve?.kill("SIGTERM");
  await new Promise((settle) => setTimeout(settle, 200));
  if (data) rmSync(data, { recursive: true, force: true });
});

describe("the n8n nodes against graview serve", () => {
  it("fire a trigger on a new message and on a record change, run an act, and take their webhooks away when turned off", async () => {
    const methods = new GraviewTrigger().webhookMethods.default;
    for (const [name, parameters] of [
      ["message", { event: "message", room: "household" }],
      ["changed", { event: "recordChanged", kind: "task" }],
      ["done", { event: "fieldReaches", kind: "task", field: "done", value: "true" }],
    ] as const) {
      triggers[name] = { parameters: { authentication: "accessToken", app: { mode: "id", value: "todo" }, ...parameters }, credential: credential(), staticData: {}, webhookUrl: `${receiver!.url}/${name}` };
      expect(await methods.checkExists.call(hookContext(triggers[name]!))).toBe(false);
      expect(await methods.create.call(hookContext(triggers[name]!))).toBe(true);
    }

    const graview = new Graview();
    const action = (parameters: Record<string, unknown>): FakeNode => ({ parameters: { authentication: "accessToken", app: { mode: "id", value: "todo" }, ...parameters }, credential: credential(), staticData: {} });

    // A message, posted through the action node.
    await graview.execute.call(executeContext(action({ resource: "message", operation: "post", room: "household", body: "Who has the van keys?" })));
    // A task, finished by running the app's own act with its arguments.
    const [ran] = await graview.execute.call(executeContext(action({ resource: "act", operation: "run", act: "finish", arguments: { mappingMode: "defineBelow", value: { taskId: "t-deposit" } } })));
    expect(ran![0]!.json).toMatchObject({ ok: true, act: "finish", records: [expect.objectContaining({ id: "t-deposit", fields: expect.objectContaining({ done: true }) })] });

    await until(() => (started["message"]?.length ?? 0) >= 1 && (started["changed"]?.length ?? 0) >= 1 && (started["done"]?.length ?? 0) >= 1);
    await new Promise((settle) => setTimeout(settle, 300));
    expect(started["message"]!.map((run) => run[0]!.json["message"])).toEqual([expect.objectContaining({ room: "household", body: "Who has the van keys?", author: "n8n" })]);
    expect(started["changed"]!.map((run) => run[0]!.json)).toEqual([expect.objectContaining({ type: "record.changed", record: expect.objectContaining({ id: "t-deposit" }), changed: ["done"], before: { done: false } })]);
    expect(started["done"]).toHaveLength(1);

    // Found again through the action node, as the seat reads it now.
    const [found] = await graview.execute.call(executeContext(action({ resource: "record", operation: "getAll", kind: "task", text: "deposit", returnAll: true })));
    expect(found!.map((item) => [item.json["id"], (item.json["fields"] as { done?: boolean }).done])).toEqual([["t-deposit", true]]);

    for (const node of Object.values(triggers)) expect(await methods.delete.call(hookContext(node))).toBe(true);
    const left = (await (await fetch(`${host}/api/hooks`, { headers: { authorization: `Bearer ${KEY}`, "x-graview-seat": "n8n", "x-graview-roles": "keeper" } })).json()) as { hooks: unknown[] };
    expect(left.hooks).toEqual([]);
  }, 30_000);
});
