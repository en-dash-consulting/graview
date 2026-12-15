import { createHmac } from "node:crypto";
import type { ServerResponse } from "node:http";
import { afterEach, describe, expect, it } from "vitest";
import { GraviewTrigger } from "../nodes/GraviewTrigger/GraviewTrigger.node";
import { admit, matches, signatureHolds, type DeliveryMemory } from "../nodes/Graview/shared/deliveries";
import { apiBaseOf, sayRefusal } from "../nodes/Graview/shared/host";
import { hookContext, listen, webhookContext, type FakeNode } from "./fake-n8n";

/**
 * THE GRAVIEW TRIGGER (Graview HQ feature:f-n8n-node). It makes its own
 * webhook on the host when its workflow is turned on and removes it when
 * the workflow is turned off (n8n's checkExists / create / delete); it
 * starts the workflow only for a delivery signed with the secret the host
 * showed it once, once however often the host sends it, never for a change
 * older than one it already took, and only for what the person chose.
 */

interface Made {
  readonly id: string;
  readonly url: string;
  readonly events: readonly string[];
  readonly app: string;
}

/** A Graview host as the hooks API describes it, holding hooks in memory, and answering with a refusal when told to. */
async function fakeHost(refuse?: { status: number; error: string }) {
  const hooks = new Map<string, Made>();
  const asked: { method: string; path: string; authorization?: string }[] = [];
  let n = 0;
  const reply = (response: ServerResponse, status: number, body?: unknown) => {
    response.writeHead(status, { "content-type": "application/json" });
    response.end(body === undefined ? "" : JSON.stringify(body));
  };
  const host = await listen((request, body, response) => {
    const path = new URL(request.url ?? "/", "http://host").pathname;
    asked.push({ method: request.method ?? "GET", path, ...(request.headers.authorization ? { authorization: request.headers.authorization } : {}) });
    if (path === "/api/hooks" && request.method === "POST") {
      if (refuse) return reply(response, refuse.status, { error: refuse.error, said: "Refused." });
      const asked = JSON.parse(body) as { app: string; url: string; events: string[] };
      const hook = { id: `whk_${++n}`, url: asked.url, events: asked.events, app: asked.app };
      hooks.set(hook.id, hook);
      return reply(response, 201, { ...hook, secret: `whsec_secret_${n}`, enabled: true });
    }
    const one = /^\/api\/hooks\/(.+)$/.exec(path);
    if (one) {
      const hook = hooks.get(decodeURIComponent(one[1]!));
      if (!hook) return reply(response, 404, { error: "not_found", said: "No such hook." });
      if (request.method === "DELETE") {
        hooks.delete(hook.id);
        return reply(response, 204);
      }
      return reply(response, 200, hook);
    }
    return reply(response, 404, { error: "not_found", said: "Nothing here." });
  });
  return { ...host, hooks, asked };
}

let closing: (() => Promise<void>)[] = [];
afterEach(async () => {
  for (const close of closing) await close();
  closing = [];
});

const nodeOn = (host: string, parameters: Record<string, unknown> = {}): FakeNode => ({
  parameters: { authentication: "accessToken", app: { mode: "list", value: "chores" }, event: "message", ...parameters },
  credential: { type: "graviewApi", values: { host, token: "the-key", seat: "nora", roles: "keeper" } },
  staticData: {},
  webhookUrl: "http://127.0.0.1:5678/webhook/abc/webhook",
});

const signed = (secret: string, body: unknown, at = Math.floor(Date.now() / 1000)) => {
  const raw = JSON.stringify(body);
  return { raw, signature: `t=${at},v1=${createHmac("sha256", secret).update(`${at}.${raw}`).digest("hex")}` };
};

describe("the trigger's webhook", () => {
  it("is made on activation for the events its choice asks, with its id and secret kept, and removed on deactivation", async () => {
    const host = await fakeHost();
    closing.push(host.close);
    const trigger = new GraviewTrigger();
    const node = nodeOn(host.url, { event: "fieldReaches", kind: "task", field: "status", value: "done" });
    const methods = trigger.webhookMethods.default;

    expect(await methods.checkExists.call(hookContext(node))).toBe(false);
    expect(await methods.create.call(hookContext(node))).toBe(true);
    expect([...host.hooks.values()]).toEqual([{ id: "whk_1", url: node.webhookUrl, events: ["record.created", "record.changed"], app: "chores" }]);
    expect(node.staticData).toMatchObject({ webhookId: "whk_1", secret: "whsec_secret_1" });
    expect(host.asked.at(-1)?.authorization).toBe("Bearer the-key");
    expect(await methods.checkExists.call(hookContext(node))).toBe(true);

    expect(await methods.delete.call(hookContext(node))).toBe(true);
    expect(host.hooks.size).toBe(0);
    expect(node.staticData["webhookId"]).toBeUndefined();
    expect(node.staticData["secret"]).toBeUndefined();
  });

  it("is made again when the host lost it, or when the workflow's address or events changed, and removing one already gone is done", async () => {
    const host = await fakeHost();
    closing.push(host.close);
    const methods = new GraviewTrigger().webhookMethods.default;
    const node = nodeOn(host.url);
    await methods.create.call(hookContext(node));
    host.hooks.clear();
    expect(await methods.checkExists.call(hookContext(node))).toBe(false);
    expect(node.staticData["webhookId"]).toBeUndefined();

    await methods.create.call(hookContext(node));
    node.parameters["event"] = "recordChanged";
    expect(await methods.checkExists.call(hookContext(node))).toBe(false);

    host.hooks.clear();
    expect(await methods.delete.call(hookContext(node))).toBe(true);
  });

  it("says what to do when the host holds the app to ten hooks, or the connection may not make webhooks", async () => {
    for (const [refusal, words] of [
      [{ status: 409, error: "too_many_here" }, /Turn off another workflow that listens to this app/],
      [{ status: 403, error: "insufficient_scope" }, /Reconnect the Graview credential/],
    ] as const) {
      const host = await fakeHost(refusal);
      closing.push(host.close);
      const failed = await new GraviewTrigger().webhookMethods.default.create.call(hookContext(nodeOn(host.url))).catch((error: unknown) => error as { message: string; description: string; httpCode: string });
      expect(failed).toMatchObject({ httpCode: String(refusal.status) });
      expect((failed as { description: string }).description).toMatch(words);
    }
    expect(sayRefusal(409, { error: "too_many_here" }, "x").message).toMatch(/10/);
    expect(sayRefusal(403, { error: "insufficient_scope" }, "x").message).toBe("This Graview connection may not make webhooks");
  });
});

describe("a delivery", () => {
  const message = { type: "message.created", id: "whd_1", createdAt: "2026-12-15T10:00:01.000Z", message: { id: "msg_1", room: "household", body: "Dinner at 7", at: "2026-12-15T10:00:00.000Z" } };

  it("starts the workflow when it carries the secret's signature, and nothing when the signature is wrong or old", async () => {
    const trigger = new GraviewTrigger();
    const node = nodeOn("http://127.0.0.1:9");
    node.staticData["secret"] = "whsec_s";
    const good = signed("whsec_s", message);
    const started = await trigger.webhook.call(webhookContext(node, { headers: { "graview-signature": good.signature, "graview-delivery": "whd_1" }, raw: good.raw }).context);
    expect(started.workflowData?.[0]?.map((item) => item.json)).toEqual([message]);

    const forged = signed("whsec_other", { ...message, id: "whd_2" });
    const refused = webhookContext(node, { headers: { "graview-signature": forged.signature, "graview-delivery": "whd_2" }, raw: forged.raw });
    expect((await trigger.webhook.call(refused.context)).workflowData).toBeUndefined();
    expect(refused.status()).toBe(401);

    const old = signed("whsec_s", { ...message, id: "whd_3" }, Math.floor(Date.now() / 1000) - 600);
    expect((await trigger.webhook.call(webhookContext(node, { headers: { "graview-signature": old.signature, "graview-delivery": "whd_3" }, raw: old.raw }).context)).workflowData).toBeUndefined();
  });

  it("starts the workflow once however often the host sends it again under the same Graview-Delivery", async () => {
    const trigger = new GraviewTrigger();
    const node = nodeOn("http://127.0.0.1:9");
    node.staticData["secret"] = "whsec_s";
    const runs: unknown[] = [];
    for (let attempt = 0; attempt < 3; attempt += 1) {
      const { raw, signature } = signed("whsec_s", message);
      const answer = await trigger.webhook.call(webhookContext(node, { headers: { "graview-signature": signature, "graview-delivery": "whd_1" }, raw }).context);
      if (answer.workflowData) runs.push(answer.workflowData);
    }
    expect(runs).toHaveLength(1);
  });

  it("is dropped when it is a change to a record older than one already taken, and taken when it is newer", () => {
    const memory: DeliveryMemory = {};
    const change = (id: string, at: string) => ({ type: "record.changed", id, at, record: { id: "task:milk", kind: "task", fields: {} } });
    expect(admit(memory, "whd_b", change("whd_b", "2026-12-15T10:00:02.000Z"))).toBe("new");
    expect(admit(memory, "whd_a", change("whd_a", "2026-12-15T10:00:01.000Z"))).toBe("stale");
    expect(admit(memory, "whd_c", change("whd_c", "2026-12-15T10:00:03.000Z"))).toBe("new");
    expect(admit(memory, "whd_c", change("whd_c", "2026-12-15T10:00:03.000Z"))).toBe("repeat");
  });

  it("fires on a field reaching a value when the field comes to hold it, and not when it already held it or another field changed", () => {
    const choice = { event: "fieldReaches", kind: "task", field: "status", value: "done" } as const;
    const record = (status: string, kind = "task") => ({ id: "t", kind, fields: { status } });
    expect(matches(choice, { type: "record.changed", record: record("done"), changed: ["status"], before: { status: "open" } })).toBe(true);
    expect(matches(choice, { type: "record.changed", record: record("done"), changed: ["label"], before: { label: "a" } })).toBe(false);
    expect(matches(choice, { type: "record.changed", record: record("open"), changed: ["status"], before: { status: "done" } })).toBe(false);
    expect(matches(choice, { type: "record.changed", record: record("done", "note"), changed: ["status"], before: { status: "open" } })).toBe(false);
    expect(matches(choice, { type: "record.created", record: record("done") })).toBe(true);
    expect(matches({ event: "fieldReaches", kind: "task", field: "done", value: "true" }, { type: "record.changed", record: { id: "t", kind: "task", fields: { done: true } }, changed: ["done"], before: { done: false } })).toBe(true);
    expect(matches({ event: "message", room: "household" }, { type: "message.created", message: { room: "elsewhere" } })).toBe(false);
  });

  it("is checked over the raw bytes, as the hooks API signs them", () => {
    const { raw, signature } = signed("whsec_s", { a: 1 });
    expect(signatureHolds("whsec_s", signature, Buffer.from(raw))).toBe(true);
    expect(signatureHolds("whsec_s", signature, `${raw} `)).toBe(false);
    expect(signatureHolds("whsec_s", undefined, raw)).toBe(false);
  });
});

describe("where a credential's host answers", () => {
  it("is the address a token names, and Graview Cloud's issuer for its sign-in", () => {
    expect(apiBaseOf("graviewApi", { host: "http://127.0.0.1:5196/" })).toBe("http://127.0.0.1:5196");
    expect(apiBaseOf("graviewOAuth2Api", { serverUrl: "https://graview.cloud" })).toBe("https://graview.cloud");
    expect(apiBaseOf("graviewOAuth2Api", { serverUrl: "https://mcp.staging.graview.cloud/mcp" })).toBe("https://staging.graview.cloud");
  });
});
