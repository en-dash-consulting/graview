#!/usr/bin/env node
/**
 * THE CLAUDE CODE PLUGIN IS WRITTEN, NEVER EDITED.
 *
 * `plugins/graview-devkit/` is a Claude Code plugin, listed by the
 * marketplace at `.claude-plugin/marketplace.json`, so that
 * `/plugin marketplace add en-dash-consulting/graview` and
 * `/plugin install graview-devkit@graview` give an assistant the authoring
 * skills without a project. Two of its parts are copies, and this script
 * writes both:
 *
 *   - `skills/`: every `graview-*` skill in `packages/skills/skills/`, each
 *     directory whole (a skill may carry examples beside its SKILL.md), byte
 *     for byte. Whatever `graview-*` skills exist when it runs, so a new
 *     skill joins the plugin without a line here;
 *   - the manifest's `version`: the framework's, which all sixteen packages
 *     share (`packages/graview/package.json`). Claude Code caches a plugin
 *     by its version, so a person's copy moves when a release moves it.
 *
 * `pnpm release:prepare` runs it after `changeset version`, so the batch's
 * release commit carries the plugin at the new version, and `pnpm skills`
 * runs it, so a skill edited in a pull request is the plugin's in the same
 * one. `tests/the-devkit-plugin-carries-the-skills-at-the-frameworks-version.test.ts`
 * fails while the two differ.
 *
 *   node scripts/plugin-devkit.mjs           write the plugin
 *   node scripts/plugin-devkit.mjs --check   say what differs, write nothing
 */
import { cpSync, existsSync, mkdirSync, readdirSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import { join, relative, resolve, sep } from "node:path";
import { fileURLToPath } from "node:url";

export const ROOT = resolve(fileURLToPath(import.meta.url), "..", "..");
export const PLUGIN_DIR = join(ROOT, "plugins", "graview-devkit");
export const SOURCE_SKILLS = join(ROOT, "packages", "skills", "skills");
export const MANIFEST = join(PLUGIN_DIR, ".claude-plugin", "plugin.json");

/** The framework's version: every package carries the same one. */
export const frameworkVersion = (root = ROOT) =>
  JSON.parse(readFileSync(join(root, "packages", "graview", "package.json"), "utf8")).version;

/** The skills the plugin carries: every `graview-*` directory, and nothing else. */
export const devkitSkills = (dir = SOURCE_SKILLS) =>
  readdirSync(dir, { withFileTypes: true })
    .filter((entry) => entry.isDirectory() && entry.name.startsWith("graview-"))
    .map((entry) => entry.name)
    .sort();

/** Every file under a directory, as paths relative to it, sorted. */
export const filesUnder = (dir) => {
  if (!existsSync(dir)) return [];
  const out = [];
  const walk = (at) => {
    for (const entry of readdirSync(at, { withFileTypes: true })) {
      const path = join(at, entry.name);
      if (entry.isSymbolicLink()) throw new Error(`${path} is a symbolic link; a skill carries its files themselves.`);
      if (entry.isDirectory()) walk(path);
      else out.push(relative(dir, path).split(sep).join("/"));
    }
  };
  walk(dir);
  return out.sort();
};

/** What differs between the plugin on disk and what this script writes: a sentence each. */
export function drift(root = ROOT) {
  const source = join(root, "packages", "skills", "skills");
  const plugin = join(root, "plugins", "graview-devkit");
  const said = [];
  const want = devkitSkills(source).flatMap((skill) => filesUnder(join(source, skill)).map((file) => join(skill, file)));
  const have = filesUnder(join(plugin, "skills"));
  for (const file of want) {
    if (!have.includes(file)) said.push(`plugins/graview-devkit/skills/${file} is missing.`);
    else if (!readFileSync(join(source, file)).equals(readFileSync(join(plugin, "skills", file)))) {
      said.push(`plugins/graview-devkit/skills/${file} differs from packages/skills/skills/${file}.`);
    }
  }
  for (const file of have) if (!want.includes(file)) said.push(`plugins/graview-devkit/skills/${file} is in no graview-* skill of packages/skills/skills.`);
  const manifest = JSON.parse(readFileSync(join(plugin, ".claude-plugin", "plugin.json"), "utf8"));
  const version = frameworkVersion(root);
  if (manifest.version !== version) said.push(`The plugin says version ${manifest.version}; the framework is at ${version}.`);
  return said;
}

/** Writes the plugin's skills and its manifest's version. */
export function writePlugin(root = ROOT) {
  const source = join(root, "packages", "skills", "skills");
  const plugin = join(root, "plugins", "graview-devkit");
  const skills = join(plugin, "skills");
  const names = devkitSkills(source);
  if (names.length === 0) throw new Error(`${source} holds no graview-* skill; the plugin is left as it is.`);
  for (const name of names) filesUnder(join(source, name));
  rmSync(skills, { recursive: true, force: true });
  mkdirSync(skills, { recursive: true });
  for (const name of names) cpSync(join(source, name), join(skills, name), { recursive: true });
  const manifestPath = join(plugin, ".claude-plugin", "plugin.json");
  const manifest = JSON.parse(readFileSync(manifestPath, "utf8"));
  const version = frameworkVersion(root);
  if (manifest.version !== version) writeFileSync(manifestPath, `${JSON.stringify({ ...manifest, version }, null, 2)}\n`);
  return { skills: names, version };
}

if (process.argv[1] && resolve(process.argv[1]) === fileURLToPath(import.meta.url)) {
  if (process.argv.includes("--check")) {
    const said = drift();
    for (const line of said) console.error(line);
    if (said.length > 0) {
      console.error("Run `node scripts/plugin-devkit.mjs` to write the plugin.");
      process.exit(1);
    }
    console.log("The graview-devkit plugin carries every graview-* skill at the framework's version.");
  } else {
    const { skills, version } = writePlugin();
    console.log(`The graview-devkit plugin: ${skills.length} skills at ${version}, in plugins/graview-devkit.`);
  }
}
