import { cpSync, existsSync, mkdirSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import { execFileSync } from "node:child_process";
import { tmpdir } from "node:os";
import { dirname, join, resolve } from "node:path";
import { fileURLToPath } from "node:url";
import { describe, expect, it } from "vitest";
// @ts-expect-error: a plain .mjs script with no declarations.
import { devkitSkills, drift, writePlugin } from "../scripts/plugin-devkit.mjs";

/**
 * THE CLAUDE CODE PLUGIN IS A COPY, AND A COPY DRIFTS.
 *
 * `plugins/graview-devkit/` carries the `graview-*` skills of
 * `packages/skills/skills/` at the framework's version, listed by the
 * marketplace at `.claude-plugin/marketplace.json`. A person who adds the
 * marketplace gets whatever is committed there, so a skill edited without
 * `pnpm skills` would leave the plugin teaching what the skill no longer
 * says, and a release that forgot the plugin would leave it under the last
 * version's number, which Claude Code caches it by. `scripts/plugin-devkit.mjs`
 * writes it; this fails while what is committed is not what it writes.
 */

const root = resolve(dirname(fileURLToPath(import.meta.url)), "..");
const read = (path: string) => JSON.parse(readFileSync(join(root, path), "utf8"));

describe("the graview-devkit plugin", () => {
  it("carries every graview-* skill of packages/skills, byte for byte, and nothing else", () => {
    expect(drift(root)).toEqual([]);
    expect(devkitSkills(join(root, "plugins/graview-devkit/skills"))).toEqual(devkitSkills(join(root, "packages/skills/skills")));
  });

  it("names the framework's version", () => {
    expect(read("plugins/graview-devkit/.claude-plugin/plugin.json").version).toBe(read("packages/graview/package.json").version);
  });

  it("carries no MCP server: Graview Cloud comes through its connector", () => {
    const manifest = read("plugins/graview-devkit/.claude-plugin/plugin.json");
    expect(manifest.mcpServers).toBeUndefined();
    expect(existsSync(join(root, "plugins/graview-devkit/.mcp.json"))).toBe(false);
  });

  it("says when a skill drifts or the version moves, and writing it again puts both right", () => {
    const scratch = mkdtempSync(join(tmpdir(), "devkit-"));
    try {
      cpSync(join(root, "packages/skills/skills"), join(scratch, "packages/skills/skills"), { recursive: true });
      cpSync(join(root, "plugins/graview-devkit"), join(scratch, "plugins/graview-devkit"), { recursive: true });
      const pkg = read("packages/graview/package.json");
      mkdirSync(join(scratch, "packages/graview"), { recursive: true });
      writeFileSync(join(scratch, "packages/graview/package.json"), JSON.stringify({ ...pkg, version: "9.9.9" }));
      const [first] = devkitSkills(join(scratch, "packages/skills/skills"));
      writeFileSync(join(scratch, "packages/skills/skills", first, "SKILL.md"), "changed\n", { flag: "a" });
      for (const name of ["graview-a-new-one", "not-a-graview-skill"]) {
        mkdirSync(join(scratch, "packages/skills/skills", name));
        writeFileSync(join(scratch, "packages/skills/skills", name, "SKILL.md"), `---\nname: ${name}\n---\n`);
      }
      const said = drift(scratch).join("\n");
      expect(said).toContain(`${first}/SKILL.md differs`);
      expect(said).toContain("graview-a-new-one/SKILL.md is missing");
      expect(said).not.toContain("not-a-graview-skill");
      expect(said).toContain("framework is at 9.9.9");
      writePlugin(scratch);
      expect(drift(scratch)).toEqual([]);
      expect(existsSync(join(scratch, "plugins/graview-devkit/skills/not-a-graview-skill"))).toBe(false);
      expect(JSON.parse(readFileSync(join(scratch, "plugins/graview-devkit/.claude-plugin/plugin.json"), "utf8")).version).toBe("9.9.9");
    } finally {
      rmSync(scratch, { recursive: true, force: true });
    }
  });
});

describe("a project's own skills", () => {
  /*
   * A plugin's skills are namespaced (`graview-devkit:graview-node-kind`), so
   * Claude Code offers them beside a project's skill of the same name rather
   * than choosing one. The plugin's SessionStart hook says which to follow:
   * the project's, which match the framework it depends on. It is said by
   * the hook and not in each skill's text, so the plugin's skills stay the
   * source's byte for byte and under the length the skills are held to.
   */
  const hook = (project: string) =>
    execFileSync("node", [join(root, "plugins/graview-devkit/hooks/project-skills.mjs")], {
      encoding: "utf8",
      env: { ...process.env, CLAUDE_PROJECT_DIR: project },
    });

  it("are named as the ones to follow, at the start of a session in a project that has them", () => {
    const hooks = read("plugins/graview-devkit/hooks/hooks.json");
    expect(JSON.stringify(hooks.hooks.SessionStart)).toContain("project-skills.mjs");
    const project = mkdtempSync(join(tmpdir(), "devkit-project-"));
    try {
      for (const name of ["graview-node-kind", "graview-lens"]) {
        mkdirSync(join(project, ".claude/skills", name), { recursive: true });
        writeFileSync(join(project, ".claude/skills", name, "SKILL.md"), `---\nname: ${name}\n---\n`);
      }
      const said = hook(project);
      expect(said).toContain("(graview-lens, graview-node-kind)");
      expect(said).toContain("follow the project's own and not the plugin's");
    } finally {
      rmSync(project, { recursive: true, force: true });
    }
  });

  it("leave the hook silent in a project without them, and a project that cannot be read does not stop the session", () => {
    const project = mkdtempSync(join(tmpdir(), "devkit-project-"));
    try {
      expect(hook(project)).toBe("");
      expect(hook(join(project, "not-there"))).toBe("");
    } finally {
      rmSync(project, { recursive: true, force: true });
    }
  });
});

describe("the marketplace", () => {
  it("lists graview-devkit at a path inside the repository that holds its manifest", () => {
    const market = read(".claude-plugin/marketplace.json");
    expect(market.name).toBe("graview");
    expect(market.owner.name).toBe("En Dash Consulting");
    const entry = market.plugins.find((plugin: { name: string }) => plugin.name === "graview-devkit");
    expect(entry).toBeDefined();
    expect(entry.source).toMatch(/^\.\//);
    expect(entry.source).not.toContain("..");
    const manifest = join(root, entry.source, ".claude-plugin/plugin.json");
    expect(existsSync(manifest)).toBe(true);
    expect(JSON.parse(readFileSync(manifest, "utf8")).name).toBe(entry.name);
  });
});
