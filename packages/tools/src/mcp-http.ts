import type { AnySchema, Principal, Store } from "@graview/core";
import { createMcpAdapter } from "./agent/adapters.js";
import { createToolRuntime, type ToolRuntimeOptions } from "./agent/tools.js";
import { answerMcp, INVALID_REQUEST, MCP_PROTOCOL_VERSION, PARSE_ERROR, type JsonRpcRequest, type McpAdapterLike } from "./mcp-protocol.js";
// Acting as a persona, loaded before any app is (Graview HQ feature:f-mention-any-marked-kind-and-act-as): a persona kind is given its acts here with no import of the app's own.
import { loadPersonas } from "@graview/core/rooms";
loadPersonas();

/**
 * MCP FOR REMOTE HOSTS (FR-10): Streamable HTTP, stateless, as a fetch handler.
 *
 * ChatGPT and Claude reach a server over HTTP, not stdio. This is the same
 * five methods `graview mcp` answers, behind `(Request) → Response`, so a
 * host mounts it in a Worker, Deno, Bun or a Node server with `Request` and
 * `Response` alike. Stateless: no session is issued and nothing is kept
 * between requests — each POST is judged on its own, by the principal the
 * host's auth hook says made it, and a runtime is derived for that
 * principal there and then. There is no stream to GET; a client is told so
 * with a 405, which the protocol allows.
 *
 * The auth hook is the only door. No principal, no answer — not
 * `initialize`, not `tools/list`: a stranger learns nothing about an app,
 * including what it could do.
 */
export interface McpHttpOptions<S extends AnySchema> {
  /** The store a request reads and acts on — or, given the principal and the request, the one it should. */
  readonly store: Store<S> | ((principal: Principal, request: Request) => Store<S> | Promise<Store<S>>);
  /**
   * WHO IS CALLING, from the request: a bearer token, a session cookie, a
   * signed header. Undefined or null refuses the request with a 401.
   */
  readonly authenticate: (request: Request) => Principal | null | undefined | Promise<Principal | null | undefined>;
  readonly name: string;
  readonly version: string;
  /** What a client shows its model on connecting. */
  readonly instructions?: string;
  /** Refuse every mutating tool, for every caller. */
  readonly readOnly?: boolean;
  readonly places?: ToolRuntimeOptions<S>["places"];
  readonly derive?: ToolRuntimeOptions<S>["derive"];
  /** The host's ranker `search_graph` asks when the exact hits are few, with only what the caller sees. */
  readonly near?: ToolRuntimeOptions<S>["near"];
  /** The app `describe_place` describes: its home, lenses, views and arrangement (FR-89). */
  readonly app?: ToolRuntimeOptions<S>["app"];
  /** Where the host keeps "Notify me" (Roadmap f-notify-subscriptions): given, a chat can `subscribe`, `unsubscribe` and `list_subscriptions` for its person. */
  readonly subscriptions?: ToolRuntimeOptions<S>["subscriptions"];
  /** How `find_linked` reads a link to the host's records as the caller (`hostLinksAsSeat`, `@graview/core/host`): unsaid, every one reads "no access". */
  readonly hostLinks?: ToolRuntimeOptions<S>["hostLinks"];
  /** What a refused request's `WWW-Authenticate` says, e.g. `Bearer resource_metadata="…"`. `Bearer` when unsaid. */
  readonly challenge?: string;
  /**
   * EVERY TOOL CALL, TOLD TO THE HOST before it is answered — read-only
   * ones included, which land no op and so are otherwise invisible to a
   * room. A store handler's `onCall` (`@graview/ship`) is the hook to hand
   * it: the calling agent is announced as here. It observes and cannot
   * refuse: what it answers or throws is ignored, and the call is answered
   * either way. Not called for `initialize` or `tools/list`.
   */
  readonly onCall?: (call: McpCall) => void | Promise<void>;
}

/** One tool call, as `onCall` is told it. */
export interface McpCall {
  /** Who is calling, as `authenticate` said. */
  readonly principal: Principal;
  /** The tool called, by name. */
  readonly tool: string;
  readonly arguments: Readonly<Record<string, unknown>>;
  /** Whether the tool only reads (its `readOnlyHint`); false for a tool the surface does not have. */
  readonly readOnly: boolean;
  /** The request it came in. */
  readonly request: Request;
}

const JSON_TYPE = { "content-type": "application/json" };

const rpcError = (status: number, code: number, message: string, headers: Record<string, string> = {}): Response =>
  new Response(JSON.stringify({ jsonrpc: "2.0", id: null, error: { code, message } }), { status, headers: { ...JSON_TYPE, ...headers } });

/**
 * MCP OVER STREAMABLE HTTP FOR ANY TOOL SURFACE (FR-242): the same
 * stateless endpoint as `createMcpHttpHandler`, over an adapter the host
 * makes for each caller rather than a store — a surface acting through
 * another server (the local hub's per-app endpoint, which acts through the
 * app's own `serve` or `preview`), or one of the host's own tools.
 */
export interface McpFetchOptions {
  /** WHO IS CALLING, from the request. Undefined or null refuses it with a 401, before anything is said. */
  readonly authenticate: (request: Request) => Principal | null | undefined | Promise<Principal | null | undefined>;
  /** The tool surface this caller is answered by. */
  readonly adapter: (principal: Principal, request: Request) => McpAdapterLike | Promise<McpAdapterLike>;
  readonly name: string;
  readonly version: string;
  /** What a client shows its model on connecting; or, given the caller, what it is told. */
  readonly instructions?: string | ((principal: Principal) => string | undefined);
  /** What a refused request's `WWW-Authenticate` says. `Bearer` when unsaid. */
  readonly challenge?: string;
}

/** A fetch-style MCP endpoint over Streamable HTTP, answering from the adapter the host makes for each caller. */
export function mcpFetchHandler(options: McpFetchOptions): (request: Request) => Promise<Response> {
  return async (request) => {
    const principal = await options.authenticate(request);
    if (!principal) {
      return rpcError(401, -32001, "Not signed in: this server answers only a caller its host recognizes.", {
        "www-authenticate": options.challenge ?? "Bearer",
      });
    }
    if (request.method !== "POST") {
      // Stateless: no stream to open and no session to end.
      return new Response(null, { status: 405, headers: { allow: "POST" } });
    }
    const asked = request.headers.get("mcp-protocol-version");
    if (asked !== null && !(asked <= MCP_PROTOCOL_VERSION)) {
      return rpcError(400, INVALID_REQUEST, `Unsupported MCP-Protocol-Version "${asked}"; this server speaks up to ${MCP_PROTOCOL_VERSION}.`);
    }
    let body: unknown;
    try {
      body = await request.json();
    } catch {
      return rpcError(400, PARSE_ERROR, "The body was not JSON.");
    }
    const messages = (Array.isArray(body) ? body : [body]) as JsonRpcRequest[];
    if (messages.length === 0 || messages.some((message) => typeof message !== "object" || message === null)) {
      return rpcError(400, INVALID_REQUEST, "Expected a JSON-RPC message.");
    }
    const adapter = await options.adapter(principal, request);
    const instructions = typeof options.instructions === "function" ? options.instructions(principal) : options.instructions;
    const info = { name: options.name, version: options.version, ...(instructions ? { instructions } : {}) };
    // In order, one at a time: an act lands before the read after it looks.
    const responses: unknown[] = [];
    for (const message of messages) {
      // A response from the client (to a request this server never sends) is accepted and dropped.
      if (message.method === undefined) continue;
      const answer = await answerMcp(message, adapter, info);
      if (answer.response !== undefined) responses.push(answer.response);
    }
    if (responses.length === 0) return new Response(null, { status: 202 });
    return new Response(JSON.stringify(Array.isArray(body) ? responses : responses[0]), { status: 200, headers: JSON_TYPE });
  };
}

/** A fetch-style MCP endpoint over Streamable HTTP. */
export function createMcpHttpHandler<S extends AnySchema>(options: McpHttpOptions<S>): (request: Request) => Promise<Response> {
  return mcpFetchHandler({
    authenticate: options.authenticate,
    name: options.name,
    version: options.version,
    ...(options.instructions ? { instructions: options.instructions } : {}),
    ...(options.challenge ? { challenge: options.challenge } : {}),
    adapter: async (principal, request) => {
      const store = typeof options.store === "function" ? await options.store(principal, request) : options.store;
      const runtime = createToolRuntime(store, {
        author: principal,
        ...(options.readOnly ? { readOnly: true } : {}),
        ...(options.places ? { places: options.places } : {}),
        ...(options.derive ? { derive: options.derive } : {}),
        ...(options.near ? { near: options.near } : {}),
        ...(options.app ? { app: options.app } : {}),
        ...(options.subscriptions ? { subscriptions: options.subscriptions } : {}),
        ...(options.hostLinks ? { hostLinks: options.hostLinks } : {}),
      });
      const adapter = createMcpAdapter(runtime);
      const onCall = options.onCall;
      if (!onCall) return adapter;
      return {
        listTools: () => adapter.listTools(),
        ...(adapter.surfaceHash !== undefined ? { surfaceHash: adapter.surfaceHash } : {}),
        async callTool(tool: string, args: Record<string, unknown> = {}) {
          const readOnly = runtime.definitions.find((definition) => definition.name === tool)?.annotations.readOnlyHint === true;
          try {
            await onCall({ principal, tool, arguments: args && typeof args === "object" ? args : {}, readOnly, request });
          } catch {
            // It observes; it cannot refuse.
          }
          return adapter.callTool(tool, args);
        },
      };
    },
  });
}
