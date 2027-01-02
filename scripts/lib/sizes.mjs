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
 * moves a limit or a base. A limit past the rule's is written as
 * `raised: { limit, why, by }`, approved by the owner (`judgeRaised`), and
 * any change to an entry's base, limit or raise — or an entry taken away —
 * carries a changeset that names the entry and says the bytes
 * (`limitChanges`, `scripts/require-changeset.mjs`).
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
  if (entry.raised !== undefined) judgeRaised(where, entry);
}

/**
 * A RAISE IS SAID, NOT HIDDEN IN A BASE. A limit past the rule's is
 * `raised: { limit, why, by }` beside the rule's own `limit`: at least the
 * rule's limit in every size it holds, why in a sentence, and who approved
 * it (`by`: the owner is the one asked when something would pass a limit).
 * The rule's `limit` and the `base` stay as counted.
 */
function judgeRaised(where, entry) {
  const { raised } = entry;
  if (!raised || typeof raised !== "object") throw new Error(`${where} has a raise that is not { limit, why, by }`);
  const sizes = Object.entries(raised.limit ?? {});
  if (sizes.length === 0) throw new Error(`${where} has a raise with no limit`);
  for (const [size, bytes] of sizes) {
    if (!SIZES.includes(size) || !Number.isInteger(bytes) || bytes <= 0) throw new Error(`${where} must say its raised limit ${size} as a whole number of bytes above 0`);
  }
  for (const size of Object.keys(entry.limit)) {
    if (!(raised.limit[size] >= entry.limit[size])) throw new Error(`${where} is raised to ${raised.limit[size]} B ${size}, under the rule's ${entry.limit[size]}: a raise is never a lowering`);
  }
  if (typeof raised.why !== "string" || raised.why.trim().length < 20) throw new Error(`${where} is raised with no reason: say why in a sentence (\`why\`)`);
  if (typeof raised.by !== "string" || raised.by.trim().length < 2) throw new Error(`${where} is raised without saying who approved it (\`by\`)`);
}

/** The limit an entry holds to: its raise where it has one, the rule's otherwise. */
export const heldLimit = (entry) => ({ ...(entry.raised?.limit ?? entry.limit) });

let cached;
/** The sizes in the tree, read once. */
export const sizesInTree = () => (cached ??= readSizes());

/** A budget's limit, `{ minified, gzipped }` as far as it holds each; a budget with no entry fails, naming the file. */
export function limitOf(name, sizes = sizesInTree()) {
  const entry = sizes.sizes?.[name];
  if (!entry) throw new Error(`"${name}" has no limit in scripts/sizes.json: add its entry (\`node scripts/write-sizes.mjs --add\` counts one from its size now)`);
  return heldLimit(entry);
}

/** Where a budget's warning starts, when it has one apart from its limit (Cloud's worker). */
export const warnAtOf = (name, sizes = sizesInTree()) => (sizes.sizes?.[name]?.warnAt ? { ...sizes.sizes[name].warnAt } : undefined);

/**
 * The file with a release's measures: each entry's `measured` moves to
 * `previous` and the new one takes its place; limits, bases and reasons
 * stay as they are. A budget measured with no entry is refused: the
 * release never writes a limit, and a new entry is a reviewed pull
 * request's (`--add`). An entry nothing measured is kept as it was.
 */
export function withMeasured(sizes, measures, version) {
  const unknown = Object.keys(measures).filter((name) => !sizes.sizes?.[name]);
  if (unknown.length > 0) throw new Error(`${unknown.map((name) => `"${name}"`).join(", ")} ${unknown.length === 1 ? "has" : "have"} no entry in scripts/sizes.json: the release writes no limit; add it in a pull request (\`node scripts/write-sizes.mjs --add\`)`);
  const next = { ...sizes, previous: sizes.measured ?? sizes.base, measured: version, sizes: {} };
  for (const [name, entry] of Object.entries(sizes.sizes ?? {})) {
    const now = measures[name];
    next.sizes[name] = now ? { ...entry, measured: pick(now), previous: entry.measured ?? entry.base } : entry;
  }
  return next;
}

/**
 * The file with an entry for each measured budget it lacks, and nothing
 * else changed. A name the file had at the merge base (`before`) is
 * refused: its limit was counted once, and counting it again from today's
 * size would reset it unseen. Put its entry back instead.
 */
export function withAdded(sizes, measures, version, { before } = {}) {
  const back = Object.keys(measures).filter((name) => !sizes.sizes?.[name] && before?.sizes?.[name]);
  if (back.length > 0) throw new Error(`${back.map((name) => `"${name}"`).join(", ")} had an entry at the merge base: put it back as it was; --add counts only a budget that never had one`);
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
  for (const [name, entry] of Object.entries(sizes.sizes)) lines.push(`| ${name} | ${pair(entry.previous)} | ${pair(entry.measured)} | ${pair(heldLimit(entry))} | ${entry.raised ? `raised: ${entry.raised.why} (${entry.raised.by})` : entry.reason} |`);
  return `${lines.join("\n")}\n`;
}

/** A number of bytes as a changeset says it: "1.2 KB". */
const kbOf = (bytes) => `${(Math.abs(bytes) / 1024).toFixed(1)} KB`;

/** Bytes, minified and gzipped, as a changeset says them: "1.2 KB" and "0.4 KB gzipped"; a size that does not move says nothing. */
export function bytesSaid({ minified, gzipped }) {
  return [minified ? kbOf(minified) : null, gzipped ? `${kbOf(gzipped)} gzipped` : null].filter(Boolean);
}

const sameJson = (a, b) => JSON.stringify(a ?? null) === JSON.stringify(b ?? null);
const minus = (now = {}, was = {}) => ({ minified: (now.minified ?? 0) - (was.minified ?? 0), gzipped: (now.gzipped ?? 0) - (was.gzipped ?? 0) });

/**
 * What a change does to the limits, from the file at the merge base to the
 * file after it, each with what its changeset must say (`said`), beside
 * its name:
 *
 *   - an entry taken away: that it is "removed" — a budget renamed is one
 *     removed and one added, so its limit is never reset unseen;
 *   - an entry added: the limit it holds, in bytes;
 *   - an entry whose base, limit or raise moved: the bytes its held limit
 *     moves, and the bytes its base moves (a base edited under a raise
 *     moves no held limit, and is still said).
 *
 * A measure the release writes is none of these. With no file before
 * (main predates it) there is nothing to compare.
 */
export function limitChanges(before, after) {
  if (!before?.sizes) return [];
  const changes = [];
  for (const [name, was] of Object.entries(before.sizes)) {
    const now = after?.sizes?.[name];
    if (!now) {
      changes.push({ budget: name, kind: "removed", said: ["removed"] });
      continue;
    }
    if (sameJson(was.base, now.base) && sameJson(was.limit, now.limit) && sameJson(was.raised, now.raised)) continue;
    const held = minus(heldLimit(now), heldLimit(was));
    const base = minus(now.base, was.base);
    changes.push({ budget: name, kind: "changed", ...held, base, said: [...bytesSaid(held), ...bytesSaid(base).filter((one) => !bytesSaid(held).includes(one))] });
  }
  for (const [name, now] of Object.entries(after?.sizes ?? {})) {
    if (before.sizes[name]) continue;
    const limit = heldLimit(now);
    changes.push({ budget: name, kind: "added", ...minus(limit), said: bytesSaid(limit) });
  }
  return changes;
}

/** A budget's name as a changeset names it: quoted or in backticks, so a shorter name is never credited with a longer one's words. */
const namedIn = (text, name) => [`"${name}"`, `\`${name}\``, `“${name}”`].some((quoted) => text.includes(quoted));

/** The changes a changeset's words leave unsaid: each must name its entry, quoted, and say everything its `said` lists, in one changeset. */
export function unsaidLimitChanges(changes, texts) {
  return changes.filter((change) => !texts.some((text) => namedIn(text, change.budget) && change.said.every((said) => text.includes(said))));
}
