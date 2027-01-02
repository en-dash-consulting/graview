/**
 * ONE FILE OF MEASURED SIZES, AND LIMITS THAT STAY PUT (`scripts/sizes.json`).
 *
 * Every byte budget was raised by a file of its own in `scripts/budget-raises/`,
 * each set at the size of the day, so nearly any change went over and every
 * batch wrote raises for what its builds added together: some 2,170 files by
 * 0.4.20. Now each budget has one entry in `scripts/sizes.json`:
 *
 *   "every face": {
 *     "limit": { "minified": …, "gzipped": … },
 *     "reason": "5% over its size at 0.4.18",
 *     "base": { … },       the size its limit is counted from (0.4.18's)
 *     "measured": { … },   what the last release measured
 *     "previous": { … }    what the release before it measured
 *   }
 *
 * A limit is 5% over its base, or 8 KB over if that is more (`limitFrom`).
 * What every visitor loads first, a hosted page's first load, is 2% over
 * (`FIRST_LOAD`). Cloud's worker is held to Cloud's own limit: 3,000 KiB
 * gzipped, with a warning from 2,800 KiB (`WORKER_LIMIT`).
 *
 * The release step (`pnpm release:prepare`, `scripts/write-sizes.mjs`)
 * writes each budget's `measured` and moves the last one to `previous`, so
 * a release record can say each size beside the last release's. It never
 * moves a limit or a base: a limit moves only when a person edits it here,
 * with its reason, and a change to a hosted page's limit names the
 * changeset that says the kilobytes it adds up front
 * (`hostedLimitsRaised`, `scripts/require-changeset.mjs`).
 *
 * Only the bytes are here. What guards a mistake — a package or a module a
 * bundle must not carry (`lacks`, `NO_PAGE_CARRIES`, `OFFLINE_LEAVES_OUT`),
 * one left in a lazy chunk that must load at once, the studio or a compiler
 * up front, zod's share, a chunk count — is held where it is measured, and
 * fails everywhere (`budget-mode.mjs`).
 */
import { existsSync, readFileSync, writeFileSync } from "node:fs";
import { dirname, resolve } from "node:path";
import { fileURLToPath } from "node:url";

/** Where the sizes live. */
export const SIZES_PATH = resolve(dirname(fileURLToPath(import.meta.url)), "..", "sizes.json");

/** The version every limit is counted from. */
export const BASE_VERSION = "0.4.18";

/** A limit's room over its base: 5%, or 8 KB if that is more. */
export const RULE = { share: 0.05, floor: 8 * 1024 };

/** What every visitor loads first: 2% over its base, no floor. */
export const FIRST_LOAD = ["a hosted page", "a hosted page handed a compiled app"];
export const FIRST_LOAD_RULE = { share: 0.02, floor: 0 };

/** Cloud's own limit on its worker, gzipped, and where a warning starts. */
export const WORKER_NAME = "Cloud's worker";
export const WORKER_LIMIT = { limit: { gzipped: 3_000 * 1024 }, warnAt: { gzipped: 2_800 * 1024 }, reason: "Cloud's own limit on its worker: 3,000 KiB gzipped, with a warning from 2,800 KiB" };

const SIZES = ["minified", "gzipped"];

/** The rule a budget's limit is counted by. */
export const ruleFor = (name) => (FIRST_LOAD.includes(name) ? FIRST_LOAD_RULE : RULE);

/** A limit from a base, by a rule: each size the base has, `share` over it or `floor` over it, whichever is more. */
export function limitFrom(base, { share, floor } = RULE) {
  const limit = {};
  for (const size of SIZES) if (Number.isFinite(base[size])) limit[size] = Math.max(Math.ceil(base[size] * (1 + share)), base[size] + floor);
  return limit;
}

/** A limit's reason, in a few words: which of the rule's two gave it. */
export function reasonFor(name, base, rule = ruleFor(name), version = BASE_VERSION) {
  if (rule.floor === 0) return `${Math.round(rule.share * 100)}% over its size at ${version}: every visitor loads it first`;
  const by = SIZES.filter((size) => Number.isFinite(base[size])).map((size) => [size, base[size] * rule.share >= rule.floor ? `${Math.round(rule.share * 100)}%` : `${rule.floor / 1024} KB`]);
  const kinds = new Set(by.map(([, said]) => said));
  if (kinds.size === 1) return `${[...kinds][0]} over its size at ${version}`;
  return by.map(([size, said], i) => (i === 0 ? `${said} over its size at ${version} ${size}` : `${said} over ${size}`)).join(", ");
}

/** A new entry, counted from a size: its limit by the rule, and its reason. */
export function entryFrom(name, base, version = BASE_VERSION) {
  const size = pick(base);
  if (name === WORKER_NAME) return { limit: WORKER_LIMIT.limit, warnAt: WORKER_LIMIT.warnAt, reason: WORKER_LIMIT.reason, base: size, measured: size, previous: size };
  return { limit: limitFrom(size, ruleFor(name)), reason: reasonFor(name, size, ruleFor(name), version), base: size, measured: size, previous: size };
}

/** A measure's sizes alone. */
const pick = (measure) => Object.fromEntries(SIZES.filter((size) => Number.isFinite(measure?.[size])).map((size) => [size, measure[size]]));

/** The file, read and judged: every entry has a limit of whole bytes and a reason. */
export function readSizes(path = SIZES_PATH) {
  if (!existsSync(path)) throw new Error(`${path} is missing: it holds every byte budget's limit`);
  const file = JSON.parse(readFileSync(path, "utf8"));
  for (const [name, entry] of Object.entries(file.sizes ?? {})) judgeEntry(name, entry);
  return file;
}

function judgeEntry(name, entry) {
  const where = `scripts/sizes.json, "${name}"`;
  const sizes = Object.entries(entry.limit ?? {});
  if (sizes.length === 0) throw new Error(`${where} has no limit`);
  for (const [size, bytes] of sizes) {
    if (!SIZES.includes(size) || !Number.isInteger(bytes) || bytes <= 0) throw new Error(`${where} must say its limit ${size} as a whole number of bytes above 0`);
  }
  if (typeof entry.reason !== "string" || entry.reason.trim().length < 8) throw new Error(`${where} says no reason for its limit`);
}

let cached;
/** The sizes in the tree, read once. */
export const sizesInTree = () => (cached ??= readSizes());

/** A budget's limit, `{ minified, gzipped }` as far as it holds each; a budget with no entry fails, naming the file. */
export function limitOf(name, sizes = sizesInTree()) {
  const entry = sizes.sizes?.[name];
  if (!entry) throw new Error(`"${name}" has no limit in scripts/sizes.json: add its entry (\`node scripts/write-sizes.mjs --add\` counts one from its size now)`);
  return { ...entry.limit };
}

/** Where a budget's warning starts, when it has one apart from its limit (Cloud's worker). */
export const warnAtOf = (name, sizes = sizesInTree()) => (sizes.sizes?.[name]?.warnAt ? { ...sizes.sizes[name].warnAt } : undefined);

/**
 * The file with a release's measures: each entry's `measured` moves to
 * `previous` and the new one takes its place; limits, bases and reasons
 * stay as they are. A budget measured with no entry is counted from its
 * size now; an entry nothing measured is kept as it was.
 */
export function withMeasured(sizes, measures, version) {
  const next = { ...sizes, previous: sizes.measured ?? sizes.base, measured: version, sizes: {} };
  for (const [name, entry] of Object.entries(sizes.sizes ?? {})) {
    const now = measures[name];
    next.sizes[name] = now ? { ...entry, measured: pick(now), previous: entry.measured ?? entry.base } : entry;
  }
  for (const [name, now] of Object.entries(measures)) if (!next.sizes[name]) next.sizes[name] = entryFrom(name, now, version);
  return next;
}

/** The file with an entry for each measured budget it lacks, and nothing else changed. */
export function withAdded(sizes, measures, version) {
  const next = { ...sizes, sizes: { ...sizes.sizes } };
  for (const [name, now] of Object.entries(measures)) if (!next.sizes[name]) next.sizes[name] = entryFrom(name, now, version);
  return next;
}

/** Written as the tree keeps it. */
export const writeSizes = (sizes, path = SIZES_PATH) => writeFileSync(path, `${JSON.stringify(sizes, null, 2)}\n`);

const n = (bytes) => (Number.isFinite(bytes) ? bytes.toLocaleString("en-US") : "–");
const pair = (size) => (size ? `${n(size.minified)} / ${n(size.gzipped)}` : "–");

/** Each size beside the last release's and its limit, as a release record or a job's summary shows it. */
export function sizesTable(sizes) {
  const lines = [
    `| Budget | ${sizes.previous ?? "Before"} | ${sizes.measured ?? "Now"} | Limit | Why |`,
    "|---|---:|---:|---:|---|",
  ];
  for (const [name, entry] of Object.entries(sizes.sizes)) lines.push(`| ${name} | ${pair(entry.previous)} | ${pair(entry.measured)} | ${pair(entry.limit)} | ${entry.reason} |`);
  return `${lines.join("\n")}\n`;
}

/**
 * What a change does to a hosted page's limits, from the file before it to
 * the file after: each first-load limit it raises, with the bytes it adds.
 * A pull request that raises one carries a changeset that says the
 * kilobytes (`raiseSaid` in `hosted-page.mjs`).
 */
export function hostedLimitsRaised(before, after) {
  const raised = [];
  for (const name of FIRST_LOAD) {
    const was = before?.sizes?.[name]?.limit;
    const now = after?.sizes?.[name]?.limit;
    if (!was || !now) continue;
    const minified = (now.minified ?? 0) - (was.minified ?? 0);
    const gzipped = (now.gzipped ?? 0) - (was.gzipped ?? 0);
    if (minified > 0 || gzipped > 0) raised.push({ budget: name, minified, gzipped });
  }
  return raised;
}
