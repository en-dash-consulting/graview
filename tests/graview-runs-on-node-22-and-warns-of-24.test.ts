import { mkdtempSync, readdirSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { dirname, join, resolve } from "node:path";
import { fileURLToPath } from "node:url";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { create, type CreateIo } from "../packages/core/src/cli/create.js";
import { doctor } from "../packages/core/src/cli/doctor.js";
import { NODE_24_REQUIRED_AFTER, nodeWarning } from "../packages/core/src/node-floor.js";
import { DEV_TOOLS, devToolsFor, scaffoldProject } from "../packages/core/src/scaffold/index.js";

/**
 * GRAVIEW RUNS ON NODE 22.22, AND SAYS WHEN IT WILL NEED 24 (HQ feature
 * f-scaffold-vitest-4). Every package asks for Node 22.22 or later (react-router 8's floor), and so
 * does a new project; `graview doctor` and `graview create` say once, on
 * older Node, that the first version after March 1, 2027 will need 24. A
 * new project takes vite 7 and vitest 4 where the npm that installs it can,
 * and the pair before under npm 10 (Node 22's), which crashes on vitest 4.
 * The Node and npm versions are stubbed: nothing here depends on the runner's.
 */
const repo = resolve(dirname(fileURLToPath(import.meta.url)), "..");
const read = (path: string) => readFileSync(join(repo, path), "utf8");
const FLOOR = ">=22.22.0";

type Manifest = { name: string; private?: boolean; engines?: { node?: string }; devDependencies?: Record<string, string> };
const major = (range: string | undefined) => Number(/\d+/.exec(range ?? "")?.[0]);

describe("engines say Node 22.22 or later", () => {
  it("on every published package and the repository's own root", () => {
    const manifests = readdirSync(join(repo, "packages"), { withFileTypes: true })
      .filter((entry) => entry.isDirectory())
      .map((entry) => JSON.parse(read(`packages/${entry.name}/package.json`)) as Manifest)
      .filter((manifest) => !manifest.private);
    expect(manifests.length).toBeGreaterThanOrEqual(16);
    for (const { name, engines } of manifests) expect({ name, floor: engines?.node }).toEqual({ name, floor: FLOOR });
    expect((JSON.parse(read("package.json")) as Manifest).engines?.node).toBe(FLOOR);
  });

  it("on every manifest a new project is given, whichever pins it takes", () => {
    for (const devTools of ["current", "npm-10"] as const) {
      for (const packageManager of ["npm", "pnpm"] as const) {
        for (const workspace of [false, true]) {
          const files = scaffoldProject({ name: "Field Notes", packageManager, devTools, ...(workspace ? { workspace } : {}) }).files;
          const manifests = files.filter((file) => /(^|\/)package\.json$/.test(file.path)).map((file) => JSON.parse(file.contents) as Manifest);
          expect(manifests.length).toBeGreaterThan(0);
          for (const { name, engines, devDependencies = {} } of manifests) {
            expect({ name, floor: engines?.node }).toEqual({ name, floor: FLOOR });
            // Wherever vitest is, the vite of its own pair is beside it, or npm gives the tests another major than the app builds with.
            if (devDependencies["vitest"]) expect({ vite: devDependencies["vite"], vitest: devDependencies["vitest"] }).toEqual(DEV_TOOLS[devTools]);
          }
        }
      }
    }
  });
});

describe("the warning names the cut-over date", () => {
  it("is one line on Node below 24 naming March 1, 2027 and the Node running, and nothing on 24 or later", () => {
    expect(NODE_24_REQUIRED_AFTER).toEqual({ day: "2027-03-01", said: "March 1, 2027" });
    expect(nodeWarning("22.22.0")).toBe("Graview will need Node 24 from its first version after March 1, 2027; this is Node 22.22.0.");
    expect(nodeWarning("v23.4.1")).toContain("this is Node 23.4.1.");
    for (const version of ["24.0.0", "24.24.0", "26.1.0"]) expect(nodeWarning(version)).toBeUndefined();
  });

  let scratch: string;
  let cwd: string;
  beforeEach(() => {
    scratch = mkdtempSync(join(tmpdir(), "graview-node-floor-"));
    cwd = process.cwd();
    process.chdir(scratch);
  });
  afterEach(() => {
    process.chdir(cwd);
    rmSync(scratch, { recursive: true, force: true });
    vi.restoreAllMocks();
  });

  // The environment is handed in too: what ran the tests is not the npm the stubs say.
  function io(node: string, npm: string | undefined, env: NodeJS.ProcessEnv = {}) {
    const out: string[] = [];
    const handle: CreateIo = {
      stdout: (text) => void out.push(text),
      stderr: (text) => void out.push(text),
      run: () => true,
      ask: (command, args) => (command === "npm" && args[0] === "--version" ? (npm === undefined ? undefined : `${npm}\n`) : command === "git" ? "Ada\n" : undefined),
      node,
      env,
    };
    return { handle, said: () => out.join("") };
  }

  const pinsOf = (dir: string) => {
    const { devDependencies = {} } = JSON.parse(readFileSync(join(scratch, dir, "package.json"), "utf8")) as Manifest;
    return { vite: major(devDependencies["vite"]), vitest: major(devDependencies["vitest"]) };
  };

  it("graview create says it once on Node 22, and not on Node 24", async () => {
    const older = io("22.23.2", "10.9.8");
    expect(await create(["on-22", "--pm", "npm", "--no-install", "--no-git", "--space", "smoke"], older.handle)).toBe(0);
    expect(older.said().split("March 1, 2027")).toHaveLength(2);
    expect(older.said()).toContain("graview create: Graview will need Node 24 from its first version after March 1, 2027; this is Node 22.23.2.\n");

    const current = io("24.24.0", "11.21.3");
    expect(await create(["on-24", "--pm", "npm", "--no-install", "--no-git", "--space", "smoke"], current.handle)).toBe(0);
    expect(current.said()).not.toContain("Node 24");
  });

  it("graview doctor says it once on Node 22, in its text and as `node` in --json, and not on Node 24", () => {
    writeFileSync(join(scratch, "package.json"), JSON.stringify({ name: "product", dependencies: {} }));
    const written: string[] = [];
    vi.spyOn(process.stdout, "write").mockImplementation((chunk) => (written.push(String(chunk)), true));
    doctor([scratch], { node: "22.22.0" });
    expect(written.join("").split("March 1, 2027")).toHaveLength(2);
    expect(written[0]).toBe("· Graview will need Node 24 from its first version after March 1, 2027; this is Node 22.22.0.\n");
    written.length = 0;
    doctor([scratch, "--json"], { node: "22.22.0" });
    expect((JSON.parse(written.join("")) as { node?: string }).node).toContain("March 1, 2027");
    written.length = 0;
    doctor([scratch], { node: "24.24.0" });
    doctor([scratch, "--json"], { node: "24.24.0" });
    expect(written.join("")).not.toContain("March 1, 2027");
  });

  it("the scaffold picks pins its npm can install: vite 7 and vitest 4 under npm 11 or pnpm, vite 5 and vitest 2 under npm 10", async () => {
    expect(devToolsFor({ packageManager: "npm", npm: "10.9.8", node: "22.23.2" })).toBe("npm-10");
    expect(devToolsFor({ packageManager: "npm", npm: "11.21.3", node: "22.23.2" })).toBe("current");
    expect(devToolsFor({ packageManager: "npm", npm: "11.21.3", node: "24.24.0" })).toBe("current");
    expect(devToolsFor({ packageManager: "pnpm", node: "22.22.0" })).toBe("current");
    // npm's version unknown: Node's says which npm it ships.
    expect(devToolsFor({ packageManager: "npm", node: "22.23.2" })).toBe("npm-10");
    expect(devToolsFor({ packageManager: "npm", node: "24.24.0" })).toBe("current");

    await create(["npm-10", "--pm", "npm", "--no-install", "--no-git", "--space", "smoke"], io("22.23.2", "10.9.8").handle);
    expect(pinsOf("npm-10")).toEqual({ vite: 5, vitest: 2 });
    await create(["npm-11", "--pm", "npm", "--no-install", "--no-git", "--space", "smoke"], io("24.24.0", "11.21.3").handle);
    expect(pinsOf("npm-11")).toEqual({ vite: 7, vitest: 4 });
    await create(["pnpm-22", "--pm", "pnpm", "--no-install", "--no-git", "--space", "smoke"], io("22.23.2", undefined).handle);
    expect(pinsOf("pnpm-22")).toEqual({ vite: 7, vitest: 4 });
    // The user agent of the npm that ran `npm create graview` decides before `npm --version` is asked.
    const agent = { npm_config_user_agent: "npm/10.9.8 node/v22.23.2 darwin arm64 workspaces/false" };
    await create(["agent-10", "--pm", "npm", "--no-install", "--no-git", "--space", "smoke"], io("22.23.2", "11.21.3", agent).handle);
    expect(pinsOf("agent-10")).toEqual({ vite: 5, vitest: 2 });
  });
});

describe("CI proves Node 22", () => {
  it("runs the tests, the packages and the scaffold on Node 22 at its floor and on 24, and gives a new project Node 24", () => {
    const ci = read(".github/workflows/ci.yml");
    for (const job of ["test", "packages", "scaffold"]) {
      const body = new RegExp(`\\n  ${job}:\\n([\\s\\S]*?)\\n  [a-z-]+:\\n`).exec(ci)?.[1] ?? "";
      expect({ job, node: /node: \[22\.22\.0, 24\]/.test(body), uses: body.includes("node-version: ${{ matrix.node }}") }).toEqual({ job, node: true, uses: true });
    }
    for (const packageManager of ["npm", "pnpm"] as const) {
      const workflow = scaffoldProject({ name: "Field Notes", packageManager }).files.find((file) => file.path === ".github/workflows/ci.yml")!;
      expect(workflow.contents).toContain("node-version: 24");
    }
  });
});
