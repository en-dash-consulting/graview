#!/usr/bin/env node
/**
 * How much room each authoring skill has left under its length cap.
 *
 *   node scripts/skill-room.mjs        (also run by `pnpm skills`)
 *
 * `packages/skills/tests/unit/skills.test.ts` holds every skill's body under
 * SKILL_BODY_LIMIT characters, and says why: when a skill nears it, the
 * answer is a skill of its own, not shaving prose that carries meaning. Builds
 * kept finding that out by failing the test after writing; this says it
 * before. A skill with less than SKILL_TIGHT left is named, with the advice.
 */
import { readSkills } from "../packages/skills/dist/index.js";

export const SKILL_BODY_LIMIT = 11_000;
export const SKILL_TIGHT = 600;

const rows = readSkills()
  .map((skill) => ({ name: skill.name, used: skill.body.length, left: SKILL_BODY_LIMIT - skill.body.length }))
  .sort((a, b) => a.left - b.left);
const tight = rows.filter((row) => row.left < SKILL_TIGHT);
if (process.argv.includes("--all")) {
  for (const row of rows) process.stdout.write(`${String(row.left).padStart(6)} left  ${row.name}\n`);
}
if (tight.length) {
  process.stdout.write(
    `Skills near their ${SKILL_BODY_LIMIT.toLocaleString("en-US")}-character cap (a new sentence needs a skill of its own, not shaved prose):\n` +
      tight.map((row) => `  ${row.name}: ${row.left} left`).join("\n") +
      "\n",
  );
}
