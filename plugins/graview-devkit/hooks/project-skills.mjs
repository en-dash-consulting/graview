#!/usr/bin/env node
/**
 * THE PROJECT'S OWN SKILLS WIN.
 *
 * Claude Code loads a plugin's skill beside a project's skill of the same
 * name: the plugin's is namespaced (`graview-devkit:graview-node-kind`), so
 * the two never collide and both are offered. A project that ran
 * `graview skills install .` has the skills in `.claude/skills/` at its own
 * framework version, which may not be the plugin's. At the start of a
 * session this says so, and names the project's copies, so the assistant
 * follows those. It says nothing in a project without them.
 */
import { existsSync, readdirSync } from "node:fs";
import { join } from "node:path";

try {
  const project = process.env.CLAUDE_PROJECT_DIR || process.cwd();
  const dir = join(project, ".claude", "skills");
  const own = existsSync(dir)
    ? readdirSync(dir, { withFileTypes: true })
        .filter((entry) => entry.isDirectory() && entry.name.startsWith("graview-") && existsSync(join(dir, entry.name, "SKILL.md")))
        .map((entry) => entry.name)
        .sort()
    : [];
  if (own.length > 0) {
    process.stdout.write(
      `This project has its own Graview skills in .claude/skills/ (${own.join(", ")}), installed by \`graview skills install .\` ` +
        "to match the framework version it depends on. Where one of them and a graview-devkit:graview-* skill share a name, " +
        "follow the project's own and not the plugin's; the plugin's copies may be for a different version of Graview.\n",
    );
  }
} catch {
  // A hook that cannot read the project says nothing; the session goes on.
}
