/**
 * A LARGE APP'S RECORDS, AT A BUSY SOFTWARE FACTORY'S COUNTS.
 *
 * `large-app.gdd.json`'s seed, made the same every run: 1,093 features
 * under 16 areas, 342 briefs, 339 requests, 229 releases, 237 job runs,
 * 83 lessons and 390 leases (eight of them held now, renewed by other
 * sessions while a page is open), with a person, four agents, six jobs and
 * eighteen public rules: 2,764 records and about 4,600 links. Every word
 * is made up here; the counts, the share of each stage and status, and the
 * lengths of names and long text follow a real one's.
 *
 *   import { largeAppSeed, LIVE_LEASES } from "./fixtures/large-app/seed.mjs";
 *   const seed = largeAppSeed(new Date());
 */

const WORDS = (
  "page list view record field link store seat change frame draw open close scroll press type menu bar place board column card row lens " +
  "worker host build batch release brief lease harness budget budget chunk socket state copy kept window phone desk theme brand label " +
  "count sort group filter search find focus keyboard screen reader motion layout paint style token cloud framework agent run job " +
  "rule check claim verdict review test unit branch merge freeze ship deploy staging production version note summary detail request vote"
).split(" ");

/** A small deterministic generator: the same numbers every run. */
function generator(seed) {
  let state = seed >>> 0;
  return () => {
    state = (state * 1664525 + 1013904223) >>> 0;
    return state / 4294967296;
  };
}

/** Counts per kind, as a busy factory's headquarters held them. */
export const COUNTS = { area: 16, person: 1, persona: 4, job: 6, rule: 18, feature: 1093, brief: 342, request: 339, release: 229, "job-run": 237, lesson: 83, lease: 390 };

/** The leases another session holds while a page is open, renewed by the harness: `lease:slot-build-N`. */
export const LIVE_LEASES = Array.from({ length: 8 }, (_, at) => ({ id: `lease:slot-build-${at + 1}`, holder: `worker-${at + 1}` }));

export function largeAppSeed(now = new Date()) {
  const rand = generator(20261211);
  const pick = (list) => list[Math.floor(rand() * list.length)];
  const between = (low, high) => low + Math.floor(rand() * (high - low + 1));
  const sentence = (low, high) => {
    const words = Array.from({ length: between(low, high) }, () => pick(WORDS));
    words[0] = words[0][0].toUpperCase() + words[0].slice(1);
    return `${words.join(" ")}.`;
  };
  /** A name of about `low`–`high` characters. */
  const named = (low, high) => {
    let said = sentence(3, 6).slice(0, -1);
    while (said.length < low) said += ` ${pick(WORDS)}`;
    return said.slice(0, high);
  };
  /** Markdown of about `chars` characters: paragraphs, now and then a list and some code. */
  const markdown = (chars) => {
    const blocks = [];
    let length = 0;
    while (length < chars) {
      const roll = rand();
      const block =
        roll < 0.15
          ? Array.from({ length: between(2, 5) }, () => `- ${sentence(5, 14)}`).join("\n")
          : roll < 0.22
            ? `**${named(10, 30)}**: ${sentence(10, 30)} \`${pick(WORDS)}.${pick(WORDS)}\``
            : Array.from({ length: between(2, 5) }, () => sentence(8, 22)).join(" ");
      blocks.push(block);
      length += block.length + 2;
    }
    return blocks.join("\n\n");
  };
  const day = (daysAgo) => new Date(now.getTime() - daysAgo * 86_400_000).toISOString().slice(0, 10);
  const instant = (msAgo) => new Date(now.getTime() - msAgo).toISOString();

  const nodes = [];
  const edges = [];
  let edgeAt = 0;
  const link = (kind, from, to) => edges.push({ id: `e${++edgeAt}`, kind, from, to });

  // The parts, and who is around.
  const products = ["framework", "framework", "framework", "framework", "framework", "framework", "framework", "framework", "framework", "framework", "framework", "cloud", "cloud", "cloud", "cloud", "ios"];
  const areas = products.map((product, at) => ({ id: `area-${at}`, kind: "area", name: named(4, 18), package: `@scope/${pick(WORDS)}`, product, summary: markdown(between(120, 400)) }));
  nodes.push(...areas);
  nodes.push({ id: "person-owner", kind: "person", name: "The owner" });
  for (let at = 0; at < COUNTS.persona; at++) nodes.push({ id: `persona-${at}`, kind: "persona", name: named(6, 14), rules: sentence(10, 20) });
  const jobs = Array.from({ length: COUNTS.job }, (_, at) => ({ id: `job-${at}`, kind: "job", name: named(12, 30), schedule: "Every few hours", status: "active", purpose: sentence(10, 24), steps: markdown(between(1200, 3000)), lastRun: instant(between(1, 300) * 60_000), lastResult: pick(["ok", "partial", "nothing-new"]) }));
  nodes.push(...jobs);
  for (let at = 0; at < COUNTS.rule; at++) nodes.push({ id: `rule-${at}`, kind: "rule", name: named(14, 40), action: pick(["bring-over", "keep-private", "redact", "ask-owner"]), appliesTo: pick(["release", "feature", "brief", "feedback", "any"]), order: at * 10, status: at < 15 ? "active" : "retired", text: markdown(between(200, 600)) });

  // The features: three in four shipped, the rest spread over the open stages.
  const stageOf = (roll) => (roll < 0.75 ? "shipped" : roll < 0.83 ? "considering" : roll < 0.9 ? "planned" : roll < 0.94 ? "building" : roll < 0.97 ? "waiting" : "deploying");
  const features = Array.from({ length: COUNTS.feature }, (_, at) => {
    const stage = stageOf(rand());
    const layer = pick(["framework", "framework", "framework", "cloud", "cloud", "both", "ios"]);
    const open = stage !== "shipped";
    return {
      id: `feature-${String(at).padStart(4, "0")}`,
      kind: "feature",
      name: named(24, 96),
      stage,
      layer,
      layerWhy: sentence(6, 14),
      summary: markdown(between(300, 1800)),
      ...(open && rand() < 0.8 ? { priority: pick(["now", "next", "later"]) } : {}),
      ...(open ? { revisitBy: day(-between(1, 20)), target: `0.${between(3, 4)}.${between(0, 30)}` } : {}),
      ...(stage === "waiting" ? { waitingFor: markdown(between(200, 700)) } : {}),
    };
  });
  nodes.push(...features);
  for (const [at, feature] of features.entries()) {
    const area = areas.find((one) => (feature.layer === "cloud" ? one.product === "cloud" : one.product !== "cloud") && rand() < 0.3) ?? areas[at % areas.length];
    link("partOf", feature.id, area.id);
    if (at > 40 && rand() < 0.12) link("dependsOn", feature.id, features[at - between(1, 40)].id);
    if (at > 0 && rand() < 0.05) link("pairsWith", feature.id, features[at - 1].id);
  }

  // The releases: each ships a few shipped features of its product, follows the one before.
  const shipped = features.filter((feature) => feature.stage === "shipped");
  let shippedAt = 0;
  const releases = Array.from({ length: COUNTS.release }, (_, at) => {
    const product = at % 3 === 2 ? "cloud" : "framework";
    return { id: `release-${String(at).padStart(3, "0")}`, kind: "release", name: product === "cloud" ? `Cloud ${day(COUNTS.release - at)}` : `0.${Math.floor(at / 60)}.${at % 60}`, product, date: day(Math.floor((COUNTS.release - at) / 2)), state: at < COUNTS.release - 2 ? "published" : "draft", headline: named(40, 120), notes: markdown(between(500, 2000)) };
  });
  nodes.push(...releases);
  for (const [at, release] of releases.entries()) {
    const before = releases.slice(0, at).reverse().find((one) => one.product === release.product);
    if (before) link("follows", release.id, before.id);
    if (release.product === "cloud" && at > 0) link("runs", release.id, releases[at - 1].product === "framework" ? releases[at - 1].id : releases[Math.max(0, at - 2)].id);
    for (let count = between(3, 5); count > 0 && shippedAt < shipped.length; shippedAt++) {
      const feature = shipped[shippedAt];
      if ((release.product === "cloud") !== (feature.layer === "cloud")) continue;
      link("ships", release.id, feature.id);
      count--;
    }
  }

  // The requests: voted, about a part, most of them become a feature.
  for (let at = 0; at < COUNTS.request; at++) {
    const status = pick(["done", "done", "done", "accepted", "open", "declined"]);
    const id = `request-${String(at).padStart(3, "0")}`;
    nodes.push({ id, kind: "request", name: named(20, 90), status, detail: markdown(between(200, 1200)), layer: pick(["framework", "cloud", "unsure"]), type: rand() < 0.2 ? "bug" : "request", ...(status === "open" && rand() < 0.5 ? { priority: pick(["now", "next", "later"]) } : {}) });
    link("about", id, pick(areas).id);
    link("raisedBy", id, "person-owner");
    if (rand() < 0.7) link("votedBy", id, "person-owner");
    if (status !== "open" && status !== "declined") link("became", id, pick(status === "done" ? shipped : features).id);
  }

  // The briefs: one side to the other, after a release, about a feature or two.
  for (let at = 0; at < COUNTS.brief; at++) {
    const from = pick(["framework", "cloud", "cloud", "ios"]);
    const id = `brief-${String(at).padStart(3, "0")}`;
    nodes.push({ id, kind: "brief", name: named(30, 120), from, to: from === "framework" ? "cloud" : "framework", date: day(Math.floor((COUNTS.brief - at) / 4)), state: at < COUNTS.brief - 6 ? "taken" : "sent", body: markdown(between(700, 2600)), ...(rand() < 0.3 ? { frs: `FR-${between(1, 400)}` } : {}) });
    link("after", id, releases[Math.min(releases.length - 1, Math.floor((at / COUNTS.brief) * releases.length))].id);
    for (let count = between(1, 2); count > 0; count--) link("about", id, pick(features).id);
    if (at > 0 && rand() < 0.3) link("answers", id, `brief-${String(at - 1).padStart(3, "0")}`);
  }

  // The runs of each job.
  const runs = Array.from({ length: COUNTS["job-run"] }, (_, at) => ({ id: `job-run-${String(at).padStart(3, "0")}`, kind: "job-run", name: `${named(10, 24)}, run ${at + 1}`, ran: instant((COUNTS["job-run"] - at) * 3_600_000), outcome: pick(["ok", "ok", "nothing-new", "partial", "held"]), added: between(0, 6), updated: between(0, 12), heldBack: between(0, 2), notes: markdown(between(300, 1500)) }));
  nodes.push(...runs);
  for (const [at, run] of runs.entries()) link("runOf", run.id, jobs[at % jobs.length].id);

  // The lessons.
  for (let at = 0; at < COUNTS.lesson; at++) {
    const id = `lesson-${String(at).padStart(2, "0")}`;
    const status = pick(["applied", "applied", "open", "declined"]);
    nodes.push({ id, kind: "lesson", name: named(30, 90), status, layer: pick(["framework", "cloud", "all"]), cost: pick(["minor", "hour"]), where: pick(["skill", "script", "harness", "docs"]), happened: markdown(between(300, 900)), fix: markdown(between(200, 700)), ...(status === "applied" ? { appliedIn: `#${between(100, 999)}` } : {}) });
    link("foundIn", id, pick(runs).id);
    link("lessonFor", id, pick(jobs).id);
  }

  // The leases: one per resource ever held, most long free, eight held now.
  for (let at = 0; at < COUNTS.lease - LIVE_LEASES.length; at++) {
    const feature = features[at % features.length];
    nodes.push({ id: `lease:feature-${feature.id}`, kind: "lease", resource: `feature:${feature.id}`, holder: `worker-${between(10, 99)}`, purpose: sentence(4, 10), doing: "released", acquiredAt: instant(between(2, 60) * 86_400_000), heardAt: instant(between(1, 60) * 86_400_000), expiresAt: "1970-01-01T00:00:00Z", runsOn: "a laptop" });
  }
  for (const live of LIVE_LEASES) nodes.push({ id: live.id, kind: "lease", resource: live.id.slice("lease:".length), holder: live.holder, purpose: sentence(4, 10), doing: sentence(3, 8), acquiredAt: instant(3_600_000), heardAt: instant(120_000), expiresAt: new Date(now.getTime() + 4 * 3_600_000).toISOString(), runsOn: "a laptop" });

  return { nodes, edges };
}
