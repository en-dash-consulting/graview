import { readFileSync } from "node:fs";
import { basename, resolve } from "node:path";
import type { AnySchema } from "@graview/core";
import { loadApp } from "@graview/core/cli";
import type { FrameViewManifest } from "./host/manifest.js";
import { frameCheckText, frameViewCheck, frameViewCheckAlone, type FrameViewChecked } from "./frame-check.js";

/**
 * `graview view push`: A FINISHED FRAME VIEW PUT ON AN APP (HQ
 * feature:f-frame-view-delivered-whole).
 *
 * The page is sent as the file it is, with its manifest, so no model has to
 * type its HTML. It is checked first as `graview view check` checks it, and
 * nothing is sent when the check fails. The route is the host API's, which
 * Graview Cloud, `graview serve` and `graview preview` all answer:
 *
 *   POST {host}/api/apps/{app}/views     (`?check=1` keeps nothing)
 *        authorization: Bearer <token>
 *        multipart form: html (the file), manifest (its JSON)
 *
 * The token is read from `GRAVIEW_TOKEN` or stdin, never from a flag a
 * shell would keep, and is written nowhere. (The address `graview serve`
 * printed carries that run's own key, good until it stops.)
 */
export const PUSH_USAGE = `  graview view push <page.html> --app <address> --manifest <manifest.json>
                    [--declaration <app>] [--host <url>] [--token-stdin]
                    [--as <id>] [--roles a,b] [--check] [--json]
      put a frame view on an app, its home included (attach "home"): the
      page is checked as graview view check checks it, nothing is sent when
      that fails, and then the file and its manifest go to the app's host,
      which checks them again and keeps them. It says the page's size
      against the most the host takes, and where to look at it. The same
      name in the manifest replaces that view; a new one adds a view.
      --app is the app's address (https://<space>.graview.app/a/<app>), its
      id, or the address graview preview or graview serve printed;
      --declaration is the app's own declaration, where you have it, so the
      kinds, relations and roles the manifest names are judged here too
      (without it they are judged by the host, before it keeps anything);
      --host is where the host answers: GRAVIEW_HOST unless said, else
      https://graview.cloud for an app there. The token is GRAVIEW_TOKEN's,
      or read from stdin with --token-stdin; the address graview serve
      printed carries its own, and a server on this machine is sent
      GRAVIEW_TOKEN only where GRAVIEW_HOST names it. --as and --roles say
      who you are to graview serve, as the n8n node does. --check asks the
      host to check it and keep nothing.
`;

/** Where Graview Cloud's host API answers, whatever address an app there has. */
const CLOUD = "https://graview.cloud";

/** What the command reaches, apart from its words: a test hands its own. */
export interface PushWith {
  readonly fetch?: typeof fetch;
  readonly env?: Readonly<Record<string, string | undefined>>;
  readonly stdin?: () => string;
  readonly out?: (text: string) => void;
  readonly err?: (text: string) => void;
}

/** A refusal before anything is sent, or an answer that cannot be read: said, and exit 1. */
class Stop extends Error {}

const VALUED = ["--app", "--manifest", "--declaration", "--host", "--as", "--roles"] as const;
const BARE = ["--token-stdin", "--check", "--json"] as const;

/** The command's words, each flag read once and none it does not know let by: a misspelled --check must not keep the view. */
function wordsOf(argv: readonly string[]): { readonly file?: string; readonly said: ReadonlyMap<string, string> } {
  const said = new Map<string, string>();
  let file: string | undefined;
  for (let at = 0; at < argv.length; at += 1) {
    const word = argv[at]!;
    if ((BARE as readonly string[]).includes(word)) said.set(word, "");
    else if ((VALUED as readonly string[]).includes(word)) {
      const value = argv[at + 1];
      if (value === undefined || value.startsWith("--")) throw new Stop(`${word} takes a value.`);
      said.set(word, value);
      at += 1;
    } else if (word.startsWith("--")) throw new Stop(/^--token/.test(word) ? "A token is never taken as an argument, which a shell keeps: put it in GRAVIEW_TOKEN, or pipe it in with --token-stdin." : `There is no ${word.split("=")[0]}.`);
    else if (file === undefined) file = word;
    else throw new Stop("It pushes one page at a time.");
  }
  return { ...(file !== undefined ? { file } : {}), said };
}

const LOOPBACK = new Set(["127.0.0.1", "[::1]", "localhost"]);

const urlOf = (text: string): URL | undefined => {
  if (!/^https?:\/\//i.test(text)) return undefined;
  try {
    return new URL(text);
  } catch {
    return undefined;
  }
};

/** The host to ask and the app to name, from what `--app`, `--host` and `GRAVIEW_HOST` say. `app` is undefined where the address is a server's own, which serves one app. */
export function pushTarget(address: string, host: string | undefined, envHost: string | undefined): { readonly base: string; readonly app?: string; readonly key?: string } {
  const url = urlOf(address);
  const own = url && LOOPBACK.has(url.hostname) ? url.origin : undefined;
  const cloud = !url || /(^|\.)graview\.(app|cloud)$/.test(url.hostname) ? CLOUD : url.origin;
  const at = host ?? own ?? (envHost || undefined) ?? cloud;
  const base = urlOf(at);
  if (!base) throw new Stop(`The host is an http or https address, such as ${CLOUD}.`);
  // A run's key is for the server that printed it, and no other.
  const key = (base.origin === url?.origin && url.searchParams.get("graview_key")) || undefined;
  const path = `${base.origin}${base.pathname.replace(/\/+$/, "")}`;
  if (url && url.pathname === "/") {
    // Only a server's own address may leave the app out: any other host would be asked to guess which one was meant.
    if (base.origin !== url.origin || path === CLOUD) throw new Stop(`${url.origin} names no app: give its whole address, such as https://<space>.graview.app/a/<app>, or its id.`);
    return { base: path, ...(key ? { key } : {}) };
  }
  return { base: path, app: url ? `${url.origin}${url.pathname.replace(/\/+$/, "")}` : address, ...(key ? { key } : {}) };
}

const size = (bytes: number): string => (bytes < 1024 ? `${bytes} bytes` : bytes < 1024 * 1024 ? `${(bytes / 1024).toFixed(1)} KB` : `${(bytes / 1024 / 1024).toFixed(2)} MB`);

type Answer = Readonly<Record<string, unknown>>;
const text = (value: unknown): string | undefined => (typeof value === "string" && value !== "" ? value : undefined);

/** A finding as the host says it: a sentence, or an object that says one, with its fix. */
function findingSaid(finding: unknown): string {
  if (typeof finding === "string") return finding;
  const one = (finding ?? {}) as Answer;
  const message = text(one["message"]) ?? text(one["said"]) ?? text(one["says"]) ?? JSON.stringify(finding);
  const fix = text(one["fix"]);
  return fix ? `${message}\n        fix: ${fix}` : message;
}

export async function pushView(argv: readonly string[], given: PushWith = {}): Promise<number> {
  const ask = given.fetch ?? fetch;
  const env = given.env ?? process.env;
  let token: string | undefined;
  /* Whatever is printed, the token is not in it, nor a control character a host's words could carry. */
  const clean = (said: string) => {
    let plain = said;
    for (const secret of token ? [token, encodeURIComponent(token)] : []) plain = plain.replaceAll(secret, "…");
    return plain.replace(/[\u0000-\u0008\u000b-\u001f\u007f-\u009f]/g, "");
  };
  const out = (said: string) => (given.out ?? ((one: string) => void process.stdout.write(one)))(clean(said));
  const err = (said: string) => (given.err ?? ((one: string) => void process.stderr.write(one)))(clean(said));
  try {
    const { file, said } = wordsOf(argv);
    const address = said.get("--app");
    const manifestAt = said.get("--manifest");
    if (file === undefined || address === undefined || manifestAt === undefined) throw new Stop(`It needs the page, --app and --manifest.\n\n${PUSH_USAGE}`);
    if (!/\.html?$/i.test(file)) throw new Stop(`${file} is not a page: a frame view is one .html file.`);
    const html = read(file);
    let manifest: FrameViewManifest;
    try {
      manifest = JSON.parse(read(manifestAt).toString("utf8")) as FrameViewManifest;
    } catch (error) {
      if (error instanceof Stop) throw error;
      throw new Stop(`${manifestAt} is not JSON: ${error instanceof Error ? error.message : String(error)}`);
    }
    if (html.length === 0) throw new Stop(`${file} is empty.`);

    /* The same check, before anything is asked of the host. */
    const declaration = said.get("--declaration");
    const checked = declaration === undefined ? frameViewCheckAlone(manifest) : await checkedAgainst(manifest, declaration, html.toString("utf8"));
    if (checked.problems.length > 0) {
      err(`${file} was not sent: its manifest will not do.\n${frameCheckText(checked)}`);
      return 1;
    }
    if (checked.warnings.length > 0) err(frameCheckText(checked));

    const target = pushTarget(address, said.get("--host"), env["GRAVIEW_HOST"]);
    // GRAVIEW_TOKEN is for the host it came from: a server on this machine gets it only where GRAVIEW_HOST names that server.
    const at = new URL(target.base);
    const envToken = LOOPBACK.has(at.hostname) && urlOf(env["GRAVIEW_HOST"] ?? "")?.origin !== at.origin ? undefined : env["GRAVIEW_TOKEN"];
    token = (said.has("--token-stdin") ? (given.stdin ?? (() => readFileSync(0, "utf8")))() : (target.key ?? envToken ?? "")).trim() || undefined;
    if (token !== undefined && !/^[\x21-\x7e]+$/.test(token)) throw new Stop("The token is not one line of plain characters.");
    if (token !== undefined && target.base.startsWith("http:") && !LOOPBACK.has(at.hostname)) throw new Stop(`${target.base} is plain http, and a token sent there could be read on the way: use its https address.`);
    /* Why a host that refuses was sent no token, for it to be said; nothing where one was. */
    const withheld = env["GRAVIEW_TOKEN"] && envToken === undefined && !said.has("--token-stdin");
    const unsent = token !== undefined
      ? undefined
      : withheld
        ? `GRAVIEW_TOKEN was not sent to ${at.origin}, a server on this machine: give --app the whole address it printed, which carries its key, or set GRAVIEW_HOST to ${at.origin} if the token is that server's.`
        : "No token was sent: put it in GRAVIEW_TOKEN, or pipe it in with --token-stdin. For graview serve or graview preview, give --app the whole address it printed, which carries its key.";
    const roles = said.get("--roles");
    const as = said.get("--as");
    const headers = {
      accept: "application/json",
      ...(token ? { authorization: `Bearer ${token}` } : {}),
      ...(as !== undefined ? { "x-graview-seat": as } : {}),
      ...(roles !== undefined ? { "x-graview-roles": roles } : {}),
    };
    const send = async (path: string, init: RequestInit = {}): Promise<{ readonly status: number; readonly body: Answer }> => {
      let response: Response;
      try {
        // A redirect is never followed: the token is for the host that was named.
        response = await ask(`${target.base}${path}`, { ...init, headers, redirect: "manual" });
      } catch (error) {
        const cause = (error as { cause?: { message?: string } }).cause?.message;
        throw new Stop(`${target.base} did not answer: ${cause || (error instanceof Error ? error.message : String(error))}${init.body && html.length > 2 * 1024 * 1024 ? `. The page is ${size(html.length)}, and a host takes 2.00 MB unless it says otherwise` : ""}`);
      }
      if (response.status >= 300 && response.status < 400) throw new Stop(`${target.base} answers somewhere else (${response.headers.get("location") ?? response.status}): name that host with --host.`);
      const body = await response.text();
      try {
        const answer = JSON.parse(body) as unknown;
        if (typeof answer === "object" && answer !== null && !Array.isArray(answer)) return { status: response.status, body: answer as Answer };
      } catch {
        // Not the host API's answer.
      }
      throw new Stop(`${target.base} answered ${response.status}, and not as a Graview host does: say where the host is with --host.`);
    };

    /* A server's own address names no app: the one it serves is asked for. */
    let app = target.app;
    if (app === undefined) {
      const listed = await send("/api/apps");
      if (listed.status !== 200) return refused(err, file, html.length, listed, unsent);
      const apps = Array.isArray(listed.body["apps"]) ? (listed.body["apps"] as readonly { readonly id?: unknown }[]) : [];
      if (apps.length !== 1 || typeof apps[0]!.id !== "string") throw new Stop(`${target.base} serves ${apps.length} apps: name one with --app, and the host with --host.`);
      app = apps[0]!.id;
    }

    const form = new FormData();
    form.set("html", new Blob([new Uint8Array(html)], { type: "text/html" }), basename(file));
    form.set("manifest", JSON.stringify(manifest));
    const checking = said.has("--check");
    const answer = await send(`/api/apps/${encodeURIComponent(app)}/views${checking ? "?check=1" : ""}`, { method: "POST", body: form });
    const kept = answer.status === 200 && answer.body["ok"] === true;
    if (said.has("--json")) {
      out(`${JSON.stringify({ status: answer.status, ...answer.body }, null, 2)}\n`);
      return kept ? 0 : 1;
    }
    if (!kept) return refused(err, file, html.length, answer, unsent);
    const on = (answer.body["app"] ?? {}) as Answer;
    const bytes = typeof answer.body["bytes"] === "number" ? answer.body["bytes"] : html.length;
    const max = answer.body["max"];
    const of = typeof max === "number" && max > 0 ? ` of the ${size(max)} the host takes (${Math.round((bytes / max) * 100)}%)` : "";
    const where = manifest.attach === "home" ? "its home" : manifest.attach;
    const replaced = answer.body["replaced"] === true;
    out(
      `"${manifest.name}" ${checking ? (replaced ? "would replace the view of that name" : "would be added") : replaced ? "replaced the view of that name" : "was added"} on ${text(on["name"]) ?? app}, drawing ${where}: ${size(bytes)}${of}.\n` +
        (Array.isArray(answer.body["findings"]) ? (answer.body["findings"] as readonly unknown[]).map((one) => `  warn  ${findingSaid(one)}\n`).join("") : "") +
        (text(answer.body["said"]) ? `${text(answer.body["said"])}\n` : "") +
        (checking ? "Nothing was kept.\n" : text(on["url"]) ? `Look at it: ${text(on["url"])}\n` : ""),
    );
    return 0;
  } catch (error) {
    if (!(error instanceof Stop)) throw error;
    err(`graview view push: ${error.message}\n`);
    return 1;
  }
}

/** What the host refused, in its own words, with what it found and the most it takes. */
function refused(err: (said: string) => void, file: string, bytes: number, answer: { readonly status: number; readonly body: Answer }, unsent: string | undefined): 1 {
  const { body, status } = answer;
  const max = body["max"];
  err(
    `${file} was not kept (${status}): ${text(body["said"]) ?? text(body["error"]) ?? "the host did not say why"}\n` +
      (status === 413 && typeof max === "number" ? `  It is ${size(bytes)}, and the host takes ${size(max)} at most.\n` : "") +
      (Array.isArray(body["findings"]) ? (body["findings"] as readonly unknown[]).map((one) => `  ERROR ${findingSaid(one)}\n`).join("") : "") +
      (status === 401 ? `  ${unsent ?? "The token was not taken: it may have ended, or be another host's."}\n` : ""),
  );
  return 1;
}

function read(file: string): Buffer {
  try {
    return readFileSync(resolve(process.cwd(), file));
  } catch (error) {
    throw new Stop(`${file} cannot be read: ${error instanceof Error ? error.message : String(error)}`);
  }
}

/** The manifest and its page judged against the app's own declaration, as `graview view check` judges it. */
async function checkedAgainst(manifest: FrameViewManifest, declaration: string, page: string): Promise<FrameViewChecked> {
  try {
    const app = await loadApp(declaration);
    return frameViewCheck(manifest, { schema: app.schema as AnySchema, ...(app.policy ? { policy: app.policy } : {}), forms: app.forms ?? {} }, app.brand?.views?.fonts, page);
  } catch (error) {
    throw new Stop(`--declaration ${declaration}: ${error instanceof Error ? error.message : String(error)}`);
  }
}
