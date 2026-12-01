import { spawn } from "node:child_process";
import { mkdirSync, openSync, readFileSync } from "node:fs";
import { dirname, isAbsolute, resolve } from "node:path";
import { fileURLToPath } from "node:url";
import { localHub, provenHub } from "@graview/ship";
import { HUB_KEY_PARAM, hubKey, hubKeyFile } from "@graview/ship/dev";
import { parseAddress } from "./address.js";
import { listApps, sayApp } from "./apps.js";
import { HUB_PORT, hubFiles } from "./home.js";
import { registerFolder, unregister, useFolder } from "./register.js";
import { readRegistry } from "./registry.js";
import type { FolderLook } from "./runtime/manage.js";
import { scanForApps } from "./scan.js";

/**
 * `graview hub` — the local hub (FR-242, experimental).
 *
 * One process on this machine that knows the apps a person registered
 * with it, opens each at its address and gives an agent each app's own
 * tools. Registering is explicit: by `add`, or by "Register with local hub"
 * in an app's own page. `add`, `remove`, `use` and `list` work with no hub
 * running; they edit the registry, which a running hub reads.
 */
export const HUB_USAGE = `  graview hub start [--port <n>]
      Starts the local hub: one process on 127.0.0.1 (port ${HUB_PORT} unless
      told) that opens each registered app at /@<space>/<app>/ and gives an
      agent each app's own tools at /@<space>/<app>/mcp, acting under that
      app's own rules and what its seat may see. It answers only this
      machine's user: the address it prints carries the hub's own key, kept
      in ~/.graview/hub-key, and an agent sends that key as a bearer token.
      Experimental. A second start says where the running hub is.

  graview hub stop | status | list [--json] | open [<address>]
      stop ends it. status says where it runs, its apps and the line that
      gives an agent its tools, and exits 1 when no hub runs. list says each
      registered app, whether it can be read now (and the command that
      would make it readable), and its checkouts. open prints the address
      to open in a browser (an app's, given one); it carries the key.

  graview hub add [<folder>] [--space <s>] [--same-app] [--as <id>] [--roles a,b]
  graview hub remove <address | folder>
  graview hub use <folder>
      add registers a checkout (the current folder unless named) at the
      address its declaration says. A second checkout of an address already
      here is added beside the first when the two share git history (or
      --same-app says it is a copy), and the first stays current; use makes
      another current. An app that declares no address is given
      @<space>/<project> (its package's name or its project's folder, not
      src or app; --space, else the git remote's owner or the folder the
      project sits in) and told the line to declare it. Nothing here needs the hub
      running; Graview's folder is ~/.graview, or GRAVIEW_HOME.

  graview hub scan [<folder>…] [--depth <n>] [--add] [--json]
      Finds the Graview apps in the folders named (your home folder unless
      named), six folders deep unless told, past node_modules, dot-folders,
      Library and build output, following no link. It reads each folder's
      package.json and app.json and never runs an app's code; it lists each
      app found, those not registered first, with the address it would
      land at. --add registers each one not registered, which reads and
      runs its declaration as add does. The hub's page does the same from
      "Find Graview apps on this machine".
`;

/** What the dispatcher hands: the page the hub serves an app with when nobody else does. */
export interface HubTool {
  /** `graview preview`'s built page, which the `graview` tool carries. */
  readonly preview?: string;
  /** The Graverse page, built, which the `graview` tool carries: the hub serves it at its own address. */
  readonly graverse?: string;
}

const flag = (argv: readonly string[], name: string): string | undefined => {
  const at = argv.indexOf(name);
  return at === -1 ? undefined : argv[at + 1];
};
const out = (text: string) => process.stdout.write(text);
const err = (text: string) => process.stderr.write(text);

/** The line that gives an agent the hub's tools. */
export function mcpLine(url: string, home?: string): string {
  return `claude mcp add --transport http graview ${url}/mcp --header "Authorization: Bearer $(cat ${hubKeyFile(home)})"`;
}

const positional = (argv: readonly string[]): string | undefined => {
  for (let at = 0; at < argv.length; at++) {
    const arg = argv[at]!;
    if (arg.startsWith("--")) {
      if (!["--same-app", "--json", "--add"].includes(arg)) at++;
      continue;
    }
    return arg;
  }
  return undefined;
};

async function waitFor<T>(check: () => T | null | undefined | Promise<T | null | undefined>, ms: number): Promise<T | undefined> {
  const until = Date.now() + ms;
  for (;;) {
    const got = await check();
    if (got) return got;
    if (Date.now() > until) return undefined;
    await new Promise((done) => setTimeout(done, 100));
  }
}

/** The hub its lock names, once the listener there has proved it is the hub: nothing that prints or sends its key trusts the lock alone. */
async function provedHub(home: string): Promise<{ readonly url: string; readonly pid: number } | null> {
  const hub = localHub(home);
  return hub && (await provenHub(hub.url)) ? hub : null;
}

const NOT_THE_HUB = (hub: { readonly url: string; readonly pid: number }, lock: string) =>
  `graview hub: the lock names pid ${hub.pid} at ${hub.url}, which does not answer as this user's hub. Stop that process, or remove ${lock} if it is not a hub, and try again.\n`;

async function start(argv: readonly string[], tool: HubTool): Promise<number> {
  const files = hubFiles();
  const running = localHub(files.home);
  if (running && !(await provenHub(running.url))) {
    err(NOT_THE_HUB(running, files.lock));
    return 1;
  }
  if (running) {
    out(`graview hub: the local hub already runs at ${running.url} (pid ${running.pid}); nothing was started. graview hub status lists its apps.\n`);
    return 0;
  }
  const port = Number(flag(argv, "--port") ?? HUB_PORT);
  if (!Number.isInteger(port) || port < 0 || port > 65535) {
    err(`graview hub: --port takes a port number (got ${JSON.stringify(flag(argv, "--port"))})\n`);
    return 2;
  }
  mkdirSync(dirname(files.log), { recursive: true, mode: 0o700 });
  const log = openSync(files.log, "a", 0o600);
  const daemon = fileURLToPath(new URL("./daemon.js", import.meta.url));
  const child = spawn(process.execPath, [daemon, "--port", String(port), ...(tool.preview ? ["--preview", tool.preview] : []), ...(tool.graverse ? ["--graverse", tool.graverse] : [])], { detached: true, stdio: ["ignore", log, log], env: process.env });
  child.unref();
  const hub = await waitFor(() => {
    const now = localHub(files.home);
    return now && now.pid === child.pid ? now : null;
  }, 15_000);
  if (!hub) {
    const said = (() => {
      try {
        return readFileSync(files.log, "utf8").trim().split("\n").slice(-3).join("\n  ");
      } catch {
        return "";
      }
    })();
    err(`graview hub: the hub did not start${said ? `:\n  ${said}` : ""}\n  Its log is ${files.log}.\n`);
    return 1;
  }
  const apps = Object.keys(readRegistry(files.registry).apps).length;
  out(
    `graview hub: running at ${hub.url} (pid ${hub.pid})\n` +
      `  open: ${hub.url}/?${HUB_KEY_PARAM}=${hubKey()}\n` +
      `  agents: ${mcpLine(hub.url, files.home)}\n` +
      `  apps: ${apps} registered (graview hub list); its log is ${files.log}\n`,
  );
  return 0;
}

async function stop(): Promise<number> {
  const files = hubFiles();
  const named = localHub(files.home);
  const hub = named && (await provenHub(named.url)) ? named : null;
  if (named && !hub) {
    err(NOT_THE_HUB(named, files.lock));
    return 1;
  }
  if (!hub) {
    out("graview hub: no local hub is running.\n");
    return 1;
  }
  try {
    process.kill(hub.pid, "SIGTERM");
  } catch (error) {
    err(`graview hub: could not stop pid ${hub.pid}: ${error instanceof Error ? error.message : String(error)}\n`);
    return 1;
  }
  const gone = await waitFor(() => (localHub(files.home) === null ? true : null), 5000);
  out(gone ? `graview hub: stopped the hub at ${hub.url}.\n` : `graview hub: asked the hub (pid ${hub.pid}) to stop; it has not yet.\n`);
  return gone ? 0 : 1;
}

async function list(argv: readonly string[]): Promise<number> {
  const files = hubFiles();
  const apps = await listApps(readRegistry(files.registry));
  if (argv.includes("--json")) {
    out(`${JSON.stringify({ apps }, null, 2)}\n`);
    return 0;
  }
  out(apps.length === 0 ? "graview hub: no apps are registered. graview hub add <folder> registers one.\n" : `graview hub: ${apps.length} app${apps.length === 1 ? "" : "s"}\n${apps.map(sayApp).join("")}`);
  return 0;
}

async function status(): Promise<number> {
  const files = hubFiles();
  const hub = await provedHub(files.home);
  const apps = await listApps(readRegistry(files.registry));
  if (!hub) {
    out(`graview hub: no local hub is running. Start one with graview hub start.\n${apps.length > 0 ? `  ${apps.length} app${apps.length === 1 ? " is" : "s are"} registered (graview hub list).\n` : ""}`);
    return 1;
  }
  out(
    `graview hub: running at ${hub.url} (pid ${hub.pid})\n` +
      `  agents: ${mcpLine(hub.url, files.home)}\n` +
      (apps.length === 0 ? "  no apps are registered: graview hub add <folder>\n" : apps.map(sayApp).join("")),
  );
  return 0;
}

async function open(argv: readonly string[]): Promise<number> {
  const files = hubFiles();
  const hub = await provedHub(files.home);
  if (!hub) {
    out("graview hub: no local hub is running, so there is nothing to open. Start one with graview hub start.\n");
    return 1;
  }
  const asked = positional(argv);
  let path = "/";
  if (asked !== undefined) {
    const parsed = parseAddress(asked);
    if (!parsed || !readRegistry(files.registry).apps[parsed.address]) {
      err(`graview hub: ${asked} is not an app registered with this hub. graview hub list names them.\n`);
      return 1;
    }
    path = `/${parsed.address}/`;
  }
  // Printed, not handed to a browser on its command line, where another account on this machine could read the key.
  out(`${hub.url}${path}?${HUB_KEY_PARAM}=${hubKey()}\n`);
  return 0;
}

/** Every positional argument: the folders a scan looks in. */
const positionals = (argv: readonly string[]): string[] => {
  const found: string[] = [];
  for (let at = 0; at < argv.length; at++) {
    const arg = argv[at]!;
    if (arg.startsWith("--")) {
      if (!["--same-app", "--json", "--add"].includes(arg)) at++;
      continue;
    }
    found.push(arg);
  }
  return found;
};

/** A found app's line: its address, its name, its folder, and what adding it does. */
const sayFound = (app: FolderLook): string => {
  const others = app.checkouts ?? [];
  return (
    `    ${app.address}  ${app.name ?? "(no name said)"} — ${app.path}${app.branch ? ` (${app.branch})` : ""}${app.kind === "code" && !app.built ? " (not built)" : ""}\n` +
    (app.registered || app.declared ? "" : `      declares no address: it lands at ${app.address} (--space on add chooses another)\n`) +
    (app.scratch ? `      ${app.scratch}\n` : "") +
    (others.length > 0 ? `      also in ${others.length === 1 ? "1 other checkout" : `${others.length} other checkouts`}: ${others.map((one) => `${one.path}${one.branch ? ` (${one.branch})` : ""}`).join(", ")}\n` : "")
  );
};

async function scan(argv: readonly string[]): Promise<number> {
  const files = hubFiles();
  const depthSaid = flag(argv, "--depth");
  const depth = depthSaid === undefined ? undefined : Number(depthSaid);
  if (depth !== undefined && (!Number.isInteger(depth) || depth < 0 || depth > 12)) {
    err(`graview hub: --depth takes a number from 0 to 12 (got ${JSON.stringify(depthSaid)})\n`);
    return 2;
  }
  const roots = positionals(argv).map((root) => (root.startsWith("~") || isAbsolute(root) ? root : resolve(root)));
  // An app found again in another checkout replaces what was said of it.
  const byGroup = new Map<string, FolderLook>();
  const refused: string[] = [];
  let done = "";
  const json = argv.includes("--json");
  for await (const event of scanForApps({ ...(roots.length > 0 ? { roots } : {}), ...(depth !== undefined ? { depth } : {}), registry: readRegistry(files.registry) })) {
    if (event.type === "found") byGroup.set(event.app.group ?? event.app.path, event.app);
    else if (event.type === "refused") refused.push(`${event.root}: ${event.said}`);
    else if (event.type === "looking" && !json) err(`graview hub: looking in ${event.roots.join(", ")}, ${event.depth} folders deep…\n`);
    else if (event.type === "done") done = event.said;
  }
  const found = [...byGroup.values()];
  // Those not registered first, then by address.
  found.sort((a, b) => Number(a.registered !== undefined) - Number(b.registered !== undefined) || a.address.localeCompare(b.address) || a.path.localeCompare(b.path));
  if (json) {
    out(`${JSON.stringify({ apps: found, refused, said: done }, null, 2)}\n`);
    return refused.length > 0 && found.length === 0 ? 1 : 0;
  }
  for (const line of refused) err(`graview hub: ${line}\n`);
  const fresh = found.filter((app) => app.registered === undefined);
  const known = found.filter((app) => app.registered !== undefined);
  out(`graview hub: ${done}\n`);
  if (fresh.length > 0) out(`  not registered\n${fresh.map(sayFound).join("")}`);
  if (known.length > 0) out(`  registered already\n${known.map(sayFound).join("")}`);
  if (!argv.includes("--add")) {
    if (fresh.length > 0) out(`  graview hub scan --add registers the ${fresh.length === 1 ? "one" : fresh.length} not registered (it reads and runs each one's declaration), or graview hub add <folder> registers one.\n`);
    return refused.length > 0 && found.length === 0 ? 1 : 0;
  }
  let failed = 0;
  for (const app of fresh) {
    const added = await registerFolder(files.registry, { path: app.path });
    if (!added.ok) failed++;
    (added.ok ? out : err)(`graview hub: ${added.said}\n`);
  }
  return failed > 0 ? 1 : 0;
}

/** `graview hub <command>`. */
export async function hub(argv: readonly string[], tool: HubTool = {}): Promise<number> {
  const [command, ...rest] = argv;
  try {
    switch (command) {
      case "start":
        return await start(rest, tool);
      case "stop":
        return await stop();
      case "status":
        return await status();
      case "list":
        return await list(rest);
      case "open":
        return await open(rest);
      case "scan":
        return await scan(rest);
      case "add": {
        const roles = flag(rest, "--roles");
        const added = await registerFolder(hubFiles().registry, {
          path: positional(rest) ?? process.cwd(),
          ...(flag(rest, "--space") ? { space: flag(rest, "--space")! } : {}),
          ...(rest.includes("--same-app") ? { sameApp: true } : {}),
          ...(flag(rest, "--as") ? { as: flag(rest, "--as")! } : {}),
          ...(roles !== undefined ? { roles: roles.split(",").map((role) => role.trim()).filter(Boolean) } : {}),
        });
        (added.ok ? out : err)(`graview hub: ${added.said}\n`);
        return added.ok ? 0 : 1;
      }
      case "remove": {
        const target = positional(rest);
        if (!target) {
          err(`graview hub: remove takes an app's address or a checkout's folder\n\n${HUB_USAGE}`);
          return 2;
        }
        const removed = unregister(hubFiles().registry, target);
        (removed.ok ? out : err)(`graview hub: ${removed.said}\n`);
        return removed.ok ? 0 : 1;
      }
      case "use": {
        const target = positional(rest);
        if (!target) {
          err(`graview hub: use takes a checkout's folder\n\n${HUB_USAGE}`);
          return 2;
        }
        const used = useFolder(hubFiles().registry, target);
        (used.ok ? out : err)(`graview hub: ${used.said}\n`);
        return used.ok ? 0 : 1;
      }
      case undefined:
      case "help":
      case "--help":
      case "-h":
        out(HUB_USAGE);
        return command === undefined ? 2 : 0;
      default:
        err(`graview hub: no command called ${JSON.stringify(command)}\n\n${HUB_USAGE}`);
        return 2;
    }
  } catch (error) {
    err(`graview hub: ${error instanceof Error ? error.message : String(error)}\n`);
    return 1;
  }
}
