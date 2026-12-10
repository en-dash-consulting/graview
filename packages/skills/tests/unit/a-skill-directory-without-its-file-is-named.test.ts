import { mkdirSync, mkdtempSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { afterEach, expect, it } from "vitest";
import { readSkills } from "../../src/index.js";

let dir: string | undefined;
afterEach(() => {
  if (dir) rmSync(dir, { recursive: true, force: true });
});

it("names a skill directory that has no SKILL.md yet, rather than failing on a missing file", () => {
  dir = mkdtempSync(join(tmpdir(), "graview-skills-"));
  mkdirSync(join(dir, "graview-written"));
  writeFileSync(join(dir, "graview-written", "SKILL.md"), "---\nname: graview-written\ndescription: one\n---\nBody.\n");
  mkdirSync(join(dir, "graview-half-made"));
  expect(() => readSkills(dir)).toThrow(/graview-half-made has no SKILL\.md yet/);
});
