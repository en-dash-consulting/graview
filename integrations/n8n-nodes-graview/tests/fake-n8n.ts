import { createServer, type IncomingMessage, type Server, type ServerResponse } from "node:http";
import type { IExecuteFunctions, IHookFunctions, IWebhookFunctions } from "n8n-workflow";

/**
 * N8N, AS FAR AS THE NODES SEE IT: the few functions a node calls on `this`
 * — its parameters, its credential, an authenticated request, the
 * workflow's static data, its webhook address and the request a webhook
 * receives — so the nodes run in a test without an n8n. A request is sent
 * as n8n's generic authentication sends it: the token as a bearer, the seat
 * and roles as headers.
 */

export interface Credential {
  readonly type: "graviewApi" | "graviewOAuth2Api";
  readonly values: Record<string, unknown>;
}

export interface FakeNode {
  readonly parameters: Record<string, unknown>;
  readonly credential: Credential;
  /** The workflow's static data for this node, kept across calls as n8n keeps it. */
  readonly staticData: Record<string, unknown>;
  webhookUrl?: string;
}

/** Sends a request as n8n's `httpRequestWithAuthentication` does, with `returnFullResponse` and `ignoreHttpStatusErrors`. */
async function authenticatedRequest(credential: Credential, options: { method?: string; url: string; body?: unknown; qs?: Record<string, unknown> }): Promise<{ statusCode: number; body: unknown }> {
  const url = new URL(options.url);
  for (const [key, value] of Object.entries(options.qs ?? {})) url.searchParams.set(key, String(value));
  const headers: Record<string, string> = { accept: "application/json" };
  if (credential.type === "graviewApi") {
    headers["authorization"] = `Bearer ${String(credential.values["token"] ?? "")}`;
    headers["x-graview-seat"] = String(credential.values["seat"] ?? "");
    headers["x-graview-roles"] = String(credential.values["roles"] ?? "");
  } else {
    headers["authorization"] = `Bearer ${String((credential.values["oauthTokenData"] as { access_token?: string } | undefined)?.access_token ?? "")}`;
  }
  if (options.body !== undefined) headers["content-type"] = "application/json";
  const response = await fetch(url, { method: options.method ?? "GET", headers, ...(options.body !== undefined ? { body: JSON.stringify(options.body) } : {}) });
  const text = await response.text();
  let body: unknown = text;
  try {
    body = text.length > 0 ? JSON.parse(text) : "";
  } catch {
    // A body that is not JSON is handed back as text, as n8n does.
  }
  return { statusCode: response.status, body };
}

function parameterOf(node: FakeNode, name: string, fallback: unknown, options?: { extractValue?: boolean }): unknown {
  const value = name in node.parameters ? node.parameters[name] : fallback;
  if (options?.extractValue && value && typeof value === "object" && "value" in (value as object)) return (value as { value: unknown }).value;
  return value;
}

const common = (node: FakeNode) => ({
  getNode: () => ({ id: "node", name: "Graview", type: "n8n-nodes-graview.graview", typeVersion: 1, position: [0, 0] as [number, number], parameters: {} }),
  getCredentials: async (type: string) => {
    if (type !== node.credential.type) throw new Error(`This node holds a ${node.credential.type}, not a ${type}.`);
    return node.credential.values;
  },
  getWorkflowStaticData: () => node.staticData,
  getNodeWebhookUrl: () => node.webhookUrl,
  helpers: {
    httpRequestWithAuthentication: (_type: string, options: { method?: string; url: string; body?: unknown; qs?: Record<string, unknown> }) => authenticatedRequest(node.credential, options),
    returnJsonArray: (items: unknown[]) => items.map((json) => ({ json })),
  },
});

/** The `this` of a webhook method (checkExists, create, delete). */
export function hookContext(node: FakeNode): IHookFunctions {
  return { ...common(node), getNodeParameter: (name: string, fallback?: unknown, options?: { extractValue?: boolean }) => parameterOf(node, name, fallback, options) } as unknown as IHookFunctions;
}

/** The `this` of a load-options or list-search method. */
export function loadOptionsContext(node: FakeNode) {
  return { ...common(node), getNodeParameter: (name: string, fallback?: unknown, options?: { extractValue?: boolean }) => parameterOf(node, name, fallback, options) } as never;
}

/** The `this` of `execute`, over items each with parameters of their own, or the node's. */
export function executeContext(node: FakeNode, items = 1): IExecuteFunctions {
  return {
    ...common(node),
    getInputData: () => Array.from({ length: items }, () => ({ json: {} })),
    getNodeParameter: (name: string, _index: number, fallback?: unknown, options?: { extractValue?: boolean }) => parameterOf(node, name, fallback, options),
    continueOnFail: () => false,
  } as unknown as IExecuteFunctions;
}

/** What a webhook call answered: the workflow data it started, or its plain answer, and any status it set itself. */
export interface WebhookCall {
  readonly context: IWebhookFunctions;
  readonly status: () => number | undefined;
}

/** The `this` of `webhook()`, for a delivery as n8n hands it over: headers, the raw bytes, and the body parsed. */
export function webhookContext(node: FakeNode, delivery: { readonly headers: Record<string, string>; readonly raw: string }): WebhookCall {
  let status: number | undefined;
  const response = {
    status(code: number) {
      status = code;
      return response;
    },
    json() {
      return response;
    },
  };
  const context = {
    ...common(node),
    getNodeParameter: (name: string, fallback?: unknown, options?: { extractValue?: boolean }) => parameterOf(node, name, fallback, options),
    getHeaderData: () => Object.fromEntries(Object.entries(delivery.headers).map(([key, value]) => [key.toLowerCase(), value])),
    getBodyData: () => JSON.parse(delivery.raw) as Record<string, unknown>,
    getRequestObject: () => ({ rawBody: Buffer.from(delivery.raw) }),
    getResponseObject: () => response,
  } as unknown as IWebhookFunctions;
  return { context, status: () => status };
}

/** A web server for a test, on a free port of this machine. */
export async function listen(handle: (request: IncomingMessage, body: string, response: ServerResponse) => void | Promise<void>): Promise<{ readonly url: string; readonly server: Server; close(): Promise<void> }> {
  const server = createServer((request, response) => {
    let body = "";
    request.on("data", (chunk) => (body += chunk));
    request.on("end", () => void Promise.resolve(handle(request, body, response)).catch((error: unknown) => response.writeHead(500).end(String(error))));
  });
  await new Promise<void>((ready) => server.listen(0, "127.0.0.1", ready));
  const { port } = server.address() as { port: number };
  return { url: `http://127.0.0.1:${port}`, server, close: () => new Promise<void>((done) => server.close(() => done())) };
}
