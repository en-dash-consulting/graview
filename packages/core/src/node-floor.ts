/**
 * WHICH NODE GRAVIEW RUNS ON, AND WHEN THAT CHANGES.
 *
 * Every package asks for Node 22.22 or later (react-router 8, which
 * `@graview/pages` depends on, asks for that much; vite 7 asks for 22.12). From its first version after the day below, Graview
 * will ask for Node 24; until then `graview doctor` and `graview create`
 * (and `npm create graview`, which runs it) say so once on older Node, and
 * say nothing on 24 or later. Moving the day, or requiring 24 when it
 * comes, is an edit here.
 */
export const NODE_24_REQUIRED_AFTER = { day: "2027-03-01", said: "March 1, 2027" } as const;

/** The floor every package's `engines.node` says, and what a new project asks for. */
export const NODE_FLOOR = ">=22.22.0";

/** The line to say on a Node older than 24, or nothing on 24 or later. */
export function nodeWarning(version: string = process.versions.node): string | undefined {
  const major = Number(/^v?(\d+)/.exec(version)?.[1]);
  if (Number.isFinite(major) && major >= 24) return undefined;
  return `Graview will need Node 24 from its first version after ${NODE_24_REQUIRED_AFTER.said}; this is Node ${version.replace(/^v/, "")}.`;
}
