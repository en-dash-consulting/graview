#!/usr/bin/env node
/**
 * LONG TEXT ON A RECORD'S PAGE (FR-146, FR-147, FR-148).
 *
 * Graview Cloud, on Nick's "Farm Bureau POM Workshop": a deliverable holds
 * an email drafted in full — a `text` field `draft` of about three
 * thousand characters, its paragraphs, a numbered list and two bulleted
 * lists written as `\n` and `\n\n` — and a `string` field `subject`. The
 * record drew the draft as one continuous block (the line breaks
 * collapsed), in a value column a third of the page wide under "Status",
 * "Summary" and "Due" in the same style, and its facts in the order the
 * record's keys happened to be written (Status, Summary, Due, Draft,
 * Subject line) rather than the order the kind declares them; nothing
 * could set that order.
 *
 * The app is a document mounted the way Cloud mounts one — the embed on a
 * host's page that is the app, built with esbuild from the workspace's
 * sources (`scripts/fixtures/long-text/workshop.gdd.json`): the
 * deliverable as Cloud's chat declared it (due, name, status, summary,
 * subject, draft), the email's record written in the order Cloud wrote it,
 * and a place, "Email to Todd", whose cards say `{draft}` in a text block.
 * On the routed record page (at 390 and 1280 wide) and the scene's record
 * (at 1280), in three engines and both schemes, it asks:
 *
 *   the draft keeps its paragraphs and its lists — ten paragraphs, a
 *   numbered list of four, bulleted lists of six — drawn as <p>, <ol> and
 *   <ul>; its value spans the record's width with its label above it;
 *   the facts follow the kind's declared order (Due, Status, Summary,
 *   Subject line, Draft); and, with `kinds.deliverable.page` set to put the
 *   subject and the draft first and the dates under "Schedule", they
 *   follow that, the rest under "Details";
 *
 *   editing the draft in place opens a text area that holds every line
 *   break, is as tall as the text, is named for the field; adding a
 *   paragraph and saving puts it in the store with the others intact,
 *   and the page draws eleven paragraphs;
 *
 *   a place's card that says `{draft}` in a text block keeps the
 *   paragraphs and lists too.
 *
 * MARKDOWN IN A TEXT FIELD (FR-180). Graview Cloud's Roadmap keeps its
 * briefs as Markdown in a text field, and the Briefs list drew each body
 * whole with the syntax showing, and the record page too. A second
 * document (`scripts/fixtures/long-text/roadmap.gdd.json`) declares
 * `body: {"type": "text", "format": "markdown"}` and holds the real relay
 * briefs, one that uses every mark, and one that is hostile. On the routed
 * face at 1440 and 390 wide, in both schemes, it asks:
 *
 *   a Markdown body renders as prose with no syntax showing — headings,
 *   lists, a table, code, emphasis and a link drawn as elements, and not
 *   one "**", "##", "```" or "](" in what a person reads;
 *
 *   a list row says a text field as one excerpt line with no Markdown
 *   syntax — the brief's first block or sentence, the rest left to its
 *   page;
 *
 *   hostile Markdown runs nothing — a script, an image's handler, a
 *   javascript: or data: link, a frame, an anchor's own handler: none
 *   runs, none is drawn as markup, no link leaves the web, and a very long
 *   word or line of code widens nothing.
 *
 * A LONG LIST DRAWS ONLY WHAT IS NEAR THE SCREEN (Graview HQ
 * feature:f-long-list-draws-near-the-screen). Nick, on HQ itself: its
 * Briefs (about three hundred, each a long Markdown body) and its
 * Changelog (a worker view drawing every release) lagged, every row drawn
 * and kept however far it was scrolled past. The same document with
 * `many=300` (and `many=1200`) holds that many briefs, and as many
 * releases a worker view draws as the releases' list page, every release
 * a row of its own in an `<ol data-window>`. At a desk and at a phone
 * whose main thread is four times slower (Chromium, which can throttle and
 * count long tasks), on React's production build as a host ships it, it
 * asks:
 *
 *   the rows drawn stay near the screen — at the top, the middle and the
 *   foot, at three hundred and at twelve hundred, a bounded number of the
 *   list's rows are in the page, and the view's far rows hold their
 *   height and nothing else;
 *
 *   scrolling the whole of either from top to foot takes no long task over
 *   50 ms;
 *
 *   the keyboard reaches every row: the arrows from the first box to the
 *   last, End to the last, and Tab through every row's link in order, the
 *   view's too; a row says its place in the whole list (`aria-posinset`
 *   of `aria-setsize`), and the view's list keeps every item;
 *
 *   and finding in the page and printing reach every row: Cmd/Ctrl-F and
 *   `beforeprint` draw the whole list, and a press after Find, or
 *   `afterprint`, draws near the screen again.
 *
 * A LONG STATUS BOARD SHOWS AND SCROLLS QUICKLY ON A PHONE (Graview HQ
 * feature:f-status-board-quick-on-a-phone). On a copy of HQ, 2,119
 * records, a phone took about a second to show the stage board and held
 * its scroll. `doc=board&many=2000` is HQ's board
 * (`scripts/fixtures/long-text/board.gdd.json`): two thousand features
 * in four stages, most shipped, each a summary of a paragraph or two, the
 * acts that move them HQ's own named steps. Come to from the home by the
 * press on its link, at a desk and on the phone four times slower, on
 * React's production build, it asks:
 *
 *   the board shows in under half a second on the phone, from the press
 *   to the first frame its cards are in;
 *
 *   scrolling it from top to foot takes no long task over 50 ms;
 *
 *   only the cards near the screen are in the page, and each says its
 *   place in its whole column (`aria-posinset` of `aria-setsize`, the
 *   column's count);
 *
 *   and at a desk, Tab reaches every card, column by column in order, and
 *   Cmd/Ctrl-F and `beforeprint` draw every card, near the screen again
 *   after.
 *
 *   node scripts/verify-long-text.mjs [--engine=chromium|webkit|firefox] [--quick] [--shots=<dir>] [--probe] [--long-lists[=desk|phone]] [--board[=desk|phone]]
 */
import { createServer } from "node:http";
import { existsSync, mkdirSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import { createRequire } from "node:module";
import { tmpdir } from "node:os";
import { dirname, join, resolve } from "node:path";
import { fileURLToPath } from "node:url";
import { ENGINES, launchEngine } from "./lib/engine.mjs";
import { graviewSources } from "./lib/graview-sources.mjs";
import { at, portFor } from "./lib/ports.mjs";
import { vacant } from "./lib/serve.mjs";
import { settled } from "./lib/settled.mjs";

const repoRoot = resolve(dirname(fileURLToPath(import.meta.url)), "..");
const asked = process.argv.find((arg) => arg.startsWith("--engine="))?.slice("--engine=".length);
const QUICK = process.argv.includes("--quick") || process.env["GRAVIEW_QUICK"] === "1";
const engines = asked ? [asked] : QUICK ? ["chromium"] : ENGINES;
const SCHEMES = QUICK ? ["light"] : ["light", "dark"];
/** `--shots=<dir>`: each screen, for a person to look at. */
const SHOTS = process.argv.find((arg) => arg.startsWith("--shots="))?.slice("--shots=".length);
const PROBE = process.argv.includes("--probe");
/** `--long-lists`: only the long lists, for measuring them (the other claims then fail, unasked). */
const LONG_ONLY = process.argv.some((arg) => arg === "--long-lists" || arg.startsWith("--long-lists="));
/** `--long-lists=phone`: only that screen's. */
const LONG_SCREEN = process.argv.find((arg) => arg.startsWith("--long-lists="))?.slice("--long-lists=".length);
/** `--board`: only the long status board (`--board=phone`: only that screen's), for measuring it (the other claims then fail, unasked). */
const BOARD_ONLY = process.argv.some((arg) => arg === "--board" || arg.startsWith("--board="));
const BOARD_SCREEN = process.argv.find((arg) => arg.startsWith("--board="))?.slice("--board=".length);
const WORKSHOP = resolve(repoRoot, "scripts/fixtures/long-text/workshop.gdd.json");
const WORKSHOP_SEED = resolve(repoRoot, "scripts/fixtures/long-text/workshop.seed.json");
const ROADMAP = resolve(repoRoot, "scripts/fixtures/long-text/roadmap.gdd.json");
const ROADMAP_SEED = resolve(repoRoot, "scripts/fixtures/long-text/roadmap.seed.json");
const BOARD = resolve(repoRoot, "scripts/fixtures/long-text/board.gdd.json");
/** The screens Markdown is read on (FR-180): a desk and a phone. */
const MARKDOWN_SCREENS = [
  { width: 1440, height: 900 },
  { width: 390, height: 844 },
];
/** What a row says of each brief's body: its first block, or its words up to about 100 characters with an ellipsis (FR-180). */
const EXCERPTS = {
  "brief-0128": "0.1.28 answers your brief after 0.1.27: FR-170, in capabilities().shipped.",
  "brief-markdown": "Markdown in a text field…",
};
const SEED = JSON.parse(readFileSync(WORKSHOP_SEED, "utf8"));
const EMAIL = SEED.nodes.find((node) => node.id === "email");
/** What the draft holds, counted from the text itself: blocks split on blank lines. */
const BLOCKS = EMAIL.draft.split(/\n{2,}/);
const LISTED = (marker) => BLOCKS.filter((block) => block.split("\n").every((line) => marker.test(line)));
const PARAGRAPHS = BLOCKS.length - LISTED(/^\d+\.\s/).length - LISTED(/^[-*]\s/).length;
const NUMBERED = LISTED(/^\d+\.\s/).reduce((count, block) => count + block.split("\n").length, 0);
const BULLETED = LISTED(/^[-*]\s/).reduce((count, block) => count + block.split("\n").length, 0);
/**
 * The facts in the kind's declared order. The scene's record leaves out the
 * name, which is its heading and the control that renames it; the routed
 * page lists it among the facts.
 */
// The name is the heading, renamed where it stands, and not said again among the facts (Roadmap f-facts-by-type) — on both faces now.
const DECLARED = { pages: ["Due", "Status", "Summary", "Subject line", "Draft"], graview: ["Due", "Status", "Summary", "Subject line", "Draft"] };
/** The page the `page=1` variant declares: the subject and the draft first, the dates under "Schedule", the rest under "Details". */
const PAGE = { fields: ["subject", "draft"], groups: [{ title: "Schedule", fields: ["due", "status"] }] };
const PAGED = { pages: ["Subject line", "Draft", "Schedule", "Due", "Status", "Details", "Summary"], graview: ["Subject line", "Draft", "Schedule", "Due", "Status", "Details", "Summary"] };
const ADDED = "P.S. I will bring the drainage district's maps on the thirtieth.";

const SCREENS = [
  { face: "pages", width: 390, height: 844 },
  { face: "pages", width: 1280, height: 800 },
  { face: "graview", width: 1280, height: 800 },
];

const report = { at: new Date().toISOString(), engines, schemes: SCHEMES, screens: SCREENS, expected: { paragraphs: PARAGRAPHS, numbered: NUMBERED, bulleted: BULLETED, declared: DECLARED, paged: PAGED }, checks: {} };

/*
 * THE CHANGELOG, A WORKER VIEW OF EVERY RELEASE (Graview HQ
 * feature:f-long-list-draws-near-the-screen): the releases' list page, each
 * release a row of its own with its notes, in a list the host draws near
 * the screen (`data-window`).
 */
const CHANGELOG_MANIFEST = { name: "changelog", title: "Changelog", attach: "release", cardinality: "many", replaces: "page", reads: { kinds: ["release"] } };
const CHANGELOG_SOURCE = `graview.style("ol{list-style:none;margin:0;padding:0}li{padding:14px 0;border-bottom:1px solid var(--graview-edge)}h3{margin:0 0 6px;font-size:1.1rem}p{margin:6px 0;line-height:1.5}");
graview.onProps((props) => graview.render(graview.html\`<ol data-window aria-label="Every release">\${props.nodes.filter((node) => node.kind === "release").map((release) => graview.html\`<li data-key="\${release.id}"><h3><a data-record="\${release.id}">\${release.title}</a></h3>\${String(release.notes ?? "").split("\\n\\n").map((said) => graview.html\`<p>\${said}</p>\`)}</li>\`)}</ol>\`));`;
/** The most rows of a long list in the page at once: a tall phone's screen and its margins, never the list. */
const NEAR_ROWS_MOST = 160;
/** How many features HQ's stage board holds, about: a copy of HQ held 2,119 records. */
const BOARD_MANY = 2000;
/** Where the board is: the place its lens is, on the app's bar. */
const BOARD_PATH = "/places/stages";
/** A board's stages, as the fixture writes them: one feature in ten each considering, planned and building, the rest shipped. */
const BOARD_STAGE_OF = (id) => ["shipped", "shipped", "shipped", "shipped", "shipped", "shipped", "considering", "planned", "building", "shipped"][Number(id.slice("feature-".length)) % 10];
/** The most cards of a long board in the page at once: a screen and its margins in each column side by side, never the board. */
const BOARD_CARDS_MOST = 240;
/** How long a phone may take to show the board, from the press on its link: under half a second. */
const BOARD_SHOWN_MOST = 500;
/** The long lists asked at: HQ's three hundred, and four times as many. */
const MANY = [300, 1200];
/** Where a long list is scrolled: a desk, and a phone four times slower (Chromium's throttle). */
const LONG_SCREENS = [
  { name: "desk", width: 1440, height: 900, slow: 1 },
  { name: "phone", width: 390, height: 844, slow: 4 },
];

const HOST_PAGE = `<!doctype html><html lang="en"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width, initial-scale=1"><title>The workshop</title>
<style>body{margin:0;font:16px/1.4 Georgia,serif;background:#faf8f2;color:#222}</style></head>
<body><div id="app"></div><script type="module">import(new URLSearchParams(location.search).has("many") ? "/prod/entry.js" : "/entry.js");</script></body></html>`;

/** The host's page: the page IS the app, as Cloud's shell mounts it. */
async function buildHost() {
  const require = createRequire(import.meta.url);
  const esbuild = require("esbuild");
  const out = mkdtempSync(join(tmpdir(), "graview-long-text-host-"));
  const options = {
    stdin: {
      contents: `
        import { mount } from "@graview/embed";
        import { registerWorkerView } from "@graview/guest/host/views";
        import { compileDocumentWithoutCheck } from "@graview/core/document";
        import workshop from ${JSON.stringify(WORKSHOP)};
        import workshopSeed from ${JSON.stringify(WORKSHOP_SEED)};
        import roadmap from ${JSON.stringify(ROADMAP)};
        import roadmapSeed from ${JSON.stringify(ROADMAP_SEED)};
        import board from ${JSON.stringify(BOARD)};
        const asked = new URLSearchParams(location.search);
        /* "doc=roadmap": the briefs, Markdown in a text field (FR-180). */
        const briefs = asked.get("doc") === "roadmap";
        let seed = briefs ? roadmapSeed : workshopSeed;
        let document_ = briefs ? roadmap : workshop;
        /* "many=N": N long briefs, and N releases the changelog view draws (Graview HQ feature:f-long-list-draws-near-the-screen). */
        const many = briefs ? Number(asked.get("many") ?? 0) : 0;
        if (many > 0) {
          const kept = roadmapSeed.nodes.filter((node) => node.id !== "brief-hostile");
          const said = kept.map((node) => node.body.split(/\\n{2,}/).filter((block) => /^[A-Za-z]/.test(block)).slice(0, 4));
          seed = {
            nodes: [
              ...Array.from({ length: many }, (_, at) => ({ ...kept[at % kept.length], id: \`brief-\${String(at).padStart(4, "0")}\`, title: \`\${String(at + 1).padStart(4, "0")} \${kept[at % kept.length].title}\` })),
              ...Array.from({ length: many }, (_, at) => ({ id: \`release-\${String(at).padStart(4, "0")}\`, kind: "release", title: \`0.\${Math.floor(at / 50)}.\${at % 50}\`, notes: said[at % said.length].join("\\n\\n") })),
            ],
            edges: [],
          };
          document_ = { ...roadmap, kinds: { ...roadmap.kinds, release: { noun: "release", plural: "releases", fields: { title: { type: "string", required: true }, notes: { type: "text" } } } } };
        }
        /*
         * "doc=board&many=N": Graview HQ's stage board, N features in four
         * columns, as many shipped as HQ's are, each a summary of a
         * paragraph or two (Graview HQ feature:f-status-board-quick-on-a-phone).
         */
        if (asked.get("doc") === "board") {
          const count = Number(asked.get("many") ?? 2000);
          const bodies = roadmapSeed.nodes.filter((node) => node.id !== "brief-hostile").map((node) => node.body.split(/\\n{2,}/).filter((block) => /^[A-Za-z]/.test(block)).slice(0, 2).join("\\n\\n"));
          const stages = ["shipped", "shipped", "shipped", "shipped", "shipped", "shipped", "considering", "planned", "building", "shipped"];
          const priorities = ["now", "next", "later", undefined];
          seed = {
            nodes: Array.from({ length: count }, (_, at) => ({ id: \`feature-\${String(at).padStart(4, "0")}\`, kind: "feature", name: \`\${String(at + 1).padStart(4, "0")} A feature the framework was asked for\`, summary: bodies[at % bodies.length], stage: stages[at % stages.length], ...(priorities[at % 4] ? { priority: priorities[at % 4] } : {}) })),
            edges: [],
          };
          document_ = board;
        }
        /* "page": the kind's page says its own order and a group (FR-148). */
        if (asked.get("page") === "1") document_ = { ...document_, kinds: { ...document_.kinds, deliverable: { ...document_.kinds.deliverable, page: ${JSON.stringify(PAGE)} } } };
        const compiled = compileDocumentWithoutCheck(document_, { today: () => "2026-10-08" });
        if (!compiled.ok) {
          window.__failed = compiled.findings.map((finding) => finding.message).join("; ");
          window.__ready = true;
        } else {
          window.__handle = mount(document.getElementById("app"), {
            // The routed face and its scene, which this harness holds: an embed draws the one face unless told otherwise.
            sceneUnderPages: false,
            app: compiled.app,
            seed,
            face: asked.get("face") === "graview" ? "graview" : "pages",
            routing: "address",
            principal: { kind: "human", id: "u:owner", roles: ["owner"] },
            label: compiled.app.name,
            heading: 1,
            height: "100dvh",
            fonts: false,
            studio: false,
            ...(many > 0 ? { views: (schema, registry) => registerWorkerView(registry, { manifest: ${JSON.stringify(CHANGELOG_MANIFEST)}, worker: { source: ${JSON.stringify(CHANGELOG_SOURCE)} } }) } : {}),
          });
          window.__handle.drawn().then(() => { window.__ready = true; });
        }`,
      resolveDir: resolve(repoRoot, "packages/embed"),
      loader: "js",
    },
    bundle: true,
    splitting: true,
    format: "esm",
    platform: "browser",
    outdir: out,
    entryNames: "entry",
    define: { "process.env.NODE_ENV": '"development"' },
    plugins: [graviewSources(repoRoot)],
    logLevel: "silent",
  };
  await esbuild.build(options);
  /* The long lists are timed as a host ships them: React's production build (`/prod/`), which `many=` loads. */
  await esbuild.build({ ...options, outdir: join(out, "prod"), define: { "process.env.NODE_ENV": '"production"' } });
  writeFileSync(join(out, "index.html"), HOST_PAGE);
  const host = createServer((request, response) => {
    const path = decodeURIComponent((request.url ?? "/").split("?")[0]).replace(/^\/+/, "") || "index.html";
    const file = join(out, path);
    const script = path.endsWith(".js");
    if (!file.startsWith(out) || (script && !existsSync(file))) {
      response.writeHead(404);
      response.end();
      return;
    }
    // Every address that is no script is the one page, as a host whose page is the app answers it.
    response.writeHead(200, { "content-type": script ? "text/javascript" : "text/html" });
    response.end(readFileSync(script ? file : join(out, "index.html")));
  });
  await vacant(portFor("long-text-host"));
  await new Promise((ready) => host.listen(portFor("long-text-host"), ready));
  return { stop: () => (host.close(), rmSync(out, { recursive: true, force: true })) };
}

/**
 * The record's facts as drawn: where they are, the draft's value and its
 * label, what the value is made of, and the order the labels read in.
 * Runs in the page.
 */
function measure({ face, recordId }) {
  const shown = (element) => {
    if (!element) return false;
    const box = element.getBoundingClientRect();
    if (box.width < 2 || box.height < 2) return false;
    for (let at = element; at; at = at.parentElement) {
      const style = getComputedStyle(at);
      if (style.display === "none" || style.visibility === "hidden") return false;
    }
    return true;
  };
  const rect = (element) => {
    const box = element.getBoundingClientRect();
    return { left: Math.round(box.left), top: Math.round(box.top), right: Math.round(box.right), bottom: Math.round(box.bottom), width: Math.round(box.width) };
  };
  /* A label's words, less a control standing in it (an "Edit" beside the label). */
  const words = (element) => {
    const copy = element.cloneNode(true);
    for (const control of copy.querySelectorAll("button")) control.remove();
    return (copy.textContent ?? "").trim();
  };
  /* The record: the routed page's facts, or the scene's record of it. */
  const record =
    face === "pages"
      ? document.querySelector('[data-testid="record-fields"]')
      : document.querySelector(`[data-graview-view="${CSS.escape(recordId)}"] [data-graview-fields]`)?.closest("[data-graview-view]");
  /* The width the record has to give: the routed page's facts, or the scene's record's frame less its padding. */
  const room = (() => {
    if (!record) return null;
    if (face === "pages") return rect(record);
    const frame = [...record.children].find((child) => !child.classList.contains("graview-kind-tag") && shown(child)) ?? record;
    const style = getComputedStyle(frame);
    const box = rect(frame);
    const left = box.left + parseFloat(style.paddingLeft) + parseFloat(style.borderLeftWidth);
    const right = box.right - parseFloat(style.paddingRight) - parseFloat(style.borderRightWidth);
    return { left: Math.round(left), right: Math.round(right), width: Math.round(right - left) };
  })();
  const fields = face === "pages" ? record : record?.querySelector("[data-graview-fields]");
  /* The draft's value: what holds its words, whatever drew it. */
  const holders = fields ? [...fields.querySelectorAll("dd")].filter((dd) => (dd.textContent ?? "").includes("Thank you for two good days")) : [];
  const value = holders[holders.length - 1] ?? null;
  /* Its label: the term the value is the definition of. */
  const label = (() => {
    if (!value) return null;
    for (let at = value.previousElementSibling; at; at = at.previousElementSibling) if (at.tagName === "DT") return at;
    const row = value.parentElement;
    return row ? [...row.children].find((child) => child.tagName === "DT") ?? null : null;
  })();
  /* The order the facts read in: each term, and each heading over a group of them, as a person meets them. */
  const order = fields
    ? [...fields.querySelectorAll("dt, [data-graview-field-group]")].filter(shown).map((one) => (one.matches("[data-graview-field-group]") ? one.getAttribute("data-graview-field-group") : words(one)))
    : [];
  const valueBox = value ? rect(value) : null;
  const labelBox = label ? rect(label) : null;
  /* Lines the draft's first paragraph takes: a value that kept its breaks has more blocks than lines of one. */
  return {
    found: Boolean(record && value),
    order,
    room,
    valueBox,
    labelBox,
    label: label ? words(label) : null,
    paragraphs: value ? [...value.querySelectorAll("p")].filter(shown).length : 0,
    numbered: value ? [...value.querySelectorAll("ol > li")].filter(shown).length : 0,
    bulleted: value ? [...value.querySelectorAll("ul > li")].filter(shown).length : 0,
    /* The first item of the numbered list, as the reader sees it numbered. */
    olStart: value?.querySelector("ol")?.getAttribute("start") ?? null,
    whiteSpace: value ? getComputedStyle(value).whiteSpace : null,
    spans: Boolean(room && valueBox && valueBox.width >= room.width * 0.9),
    above: Boolean(labelBox && valueBox && labelBox.bottom <= valueBox.top + 1 && Math.abs(labelBox.left - valueBox.left) <= 2),
  };
}

/** The place's cards: a text block that says `{draft}`. Runs in the page. */
function measureCards() {
  const texts = [...document.querySelectorAll(".graview-spec-text")].filter((one) => (one.textContent ?? "").includes("Thank you for two good days"));
  const one = texts[0];
  return {
    found: Boolean(one),
    paragraphs: one ? one.querySelectorAll("p").length : 0,
    numbered: one ? one.querySelectorAll("ol > li").length : 0,
    bulleted: one ? one.querySelectorAll("ul > li").length : 0,
  };
}

/** A brief's Markdown body as drawn on its page (FR-180). Runs in the page. */
function measureMarkdown() {
  const value = document.querySelector('[data-graview-long="body"]');
  const drawn = value?.querySelector("[data-graview-markdown]") ?? null;
  const read = drawn?.innerText ?? value?.innerText ?? "";
  const count = (selector) => (drawn ? drawn.querySelectorAll(selector).length : 0);
  return {
    found: Boolean(value),
    markdown: Boolean(drawn),
    headings: count("h3, h4, h5, h6"),
    items: count("li"),
    tables: count("table"),
    blocks: count("pre"),
    code: count("code"),
    strong: count("strong"),
    emphasis: count("em"),
    quotes: count("blockquote"),
    links: drawn ? [...drawn.querySelectorAll("a")].map((link) => link.getAttribute("href")) : [],
    syntax: (read.match(/\*\*|^#{1,6} |```|\]\(|^\s*\|?\s*:?-{2,}\s*\||`/gm) ?? []).slice(0, 6),
  };
}

/** What hostile Markdown did (FR-180). Runs in the page. */
function measureHostile() {
  const value = document.querySelector('[data-graview-long="body"]');
  const drawn = value?.querySelector("[data-graview-markdown]") ?? null;
  const within = drawn ? [...drawn.querySelectorAll("*")] : [];
  return {
    found: Boolean(drawn),
    pwned: window.__pwned ?? null,
    markup: within.filter((element) => /^(SCRIPT|IMG|IFRAME|OBJECT|EMBED|STYLE|FORM|INPUT|SVG|VIDEO|AUDIO|LINK|META)$/i.test(element.tagName)).map((element) => element.tagName),
    handlers: within.flatMap((element) => [...element.attributes].map((attribute) => attribute.name).filter((name) => name.startsWith("on"))),
    links: [...(drawn?.querySelectorAll("a") ?? [])].map((link) => link.getAttribute("href")).filter((href) => !/^(?:https?:\/\/|mailto:)/i.test(href ?? "")),
    words: (drawn?.innerText ?? "").includes("<b>entities stay words</b>"),
    wider: document.documentElement.scrollWidth > window.innerWidth + 1,
  };
}

/** Each brief's row on the Briefs list: what its glance says, and in how many lines (FR-180). Runs in the page. */
function measureRows(ids) {
  return ids.map((id) => {
    const row = [...document.querySelectorAll('.graview-row, [data-testid="record-row"]')].find((one) => one.querySelector(`a[href$="/briefs/${id}"]`));
    const glance = row?.querySelector('.graview-row-glance, [data-testid="record-glance"]') ?? null;
    const said = glance?.textContent ?? "";
    const lines = glance ? Math.round(glance.getBoundingClientRect().height / parseFloat(getComputedStyle(glance).lineHeight)) : 0;
    return { id, found: Boolean(glance), said, lines, breaks: /\n/.test(said), syntax: (said.match(/\*\*|##|```|`|\]\(/g) ?? []).slice(0, 4) };
  });
}

/**
 * A long list's rows as the page holds them: the routed list's records
 * drawn, and the changelog view's items, filled or holding a far row's
 * height. Runs in the page.
 */
function measureLong() {
  // The view's list, found once: walking the page at every step would be the main thread's work the scroll is timed by.
  if (!window.__windowed?.isConnected) {
    const roots = [document];
    for (let at = 0; at < roots.length; at++) for (const element of roots[at].querySelectorAll("*")) if (element.shadowRoot) roots.push(element.shadowRoot);
    window.__windowed = roots.map((root) => root.querySelector("ol[data-window]")).find(Boolean) ?? null;
  }
  const windowed = window.__windowed;
  const items = windowed ? [...windowed.children] : [];
  const rows = [...document.querySelectorAll(".graview-list [data-graview-record]")];
  return {
    rows: rows.length,
    set: rows[0]?.getAttribute("aria-setsize") ?? null,
    placed: rows.every((row) => row.getAttribute("aria-posinset") !== null),
    items: items.length,
    filled: items.filter((item) => item.childElementCount > 0).length,
  };
}

/**
 * The status board's cards as the page holds them: how many are drawn, and
 * each column's — the count its heading says, and the place each card
 * says it has in it. Runs in the page.
 */
function measureBoard() {
  const board = document.querySelector('[data-testid="columns-lens"]');
  const cards = board ? [...board.querySelectorAll("[data-graview-listed]")] : [];
  const columns = board
    ? [...board.querySelectorAll("[data-graview-column]")].map((column) => {
        const held = [...column.querySelectorAll("[data-graview-listed]")];
        return { value: column.getAttribute("data-graview-column"), count: Number(column.querySelector('[data-testid="columns-count"]')?.textContent ?? 0), set: held[0]?.getAttribute("aria-setsize") ?? null };
      })
    : [];
  return { cards: cards.length, columns, placed: cards.every((card) => card.getAttribute("aria-posinset") !== null && card.getAttribute("aria-setsize") !== null) };
}

const host = await buildHost();
const errors = [];
const seen = { record: [], paged: [], edited: [], cards: [], markdown: [], rows: [], hostile: [], near: [], scrolled: [], keyboard: [], found: [], board: [], boardKeyboard: [], boardFound: [] };
let browser;
try {
  for (const engine of engines) {
    browser = await launchEngine(engine, { headless: !process.argv.includes("--headed") });
    for (const scheme of LONG_ONLY || BOARD_ONLY ? [] : SCHEMES) {
      const open = async (path, query, viewport) => {
        const context = await browser.newContext({ viewport, colorScheme: scheme });
        const page = await context.newPage();
        page.on("pageerror", (error) => errors.push(`${engine} ${scheme} ${path}?${query}: ${error.message}`));
        await page.goto(`${at("long-text-host")}${path}?${query}`, { waitUntil: "load" });
        await page.waitForFunction(() => window.__ready === true, null, { timeout: 60_000 });
        const failed = await page.evaluate(() => window.__failed ?? null);
        if (failed) errors.push(`${engine} ${scheme} ${path}?${query}: the document did not compile: ${failed}`);
        await settled(page, { most: 1500 });
        return { page, failed, close: () => context.close() };
      };
      for (const screen of SCREENS) {
        const viewport = { width: screen.width, height: screen.height };
        const where = screen.face === "pages" ? "/deliverables/email" : `/places/overview#focus=email`;
        const shot = async (page, name) => {
          if (!SHOTS || engine !== engines[0]) return;
          mkdirSync(SHOTS, { recursive: true });
          await page.screenshot({ path: join(SHOTS, `${engine}-${scheme}-${screen.face}-${screen.width}-${name}.png`), fullPage: screen.face === "pages" });
        };
        {
          const { page, close } = await open(where.split("#")[0], `face=${screen.face}${where.includes("#") ? `#${where.split("#")[1]}` : ""}`, viewport);
          const measured = await page.evaluate(measure, { face: screen.face, recordId: EMAIL.id });
          if (PROBE) process.stdout.write(`${engine} ${scheme} ${screen.face} ${screen.width}: ${JSON.stringify(measured)}\n`);
          seen.record.push({ engine, scheme, face: screen.face, width: screen.width, ...measured });
          await shot(page, "record");
          /*
           * EDITED IN PLACE: the draft's own control opens a text area; a
           * paragraph is added at its end and saved with the keyboard.
           */
          const edit = { opened: false, named: null, kept: false, tall: false, stored: null, paragraphsAfter: 0 };
          try {
            const control = page.locator('[data-graview-long="draft"] [data-graview-editable], [data-graview-long="draft"] button').first();
            if ((await control.count()) > 0) {
              await control.click();
              const area = page.locator('textarea[data-graview-field="draft"]').first();
              await area.waitFor({ timeout: 5_000 });
              edit.opened = true;
              edit.named = await area.evaluate((element) => element.labels?.[0]?.textContent?.trim() ?? element.getAttribute("aria-label"));
              edit.kept = (await area.inputValue()) === EMAIL.draft;
              edit.tall = await area.evaluate((element) => element.getBoundingClientRect().height >= element.scrollHeight - 2 && element.getBoundingClientRect().height > 200);
              if (PROBE) process.stdout.write(`${engine} textarea: ${JSON.stringify(await area.evaluate((element) => ({ height: element.getBoundingClientRect().height, scroll: element.scrollHeight, client: element.clientHeight, style: element.style.height })))}\n`);
              await shot(page, "editing");
              await area.evaluate((element) => element.setSelectionRange(element.value.length, element.value.length));
              await area.press("Enter");
              await area.press("Enter");
              await area.pressSequentially(ADDED);
              await area.press("Control+Enter");
              await settled(page, { most: 600 });
              edit.stored = await page.evaluate((id) => window.__handle.store.graph.getNode(id)?.draft ?? null, EMAIL.id);
              edit.paragraphsAfter = (await page.evaluate(measure, { face: screen.face, recordId: EMAIL.id })).paragraphs;
              await shot(page, "edited");
            }
          } catch (error) {
            edit.error = String(error.message ?? error).split("\n")[0];
          }
          seen.edited.push({ engine, scheme, face: screen.face, width: screen.width, ...edit, storedRight: edit.stored === `${EMAIL.draft}\n\n${ADDED}` });
          await close();
        }
        {
          const { page, close } = await open(where.split("#")[0], `face=${screen.face}&page=1${where.includes("#") ? `#${where.split("#")[1]}` : ""}`, viewport);
          const measured = await page.evaluate(measure, { face: screen.face, recordId: EMAIL.id });
          seen.paged.push({ engine, scheme, face: screen.face, width: screen.width, order: measured.order, found: measured.found });
          await shot(page, "paged");
          await close();
        }
        if (screen.face === "pages") {
          const { page, close } = await open("/places/email-to-todd", "face=pages", viewport);
          seen.cards.push({ engine, scheme, width: screen.width, ...(await page.evaluate(measureCards)) });
          await shot(page, "cards");
          await close();
        }
      }
      /* MARKDOWN IN A TEXT FIELD (FR-180): the briefs, on a desk and a phone. */
      for (const screen of MARKDOWN_SCREENS) {
        const viewport = { width: screen.width, height: screen.height };
        const shot = async (page, name) => {
          if (!SHOTS || engine !== engines[0]) return;
          mkdirSync(SHOTS, { recursive: true });
          await page.screenshot({ path: join(SHOTS, `${engine}-${scheme}-markdown-${screen.width}-${name}.png`), fullPage: true });
          // The record's facts whole, however far the page's own scroller runs.
          const facts = page.locator('[data-testid="record-fields"]');
          if ((await facts.count()) > 0) await facts.first().screenshot({ path: join(SHOTS, `${engine}-${scheme}-markdown-${screen.width}-${name}-facts.png`) }).catch(() => undefined);
        };
        const drawn = (page) => page.waitForSelector('[data-graview-long="body"] [data-graview-markdown]', { timeout: 10_000 }).catch(() => undefined);
        for (const id of ["brief-markdown", "brief-0128"]) {
          const { page, close } = await open(`/briefs/${id}`, "doc=roadmap&face=pages", viewport);
          await drawn(page);
          seen.markdown.push({ engine, scheme, width: screen.width, id, ...(await page.evaluate(measureMarkdown)) });
          await shot(page, `record-${id}`);
          await close();
        }
        {
          const { page, close } = await open("/briefs", "doc=roadmap&face=pages", viewport);
          for (const row of await page.evaluate(measureRows, Object.keys(EXCERPTS))) seen.rows.push({ engine, scheme, width: screen.width, ...row, expected: EXCERPTS[row.id] });
          await shot(page, "list");
          await close();
        }
        {
          const { page, close } = await open("/briefs/brief-hostile", "doc=roadmap&face=pages", viewport);
          const dialogs = [];
          page.on("dialog", (dialog) => {
            dialogs.push(dialog.message());
            void dialog.dismiss();
          });
          await drawn(page);
          await settled(page, { most: 500 });
          seen.hostile.push({ engine, scheme, width: screen.width, dialogs, ...(await page.evaluate(measureHostile)) });
          await shot(page, "record-hostile");
          await close();
        }
      }
    }
    /* A LONG LIST, NEAR THE SCREEN (Graview HQ feature:f-long-list-draws-near-the-screen). */
    for (const screen of BOARD_ONLY ? [] : LONG_SCREENS) {
      if ((screen.slow > 1 && engine !== "chromium") || (LONG_SCREEN && screen.name !== LONG_SCREEN)) continue;
      for (const many of MANY) {
        if (many > 300 && screen.slow > 1) continue;
        for (const path of ["/briefs", "/releases"]) {
          const context = await browser.newContext({ viewport: { width: screen.width, height: screen.height } });
          const page = await context.newPage();
          const where = `${engine} ${screen.name} ${path} ${many}`;
          page.on("pageerror", (error) => errors.push(`${where}: ${error.message}`));
          if (engine === "chromium") {
            await page.addInitScript(() => {
              window.__long = [];
              new PerformanceObserver((list) => {
                for (const entry of list.getEntries()) window.__long.push(Math.round(entry.duration));
              }).observe({ type: "longtask", buffered: true });
            });
          }
          await page.goto(`${at("long-text-host")}${path}?doc=roadmap&face=pages&many=${many}`, { waitUntil: "load" });
          await page.waitForFunction(() => window.__ready === true, null, { timeout: 120_000 });
          const view = path === "/releases";
          /*
           * The list drawn — or the changelog view stopped, the app's own list
           * drawn in its place: said in the claims, by the reason the host gave,
           * rather than waited on until the run times out with no claim named.
           */
          const drew = await page
            .waitForFunction(
              (view) => {
                const stopped = document.querySelector("[data-worker-view-failed]")?.getAttribute("data-worker-view-failed");
                if (view && stopped) return { stopped };
                const listed = view ? [...document.querySelectorAll("*")].some((one) => one.shadowRoot?.querySelector("ol[data-window] li")) : document.querySelector(".graview-list [data-graview-record]");
                return listed ? { stopped: null } : false;
              },
              view,
              { timeout: 60_000 },
            )
            .then((handle) => handle.jsonValue())
            .catch((error) => ({ stopped: `never drawn: ${String(error?.message ?? error).split("\n")[0]}` }));
          if (drew.stopped) {
            seen.near.push({ engine, screen: screen.name, path, many, stopped: drew.stopped, most: 0, steps: 0 });
            await context.close();
            continue;
          }
          await settled(page, { most: 4000 });
          /* The pointer has been over the list: what a row's hover fetches once (the selection bar's code) is fetched before the scroll is timed. */
          const box0 = page.locator("[data-graview-choose-box]").first();
          if (!view && (await box0.count()) > 0) {
            await box0.hover({ force: true }).catch(() => undefined);
            await settled(page, { most: 2000 });
          }
          /* Chromium's own count of the main thread's time (Performance.getMetrics), before and after the scroll. */
          const cdp = engine === "chromium" ? await page.context().newCDPSession(page) : undefined;
          await cdp?.send("Performance.enable");
          const metrics = async () => Object.fromEntries(((await cdp?.send("Performance.getMetrics"))?.metrics ?? []).map(({ name, value }) => [name, value]));
          if (screen.slow > 1) await cdp.send("Emulation.setCPUThrottlingRate", { rate: screen.slow });
          const before = await metrics();
          /* `--probe`: where the main thread's time went while scrolling, by function. */
          /* `--probe`: Chromium's own timeline of the scroll, for the tasks over 50 ms. */
          const traced = [];
          if (PROBE && cdp) {
            cdp.on("Tracing.dataCollected", ({ value }) => traced.push(...value));
            await cdp.send("Tracing.start", { categories: "devtools.timeline,disabled-by-default-devtools.timeline", transferMode: "ReportEvents" });
          }
          if (PROBE && cdp) {
            await cdp.send("Profiler.enable");
            await cdp.send("Profiler.setSamplingInterval", { interval: 200 });
            await cdp.send("Profiler.start");
          }
          /* What drawing it cost: its long tasks until it settled, and the elements in the page. */
          const load = engine === "chromium" ? await page.evaluate(() => window.__long) : [];
          const elements = await page.evaluate(() => document.querySelectorAll("*").length);
          await page.evaluate(() => {
            window.__long = [];
            window.__frames = [];
            let last = performance.now();
            const tick = (now) => {
              window.__frames.push(Math.round(now - last));
              last = now;
              if (!window.__framesStop) requestAnimationFrame(tick);
            };
            requestAnimationFrame(tick);
          });
          /* Scrolled from top to foot by the wheel, as a person does, the rows counted at every step. */
          const box = await page.evaluate(() => ({ x: Math.round(innerWidth / 2), y: Math.round(innerHeight / 2) }));
          await page.mouse.move(box.x, box.y);
          const counts = [await page.evaluate(measureLong)];
          let still = 0;
          let last = -1;
          for (let step = 0; step < 4000 && still < 3; step++) {
            await page.mouse.wheel(0, screen.height * 0.8);
            await page.evaluate(() => new Promise((done) => requestAnimationFrame(() => requestAnimationFrame(done))));
            const now = await page.evaluate(measureLong);
            counts.push(now);
            // Where the list has scrolled to: whatever scrolls under the wheel, found once.
            const top = await page.evaluate(() => {
              window.__scrollers ??= [document.scrollingElement, ...document.querySelectorAll("*")].filter((one) => one === document.scrollingElement || (one.scrollHeight > one.clientHeight + 4 && /(auto|scroll)/.test(getComputedStyle(one).overflowY)));
              return Math.round(Math.max(...window.__scrollers.map((one) => one.scrollTop)));
            });
            still = top === last ? still + 1 : 0;
            last = top;
          }
          const long = engine === "chromium" ? await page.evaluate(() => window.__long) : [];
          const frames = await page.evaluate(() => ((window.__framesStop = true), window.__frames.slice(1)));
          const sorted = [...frames].sort((a, b) => a - b);
          const frame = { p95: sorted[Math.floor(sorted.length * 0.95)] ?? 0, most: sorted[sorted.length - 1] ?? 0, over50: frames.filter((ms) => ms > 50).length, count: frames.length };
          const after = await metrics();
          if (PROBE && cdp) {
            const ended = new Promise((done) => cdp.once("Tracing.tracingComplete", done));
            await cdp.send("Tracing.end");
            await ended;
            const main = traced.filter((event) => event.ph === "X" && event.dur);
            for (const task of main.filter((event) => event.name === "RunTask" && event.dur > 50_000)) {
              const sum = new Map();
              for (const event of traced) if (event.pid === task.pid && event.tid === task.tid && event !== task && event.ts >= task.ts && event.ts <= task.ts + task.dur && event.dur) sum.set(event.name, (sum.get(event.name) ?? 0) + event.dur);
              process.stdout.write(`${engine} ${screen.name} ${path} ${many} task ${Math.round(task.dur / 1000)}ms: ${[...sum].sort((a, b) => b[1] - a[1]).slice(0, 12).map(([name, us]) => `${name} ${(us / 1000).toFixed(1)}`).join(", ")}\n`);
            }
            const { profile } = await cdp.send("Profiler.stop");
            const self = new Map();
            const byId = new Map(profile.nodes.map((node) => [node.id, node]));
            profile.samples.forEach((id, at) => {
              const frame = byId.get(id).callFrame;
              const name = `${frame.functionName || "(anonymous)"} ${frame.url.split("/").pop()}:${frame.lineNumber}`;
              self.set(name, (self.get(name) ?? 0) + (profile.timeDeltas[at] ?? 0) / 1000);
            });
            const top = [...self].filter(([name]) => !/^\((idle|program|garbage collector)\)/.test(name)).sort((a, b) => b[1] - a[1]).slice(0, 12);
            process.stdout.write(`${engine} ${screen.name} ${path} ${many} profile: ${top.map(([name, ms]) => `${name} ${Math.round(ms)}ms`).join(" | ")}\n`);
          }
          const spent = Object.fromEntries(["TaskDuration", "LayoutDuration", "RecalcStyleDuration", "ScriptDuration"].map((name) => [name, Math.round(((after[name] ?? 0) - (before[name] ?? 0)) * 1000)]));
          spent.nodes = after.Nodes ?? null;
          if (screen.slow > 1) await cdp.send("Emulation.setCPUThrottlingRate", { rate: 1 });
          const most = Math.max(...counts.map((one) => (view ? one.filled : one.rows)));
          const end = counts[counts.length - 1];
          seen.near.push({ engine, screen: screen.name, path, many, most, steps: counts.length, items: end.items, set: end.set, placed: end.placed });
          if (engine === "chromium") seen.scrolled.push({ engine, screen: screen.name, path, many, long, over: long.filter((ms) => ms > 50), frame, spent, elements, loadLong: { count: load.length, most: Math.max(0, ...load), total: load.reduce((sum, ms) => sum + ms, 0) } });
          if (PROBE) process.stdout.write(`${where}: most ${most} of ${many}, ${counts.length} steps, ${elements} elements, load long tasks ${load.length} (most ${Math.max(0, ...load)} ms, ${load.reduce((sum, ms) => sum + ms, 0)} ms in all), scroll long tasks ${JSON.stringify(long)}, frames ${JSON.stringify(frame)}, main thread while scrolling ${JSON.stringify(spent)}\n`);
          /* The keyboard, the finding and the printing, at a desk, at three hundred. */
          if (screen.slow === 1 && many === 300) {
            // Back to the top, whatever scrolls: the window, or the box the app scrolls in.
            await page.evaluate(() => {
              for (const one of [document.scrollingElement, ...document.querySelectorAll("*")]) if (one && one.scrollTop > 0) one.scrollTop = 0;
            });
            await page.evaluate(() => new Promise((done) => requestAnimationFrame(() => requestAnimationFrame(() => requestAnimationFrame(done)))));
            const reached = { arrows: [], tabs: [], end: null };
            if (!view) {
              await page.locator("[data-graview-choose-box]").first().focus();
              const boxOn = () => page.evaluate(() => document.activeElement?.getAttribute("data-graview-choose-box") ?? null);
              reached.arrows.push(await boxOn());
              for (let at = 1; at < many; at++) {
                await page.keyboard.press("ArrowDown");
                reached.arrows.push(await boxOn());
              }
              await page.keyboard.press("Home");
              await page.keyboard.press("End");
              reached.end = await boxOn();
              // Back to the first row, as Home takes the keyboard there, and Tab from its name.
              await page.keyboard.press("Home");
              await page.evaluate(() => new Promise((done) => requestAnimationFrame(() => requestAnimationFrame(done))));
              await page.locator(`[data-graview-record="${reached.arrows[0]}"] .graview-row-title`).focus();
              const linkOn = () => page.evaluate(() => document.activeElement?.closest("[data-graview-record]")?.getAttribute("data-graview-record") ?? null);
              reached.tabs.push(await linkOn());
              for (let at = 1; at < many; at++) {
                await page.keyboard.press("Tab");
                reached.tabs.push(await linkOn());
              }
            } else {
              const linkOn = () => page.evaluate(() => {
                let at = document.activeElement;
                while (at?.shadowRoot?.activeElement) at = at.shadowRoot.activeElement;
                return at?.closest?.("li")?.getAttribute("data-key") ?? null;
              });
              await page.evaluate(() => {
                const root = [...document.querySelectorAll("*")].find((one) => one.shadowRoot?.querySelector("ol[data-window]"))?.shadowRoot;
                root?.querySelector("ol[data-window] a")?.focus();
              });
              reached.tabs.push(await linkOn());
              for (let at = 1; at < many; at++) {
                await page.keyboard.press("Tab");
                reached.tabs.push(await linkOn());
              }
            }
            const order = (list) => list.every((id, at) => id !== null && (at === 0 || id > list[at - 1]));
            seen.keyboard.push({ engine, path, many, arrows: view ? null : new Set(reached.arrows).size, arrowsInOrder: view ? null : order(reached.arrows), end: reached.end, last: view ? null : reached.arrows[reached.arrows.length - 1], tabs: new Set(reached.tabs).size, tabsInOrder: order(reached.tabs), stray: reached.tabs.filter((id, at) => id === null || (at > 0 && id <= reached.tabs[at - 1])).slice(0, 4) });
            /* Finding in the page, then a press; printing, then done. */
            const count = async () => {
              const one = await page.evaluate(measureLong);
              return view ? one.filled : one.rows;
            };
            await page.mouse.click(4, Math.round(screen.height / 2));
            await page.keyboard.press(engine === "webkit" ? "Meta+f" : "Control+f");
            await settled(page, { most: 1500 });
            const finding = await count();
            await page.mouse.click(4, Math.round(screen.height / 2));
            await settled(page, { most: 1500 });
            const after = await count();
            await page.evaluate(() => dispatchEvent(new Event("beforeprint")));
            const printing = await count();
            await page.evaluate(() => dispatchEvent(new Event("afterprint")));
            await settled(page, { most: 1500 });
            const printed = await count();
            seen.found.push({ engine, path, many, finding, after, printing, printed });
          }
          await context.close();
        }
      }
    }
    /* A LONG STATUS BOARD, SHOWN AND SCROLLED ON A PHONE (Graview HQ feature:f-status-board-quick-on-a-phone). */
    for (const screen of LONG_ONLY ? [] : LONG_SCREENS) {
      if ((screen.slow > 1 && engine !== "chromium") || (BOARD_SCREEN && screen.name !== BOARD_SCREEN)) continue;
      const context = await browser.newContext({ viewport: { width: screen.width, height: screen.height } });
      const page = await context.newPage();
      const where = `${engine} ${screen.name} board ${BOARD_MANY}`;
      page.on("pageerror", (error) => errors.push(`${where}: ${error.message}`));
      if (engine === "chromium") {
        await page.addInitScript(() => {
          window.__long = [];
          new PerformanceObserver((list) => {
            for (const entry of list.getEntries()) window.__long.push(Math.round(entry.duration));
          }).observe({ type: "longtask", buffered: true });
        });
      }
      await page.goto(`${at("long-text-host")}/?doc=board&face=pages&many=${BOARD_MANY}`, { waitUntil: "load" });
      await page.waitForFunction(() => window.__ready === true, null, { timeout: 120_000 });
      await settled(page, { most: 4000 });
      const cdp = engine === "chromium" ? await page.context().newCDPSession(page) : undefined;
      if (screen.slow > 1) await cdp.send("Emulation.setCPUThrottlingRate", { rate: screen.slow });
      /*
       * SHOWN: from the press on the board's link in the app's bar until the
       * first frame its cards are in, as a person comes to it from the home.
       */
      const shown = await page.evaluate(
        (path) =>
          new Promise((done) => {
            window.__long = [];
            const link = [...document.querySelectorAll("a[href]")].find((one) => new URL(one.href, location.href).pathname === path);
            // A board the home already drew (its picture of the place) is not the board's page: only one drawn after the press counts.
            const before = new Set(document.querySelectorAll('[data-testid="columns-lens"]'));
            const drawnNow = () => location.pathname === path && [...document.querySelectorAll('[data-testid="columns-lens"]')].some((board) => !before.has(board) && board.querySelector("[data-graview-listed]"));
            const asked = performance.now();
            const look = () => (drawnNow() ? done({ ms: Math.round(performance.now() - asked), link: Boolean(link) }) : performance.now() - asked > 60_000 ? done({ ms: null, link: Boolean(link) }) : requestAnimationFrame(look));
            if (link) link.click();
            else {
              history.pushState(null, "", `${path}${location.search}`);
              dispatchEvent(new PopStateEvent("popstate"));
            }
            requestAnimationFrame(look);
          }),
        BOARD_PATH,
      );
      await settled(page, { most: 4000 });
      const showing = engine === "chromium" ? await page.evaluate(() => window.__long) : [];
      const elements = await page.evaluate(() => document.querySelectorAll("*").length);
      await page.evaluate(() => {
        window.__long = [];
        window.__frames = [];
        let last = performance.now();
        const tick = (now) => {
          window.__frames.push(Math.round(now - last));
          last = now;
          if (!window.__framesStop) requestAnimationFrame(tick);
        };
        requestAnimationFrame(tick);
      });
      /* Scrolled from top to foot by the wheel, as a person does, the cards counted at every step. */
      await page.mouse.move(Math.round(screen.width / 2), Math.round(screen.height / 2));
      const counts = [await page.evaluate(measureBoard)];
      let still = 0;
      let last = -1;
      for (let step = 0; step < 4000 && still < 3; step++) {
        await page.mouse.wheel(0, screen.height * 0.8);
        await page.evaluate(() => new Promise((done) => requestAnimationFrame(() => requestAnimationFrame(done))));
        counts.push(await page.evaluate(measureBoard));
        const top = await page.evaluate(() => {
          window.__scrollers ??= [document.scrollingElement, ...document.querySelectorAll("*")].filter((one) => one === document.scrollingElement || (one.scrollHeight > one.clientHeight + 4 && /(auto|scroll)/.test(getComputedStyle(one).overflowY)));
          return Math.round(Math.max(...window.__scrollers.map((one) => one.scrollTop)));
        });
        still = top === last ? still + 1 : 0;
        last = top;
      }
      const long = engine === "chromium" ? await page.evaluate(() => window.__long) : [];
      const frames = await page.evaluate(() => ((window.__framesStop = true), window.__frames.slice(1)));
      const sorted = [...frames].sort((a, b) => a - b);
      const frame = { p95: sorted[Math.floor(sorted.length * 0.95)] ?? 0, most: sorted[sorted.length - 1] ?? 0, over50: frames.filter((ms) => ms > 50).length, count: frames.length };
      if (screen.slow > 1) await cdp.send("Emulation.setCPUThrottlingRate", { rate: 1 });
      // Each column as the scroll found it: its count, and the whole the cards drawn in it said they were of.
      const columns = counts[counts.length - 1].columns.map((column) => ({ ...column, set: counts.map((one) => one.columns.find((other) => other.value === column.value)?.set ?? null).find((set) => set !== null) ?? null }));
      seen.board.push({ engine, screen: screen.name, many: BOARD_MANY, shown: shown.ms, link: shown.link, showing, long, over: long.filter((ms) => ms > 50), frame, elements, steps: counts.length, most: Math.max(...counts.map((one) => one.cards)), columns, placed: counts.every((one) => one.placed) });
      if (PROBE) process.stdout.write(`${where}: shown in ${shown.ms} ms (link ${shown.link}), long tasks showing ${JSON.stringify(showing)}, ${elements} elements, most ${Math.max(...counts.map((one) => one.cards))} cards, ${counts.length} steps, scroll long tasks ${JSON.stringify(long)}, frames ${JSON.stringify(frame)}, columns ${JSON.stringify(columns)}\n`);
      /* The keyboard, the finding and the printing, at a desk. */
      if (screen.slow === 1) {
        await page.evaluate(() => {
          for (const one of [document.scrollingElement, ...document.querySelectorAll("*")]) if (one && one.scrollTop > 0) one.scrollTop = 0;
        });
        await page.evaluate(() => new Promise((done) => requestAnimationFrame(() => requestAnimationFrame(() => requestAnimationFrame(done)))));
        const cardOn = () => page.evaluate(() => (document.activeElement?.closest('[data-testid="columns-lens"]') ? document.activeElement.closest("[data-graview-listed]")?.getAttribute("data-graview-listed") ?? "" : null));
        await page.locator('[data-testid="columns-lens"] [data-graview-listed] .graview-spec-item-link').first().focus();
        const reached = [];
        for (let press = 0; press < BOARD_MANY * 3; press++) {
          const id = await cardOn();
          if (id === null) break;
          if (id && reached[reached.length - 1] !== id) reached.push(id);
          await page.keyboard.press("Tab");
        }
        const inOrder = (list) => list.every((id, at) => at === 0 || id > list[at - 1]);
        // The board reads column by column: each column's cards in the graph's order, the columns in the field's.
        const byColumn = await page.evaluate(() => Object.fromEntries([...document.querySelectorAll('[data-testid="columns-lens"] [data-graview-column]')].map((column) => [column.getAttribute("data-graview-column"), Number(column.querySelector('[data-testid="columns-count"]')?.textContent ?? 0)])));
        const runs = [];
        for (const id of reached) {
          const stage = BOARD_STAGE_OF(id);
          if (runs[runs.length - 1]?.stage !== stage) runs.push({ stage, ids: [] });
          runs[runs.length - 1].ids.push(id);
        }
        seen.boardKeyboard.push({ engine, many: BOARD_MANY, tabs: new Set(reached).size, columns: runs.map((run) => ({ stage: run.stage, cards: run.ids.length, inOrder: inOrder(run.ids) })), counted: byColumn, stray: reached.filter((id) => !/^feature-\d{4}$/.test(id)).slice(0, 4) });
        const count = async () => (await page.evaluate(measureBoard)).cards;
        await page.mouse.click(4, Math.round(screen.height / 2));
        await page.keyboard.press(engine === "webkit" ? "Meta+f" : "Control+f");
        await settled(page, { most: 1500 });
        const finding = await count();
        await page.mouse.click(4, Math.round(screen.height / 2));
        await settled(page, { most: 1500 });
        const after = await count();
        await page.evaluate(() => dispatchEvent(new Event("beforeprint")));
        const printing = await count();
        await page.evaluate(() => dispatchEvent(new Event("afterprint")));
        await settled(page, { most: 1500 });
        const printed = await count();
        seen.boardFound.push({ engine, many: BOARD_MANY, finding, after, printing, printed });
      }
      await context.close();
    }
    await browser.close();
    browser = undefined;
  }
} finally {
  await browser?.close();
  host.stop();
}

const screensPer = SCREENS.length * SCHEMES.length * engines.length;
const all = (list, count, held) => list.length === count && list.every(held);
const brief = (list, keys) => list.map((one) => Object.fromEntries([["engine", one.engine], ["scheme", one.scheme], ["face", one.face], ["width", one.width], ...keys.map((key) => [key, one[key]])]));
const sameList = (a, b) => a.length === b.length && a.every((one, index) => one === b[index]);

report.checks.theDraftKeepsItsParagraphsAndLists = {
  seen: brief(seen.record, ["found", "paragraphs", "numbered", "bulleted", "olStart"]),
  ok: all(seen.record, screensPer, (one) => one.found && one.paragraphs === PARAGRAPHS && one.numbered === NUMBERED && one.bulleted === BULLETED),
};
report.checks.theDraftSpansTheRecordsWidth = {
  seen: brief(seen.record, ["room", "valueBox", "spans"]),
  ok: all(seen.record, screensPer, (one) => one.spans),
};
report.checks.theDraftsLabelStandsAboveIt = {
  seen: brief(seen.record, ["label", "labelBox", "valueBox", "above"]),
  ok: all(seen.record, screensPer, (one) => one.label === "Draft" && one.above),
};
report.checks.theFactsFollowTheDeclaredOrder = {
  seen: brief(seen.record, ["order"]),
  ok: all(seen.record, screensPer, (one) => sameList(one.order, DECLARED[one.face])),
};
report.checks.theFactsFollowTheKindsPageWithTheRestUnderDetails = {
  seen: brief(seen.paged, ["found", "order"]),
  ok: all(seen.paged, screensPer, (one) => one.found && sameList(one.order, PAGED[one.face])),
};
report.checks.theDraftIsEditedInATextAreaThatKeepsItsLines = {
  seen: brief(seen.edited, ["opened", "named", "kept", "tall", "error"]),
  ok: all(seen.edited, screensPer, (one) => one.opened && one.kept && one.tall && one.named === "Draft"),
};
report.checks.aParagraphAddedInPlaceIsStoredWithTheOthers = {
  seen: brief(seen.edited, ["storedRight", "paragraphsAfter"]),
  ok: all(seen.edited, screensPer, (one) => one.storedRight && one.paragraphsAfter === PARAGRAPHS + 1),
};
report.checks.aCardsTextBlockKeepsTheParagraphsAndLists = {
  seen: seen.cards,
  ok: all(seen.cards, 2 * SCHEMES.length * engines.length, (one) => one.found && one.paragraphs === PARAGRAPHS && one.numbered === NUMBERED && one.bulleted === BULLETED),
};
const markdownScreens = MARKDOWN_SCREENS.length * SCHEMES.length * engines.length;
const marked = seen.markdown.filter((one) => one.id === "brief-markdown");
const relayed = seen.markdown.filter((one) => one.id === "brief-0128");
report.checks.aMarkdownBodyRendersAsProseWithNoSyntaxShowing = {
  seen: seen.markdown.map(({ engine, scheme, width, id, found, markdown, headings, items, tables, blocks, code, strong, emphasis, quotes, links, syntax }) => ({ engine, scheme, width, id, found, markdown, headings, items, tables, blocks, code, strong, emphasis, quotes, links, syntax })),
  ok:
    all(marked, markdownScreens, (one) => one.found && one.markdown && one.headings === 2 && one.items === 8 && one.tables === 1 && one.blocks === 1 && one.strong >= 1 && one.emphasis >= 1 && one.quotes === 1 && one.links.includes("https://graview.dev/docs/stability") && one.syntax.length === 0) &&
    all(relayed, markdownScreens, (one) => one.found && one.markdown && one.code > 10 && one.items > 10 && one.syntax.length === 0),
};
report.checks.aListRowSaysATextFieldAsOneExcerptLineWithNoMarkdownSyntax = {
  seen: seen.rows,
  ok: all(seen.rows, markdownScreens * Object.keys(EXCERPTS).length, (one) => one.found && one.lines <= 2 && one.said.includes(one.expected) && one.syntax.length === 0 && !one.breaks && !one.said.includes("FR-170: THE PEOPLE KIND") && !one.said.includes("What the framework gives")),
};
report.checks.hostileMarkdownRunsNothing = {
  seen: seen.hostile,
  ok: all(seen.hostile, markdownScreens, (one) => one.found && one.pwned === null && one.dialogs.length === 0 && one.markup.length === 0 && one.handlers.length === 0 && one.links.length === 0 && one.words && !one.wider),
};
const longScreens = LONG_SCREENS.reduce((sum, screen) => sum + (screen.slow > 1 ? (engines.includes("chromium") ? 1 : 0) : engines.length) * MANY.filter((many) => many === 300 || screen.slow === 1).length * 2, 0);
report.checks.aLongListDrawsOnlyTheRowsNearTheScreen = {
  most: NEAR_ROWS_MOST,
  seen: seen.near,
  ok: all(seen.near, longScreens, (one) => one.steps > 3 && one.most > 0 && one.most <= NEAR_ROWS_MOST),
};
report.checks.aLongListSaysItsWholeCount = {
  seen: seen.near.map(({ engine, screen, path, many, set, placed, items, stopped }) => ({ engine, screen, path, many, set, placed, items, ...(stopped ? { stopped } : {}) })),
  ok: all(seen.near, longScreens, (one) => (one.path === "/releases" ? one.items === one.many : one.set === String(one.many) && one.placed)),
};
report.checks.scrollingALongListTakesNoLongTaskOver50ms = {
  seen: seen.scrolled.map(({ engine, screen, path, many, over, long, frame, spent, elements, loadLong }) => ({ engine, screen, path, many, over, longest: Math.max(0, ...long), frame, spent, elements, loadLong })),
  ok: !engines.includes("chromium") || all(seen.scrolled, longScreens - (engines.length - 1) * MANY.length * 2, (one) => one.over.length === 0),
};
report.checks.theKeyboardReachesEveryRowOfALongList = {
  seen: seen.keyboard,
  ok: all(seen.keyboard, engines.length * 2, (one) => one.tabs === one.many && one.tabsInOrder && (one.path === "/releases" || (one.arrows === one.many && one.arrowsInOrder && one.end === one.last))),
};
report.checks.findingAndPrintingReachEveryRowOfALongList = {
  seen: seen.found,
  ok: all(seen.found, engines.length * 2, (one) => one.finding === one.many && one.printing === one.many && one.after <= NEAR_ROWS_MOST && one.printed <= NEAR_ROWS_MOST),
};
/* The board: at a desk in every engine, and on the slow phone in Chromium. */
const boardScreens = engines.length + (engines.includes("chromium") ? 1 : 0);
const boardDesks = engines.length;
report.checks.aLongBoardShowsUnderHalfASecondOnAPhone = {
  most: BOARD_SHOWN_MOST,
  seen: seen.board.map(({ engine, screen, many, shown, link, showing }) => ({ engine, screen, many, shown, link, showing })),
  ok: !engines.includes("chromium") || all(seen.board.filter((one) => one.screen === "phone"), 1, (one) => one.link && one.shown !== null && one.shown < BOARD_SHOWN_MOST),
};
report.checks.scrollingALongBoardTakesNoLongTaskOver50ms = {
  seen: seen.board.filter((one) => one.engine === "chromium").map(({ engine, screen, many, over, long, frame, elements }) => ({ engine, screen, many, over, longest: Math.max(0, ...long), frame, elements })),
  ok: !engines.includes("chromium") || all(seen.board.filter((one) => one.engine === "chromium"), 2, (one) => one.over.length === 0),
};
report.checks.aLongBoardDrawsOnlyTheCardsNearTheScreen = {
  most: BOARD_CARDS_MOST,
  seen: seen.board.map(({ engine, screen, many, most, steps, elements }) => ({ engine, screen, many, most, steps, elements })),
  ok: all(seen.board, boardScreens, (one) => one.steps > 3 && one.most > 0 && one.most <= BOARD_CARDS_MOST),
};
report.checks.aLongBoardsCardsSayTheirPlaceInTheWholeColumn = {
  seen: seen.board.map(({ engine, screen, many, columns, placed }) => ({ engine, screen, many, columns, placed })),
  ok: all(seen.board, boardScreens, (one) => one.placed && one.columns.reduce((sum, column) => sum + column.count, 0) === one.many && one.columns.every((column) => column.set === String(column.count))),
};
report.checks.theKeyboardReachesEveryCardOfALongBoard = {
  seen: seen.boardKeyboard,
  ok: all(seen.boardKeyboard, boardDesks, (one) => one.tabs === one.many && one.stray.length === 0 && one.columns.length === Object.keys(one.counted).length && one.columns.every((column) => column.inOrder && column.cards === one.counted[column.stage])),
};
report.checks.findingAndPrintingReachEveryCardOfALongBoard = {
  seen: seen.boardFound,
  ok: all(seen.boardFound, boardDesks, (one) => one.finding === one.many && one.printing === one.many && one.after <= BOARD_CARDS_MOST && one.printed <= BOARD_CARDS_MOST),
};
report.checks.noPageErrors = { errors, ok: errors.length === 0 };

const failed = Object.entries(report.checks).filter(([, check]) => !check.ok).map(([name]) => name);
report.ok = failed.length === 0;
writeFileSync(resolve(repoRoot, "docs/long-text.json"), `${JSON.stringify(report, null, 2)}\n`);
for (const [name, check] of Object.entries(report.checks)) process.stdout.write(`${check.ok ? "✓" : "✗"} ${name}\n`);
process.stdout.write("wrote docs/long-text.json\n");
if (failed.length > 0) {
  process.stdout.write(`failed: ${failed.join(", ")}\n`);
  process.exit(1);
}
