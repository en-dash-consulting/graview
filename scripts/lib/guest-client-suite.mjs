/**
 * A FRAME GUEST OF A FEW LINES, IN A REAL BROWSER (FR-85–FR-88): the client
 * transport of `scripts/guest-sandbox.mjs`.
 *
 * Graview Cloud serves an owner's uploaded view in a frame whose policy
 * allows inline script and nothing else (`default-src 'none'; script-src
 * 'unsafe-inline'`), so the guest's client cannot be loaded from anywhere:
 * it is inlined. The guest here is a few lines of HTML and the prebuilt
 * client (`@graview/guest/client.js`, GraviewGuest.connect) in a <script>,
 * served from another origin under that policy, and registered in the
 * embed over the offers fixture as a guest view of `package` that reads
 * `offer` and `includes` and is titled "The price sheet"; a second is the
 * home's body. Lin, of the client, may see the packages and only the
 * offers made to her firm.
 *
 * The claims: the inlined client connects under that policy; the guest
 * draws each package's offers, read across kinds, with nothing of the offer
 * Lin may not see in what it was handed (FR-85); it is painted from
 * `props.theme` and pushed the dark theme when the app's toggle goes dark,
 * whatever the system prefers (FR-86); its frame is named by its title and
 * it is a place by that title (FR-87); a press in it asks for an act,
 * applied as Lin through the view; a link in it goes to the record's page;
 * it resizes to what it asks; and a guest attached to the home is the
 * home's body (FR-88).
 */
import { createServer } from "node:http";
import { mkdirSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join, resolve } from "node:path";
import { graviewSources } from "./graview-sources.mjs";
import { lentFont, PNG, PNG_PATH, SVG_A } from "./guest-brand-suite.mjs";

/*
 * Wait inside a frame served under the view's policy by asking from Node.
 * Playwright's waitForFunction polls by evaluating a string in the page,
 * which Firefox counts as eval and the frame's script-src refuses.
 */
async function until(frame, test, timeout = 10_000) {
  for (const end = Date.now() + timeout; Date.now() < end; ) {
    if (await frame.evaluate(test).catch(() => false)) return true;
    await new Promise((done) => setTimeout(done, 100));
  }
  return false;
}

/** Graview Cloud's policy for an uploaded view: inline script, and nothing else to load. */
export const VIEW_POLICY = "default-src 'none'; script-src 'unsafe-inline'; style-src 'unsafe-inline'";

/**
 * The guest, as an owner writes it: the graview-embed skill's worked example
 * (examples/price-sheet.html), with the client inlined where it says so.
 * The harness wraps `connect` to keep what each push handed the guest, so
 * it can say what the guest was never handed; the guest is not changed.
 */
export function priceSheet(repoRoot, client) {
  const example = readFileSync(resolve(repoRoot, "packages/skills/skills/graview-embed/examples/price-sheet.html"), "utf8");
  const recorder = `;(function () { var client = GraviewGuest; window.__seen = []; GraviewGuest = { protocol: client.protocol, connect: function () { var guest = client.connect.apply(client, arguments); guest.subscribe(function (props) { window.__seen.push(props); }); return guest; } }; })();`;
  const placeholder = "<script>/* @graview/guest/client.js, inlined here */</script>";
  if (!example.includes(placeholder)) throw new Error("the worked example no longer says where the client goes");
  return example.replace(placeholder, () => `<script>${client.replace(/<\/script/gi, "<\\/script")}${recorder}</script>`);
}

const FRONT = (client) => `<!doctype html><html lang="en"><head><meta charset="utf-8"><title>Front</title></head><body><h1 id="front">Our packages</h1><ul id="list"></ul>
<script>${client.replace(/<\/script/gi, "<\\/script")}</script>
<script>
GraviewGuest.connect().subscribe((props) => {
  document.getElementById("list").replaceChildren(...props.nodes.map((node) => Object.assign(document.createElement("li"), { textContent: node.label })));
});
</script></body></html>`;

/*
 * A frame guest that draws the app's brand (FR-127): its logo, its name in
 * the display face, its radius — all from props.theme. Cloud's view policy
 * says `default-src 'none'`, which refuses every image, a data: one too;
 * a view that shows the logo is served with `img-src data:` added.
 */
export const MASTHEAD_POLICY = `${VIEW_POLICY}; img-src data:`;
const MASTHEAD = (client) => `<!doctype html><html lang="en"><head><meta charset="utf-8"><title>Masthead</title></head><body><img id="logo" alt=""><h2 id="name" style="border:1px solid">.</h2>
<script>${client.replace(/<\/script/gi, "<\\/script")}</script>
<script>
window.__pushes = 0;
GraviewGuest.connect().subscribe((props) => {
  const theme = props.theme;
  window.__pushes += 1;
  window.__theme = theme;
  if (theme.logo) document.getElementById("logo").src = theme.logo;
  const name = document.getElementById("name");
  name.textContent = theme.name || "";
  name.style.fontFamily = theme.fontDisplay;
  name.style.borderRadius = theme.radius;
});
</script></body></html>`;
/*
 * A frame guest lettered in a face the app lends its views (Roadmap
 * f-faces-lent-to-frames): it names "Rock Face" and loads nothing, and its
 * policy allows `font-src data:` alone, so the face can only have come as a
 * data: font the host read and handed over the port.
 */
export const LETTERING_POLICY = `${VIEW_POLICY}; font-src data:`;
const LETTERING = (client) => `<!doctype html><html lang="en"><head><meta charset="utf-8"><title>Lettering</title>
<style>span { display: inline-block; font-size: 32px; white-space: nowrap } #lent { font-family: "Rock Face", monospace } #mono { font-family: monospace }</style></head>
<body><span id="lent">Granite becomes gneiss</span><br><span id="mono">Granite becomes gneiss</span>
<script>${client.replace(/<\/script/gi, "<\\/script")}</script>
<script>window.__seen = []; GraviewGuest.connect().subscribe((props) => window.__seen.push(props));</script></body></html>`;
/*
 * Two frame guests that grow (Roadmap f-guest-growth-guard), each sized by
 * the client's autoSize and allowed Cloud's 20,000px: one whose page is its
 * own frame's height and a margin (100vh), which only grows with itself, and
 * one whose rows keep coming, 25,000px of them, which really grows.
 */
const TALL = (client) => `<!doctype html><html lang="en"><head><meta charset="utf-8"><title>Tall</title>
<style>html, body { margin: 0 } body { height: 100vh; padding-bottom: 16px; box-sizing: content-box }</style></head><body><p>A page as tall as its frame.</p>
<script>${client.replace(/<\/script/gi, "<\\/script")}</script>
<script>window.__seen = []; const guest = GraviewGuest.connect(); guest.subscribe((props) => window.__seen.push(props)); guest.autoSize();</script></body></html>`;
const LONG = (client) => `<!doctype html><html lang="en"><head><meta charset="utf-8"><title>Long</title>
<style>html, body { margin: 0 } .row { height: 1000px; border-bottom: 1px solid }</style></head><body><div id="rows"></div>
<script>${client.replace(/<\/script/gi, "<\\/script")}</script>
<script>window.__seen = []; const guest = GraviewGuest.connect(); guest.subscribe((props) => window.__seen.push(props)); guest.autoSize();
let rows = 0; const more = setInterval(() => { const row = document.createElement("div"); row.className = "row"; document.getElementById("rows").appendChild(row); if (++rows === 25) clearInterval(more); }, 40);</script></body></html>`;
/*
 * A frame view shaped like Shed Lean-To's 3D model (Graview HQ
 * f-frame-view-autosize-short-on-desk), sized by the client's autoSize at
 * Cloud's 20,000px: a canvas whose height follows the frame's width (88% of
 * it, held between 300 and 640px) and is drawn again on every push and on a
 * resize, `html, body { overflow-x: hidden }`, and below the canvas its
 * buttons, a hint and a list. Its place cut it at the place's frame (at most
 * 760px) on a desk, though the frame had been given all of its height.
 */
const MODEL = (client) => `<!doctype html><html lang="en"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width, initial-scale=1"><title>Model</title>
<style>*{box-sizing:border-box}html,body{margin:0;font:15px/1.45 system-ui,sans-serif;overflow-x:hidden}.wrap{padding:4px;display:grid;gap:14px}.row{display:flex;flex-wrap:wrap;gap:6px;align-items:center}
.cap{margin:0;max-width:68ch}.sheet{border:1px solid;border-radius:8px;overflow:hidden}.stage{position:relative}canvas{display:block;width:100%}.tb{margin:0;padding:9px 12px;border-top:1px solid;font-size:11px}
button{font:inherit;font-size:14px;border:1px solid #999;border-radius:999px;padding:6px 13px;min-height:36px}.nudge{position:absolute;right:8px;bottom:8px;display:flex;gap:4px}.nudge button{width:36px;padding:0}.hint{margin:0;font-size:13px}</style></head>
<body><div class="wrap"><div class="row" id="steps"></div><p class="cap" id="cap"></p>
<div class="sheet"><div class="stage"><canvas id="cv"></canvas><div class="nudge"><button>&#8630;</button><button>&#8631;</button><button>&#9650;</button><button>&#9660;</button></div></div><p class="tb">From the front corner</p></div>
<div class="row"><button>3D</button><button>Front</button><button>Far end</button><button>Top</button><button>See through the roof</button><button>Whole shed</button></div>
<p class="hint">Drag sideways to turn it. Tap a part to see what it is, how it is cut and what holds it up.</p>
<div class="row" id="parts"></div><p id="foot">The foot of the model.</p></div>
<script>${client.replace(/<\/script/gi, "<\\/script")}</script>
<script>window.__seen = []; const guest = GraviewGuest.connect(); guest.autoSize();
const cv = document.getElementById("cv");
function draw() { const W = cv.clientWidth || 600; const H = Math.round(Math.max(300, Math.min(640, W * 0.88))); cv.style.height = H + "px"; const dpr = window.devicePixelRatio || 1; cv.width = Math.round(W * dpr); cv.height = Math.round(H * dpr); const ctx = cv.getContext("2d"); ctx.fillStyle = "#cdb"; ctx.fillRect(0, 0, cv.width, cv.height); }
window.addEventListener("resize", draw);
guest.subscribe((props) => { window.__seen.push(props);
  document.getElementById("steps").replaceChildren(...["Today", "Frame", "Roof", "Lattice", "Bikes and storage"].map((step, i) => Object.assign(document.createElement("button"), { textContent: (i + 1) + ". " + step })));
  document.getElementById("cap").textContent = "The two big bikes hang by a wheel on the end wall. The mud kitchen and its sink stand outside the far end.";
  document.getElementById("parts").replaceChildren(...(props.nodes ?? []).concat(props.nodes ?? []).map((node) => Object.assign(document.createElement("button"), { textContent: node.label })));
  draw(); });</script></body></html>`;
/*
 * A frame view that draws a globe in WebGL (Graview HQ
 * feature:f-frame-view-poster-for-pictures), in a browser that gives it
 * none, as the browser that pictures a place: its page takes WebGL away
 * from its own canvases before the client loads, then asks for WebGL 2 and
 * falls back to WebGL, as three does, and gets neither. Its manifest names a
 * picture the app holds as its poster.
 */
const GLOBE = (client) => `<!doctype html><html lang="en"><head><meta charset="utf-8"><title>Globe</title>
<style>html,body{margin:0}canvas{display:block;width:100%;height:320px}</style></head><body><canvas id="cv"></canvas>
<script>(function () { var asked = HTMLCanvasElement.prototype.getContext; HTMLCanvasElement.prototype.getContext = function (type) { return /webgl/i.test(type) ? null : asked.apply(this, arguments); }; })();</script>
<script>${client.replace(/<\/script/gi, "<\\/script")}</script>
<script>const guest = GraviewGuest.connect(); guest.autoSize();
const cv = document.getElementById("cv"); const gl = cv.getContext("webgl2") || cv.getContext("webgl");
guest.subscribe(() => { if (!gl) document.body.dataset.flat = "no WebGL"; });</script></body></html>`;
const BRANDS = {
  first: { name: "En Dash", logo: SVG_A, typography: { display: "Georgia, 'Times New Roman', serif" }, shape: { radius: 4 } },
  second: { name: "En Dash Consulting", logo: PNG_PATH, typography: { display: "'Courier New', Courier, monospace" }, shape: { radius: 16 } },
};

export async function clientSuite({ repoRoot, build, browser, claim, report, HOST, HOST_PORT, GUEST, GUEST_PORT }) {
  const client = readFileSync(resolve(repoRoot, "packages/guest/client.js"), "utf8");
  const out = mkdtempSync(join(tmpdir(), "graview-guest-client-"));
  const font = lentFont(repoRoot);
  const firstBrand = { ...BRANDS.first, views: { fonts: [{ family: "Rock Face", src: font.path }] } };
  await build({
    stdin: {
      contents: `
import { mount } from "@graview/embed";
import { guestView } from "@graview/guest/host";
import { SCHEMES } from "@graview/core";
import { lin, offersApp, offersSeed } from ${JSON.stringify(resolve(repoRoot, "scripts/fixtures/offers-app.ts"))};
const brands = { first: { ...${JSON.stringify(firstBrand)}, schemes: SCHEMES }, second: { ...${JSON.stringify(BRANDS.second)}, schemes: SCHEMES } };
window.__rebrand = () => window.__handle.setBrand(brands.second);
window.__sizes = {};
window.__held = [];

const asked = new URLSearchParams(location.search);
window.__handle = mount(document.getElementById("app"), {
  // The routed face and its scene, which this harness holds: an embed draws the one face unless told otherwise.
  sceneUnderPages: false,
  app: offersApp,
  seed: offersSeed,
  principal: lin,
  face: "pages",
  ...(asked.get("path") ? { path: asked.get("path") } : {}),
  scheme: "light",
  brand: brands.first,
  label: "Offers",
  heading: false,
  height: "100%",
  fonts: false,
  studio: false,
  views: (schema, registry) => {
    registry.register("package", { cardinality: "many", fidelity: "full" }, guestView({ url: ${JSON.stringify(`${GUEST}/prices.html`)}, name: "prices", title: "The price sheet", reads: { kinds: ["offer"], edges: ["includes"] } }), { title: "The price sheet" });
    registry.register("signal", { cardinality: "many", fidelity: "full" }, guestView({ url: ${JSON.stringify(`${GUEST}/masthead.html`)}, name: "masthead", title: "The masthead" }), { title: "The masthead" });
    registry.register("signal", { cardinality: "many", fidelity: "full" }, guestView({ url: ${JSON.stringify(`${GUEST}/lettering.html`)}, name: "lettering", title: "The lettering", asset: (path) => path }), { title: "The lettering" });
    const grown = (name) => ({ onSize: (height) => (window.__sizes[name] ??= []).push(height), onProblem: (said, problem) => window.__held.push([name, said, problem?.code]), limits: { maxHeight: 20000 } });
    registry.register("signal", { cardinality: "many", fidelity: "full" }, guestView({ url: ${JSON.stringify(`${GUEST}/tall.html`)}, name: "tall", title: "The tall page", ...grown("tall") }), { title: "The tall page" });
    registry.register("signal", { cardinality: "many", fidelity: "full" }, guestView({ url: ${JSON.stringify(`${GUEST}/long.html`)}, name: "long", title: "The long list", ...grown("long") }), { title: "The long list" });
    registry.register("signal", { cardinality: "many", fidelity: "full" }, guestView({ url: ${JSON.stringify(`${GUEST}/model.html`)}, name: "model", title: "The model", ...grown("model") }), { title: "The model" });
    registry.register("signal", { cardinality: "many", fidelity: "full" }, guestView({ url: ${JSON.stringify(`${GUEST}/globe.html`)}, name: "globe", title: "The globe", poster: ${JSON.stringify(PNG_PATH)}, asset: (path) => path, ...grown("globe") }), { title: "The globe" });
    registry.home?.(guestView({ url: ${JSON.stringify(`${GUEST}/front.html`)}, name: "front", title: "The front page", reads: { kinds: ["package"] } }));
    return registry;
  },
});
window.__handle.drawn().then(() => { window.__ready = true; });
`,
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
  });
  writeFileSync(
    join(out, "index.html"),
    `<!doctype html><html lang="en"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width, initial-scale=1"><title>Offers</title>
<style>body{margin:0;font:16px/1.4 Georgia,serif}#app{position:relative;height:100vh}</style></head>
<body><div id="app"></div><script type="module" src="/entry.js"></script></body></html>`,
  );
  mkdirSync(join(out, "graview/assets"), { recursive: true });
  writeFileSync(join(out, PNG_PATH), PNG);
  writeFileSync(join(out, font.path), font.bytes);
  const servers = [
    createServer((request, response) => {
      const path = decodeURIComponent((request.url ?? "/").split("?")[0]).replace(/^\/+/, "") || "index.html";
      try {
        const body = readFileSync(join(out, path));
        response.writeHead(200, { "content-type": path.endsWith(".js") ? "text/javascript" : path.endsWith(".png") ? "image/png" : path.endsWith(".woff2") ? "font/woff2" : "text/html" });
        response.end(body);
      } catch {
        response.writeHead(404);
        response.end();
      }
    }).listen(HOST_PORT, "127.0.0.1"),
    createServer((request, response) => {
      const body = { "/prices.html": priceSheet(repoRoot, client), "/front.html": FRONT(client), "/masthead.html": MASTHEAD(client), "/lettering.html": LETTERING(client), "/tall.html": TALL(client), "/long.html": LONG(client), "/model.html": MODEL(client), "/globe.html": GLOBE(client) }[request.url ?? ""];
      if (!body) {
        response.writeHead(404);
        return response.end();
      }
      response.writeHead(200, { "content-type": "text/html", "content-security-policy": request.url === "/masthead.html" ? MASTHEAD_POLICY : request.url === "/lettering.html" || request.url === "/globe.html" ? LETTERING_POLICY : VIEW_POLICY });
      response.end(body);
    }).listen(GUEST_PORT, "localhost"),
  ];

  try {
    /* The system says light throughout: the app's own toggle is what must win. */
    const context = await browser.newContext({ viewport: { width: 1280, height: 900 }, colorScheme: "light" });
    const tab = await context.newPage();
    tab.on("pageerror", (error) => report.pageErrors.push(String(error).slice(0, 200)));
    const violations = [];
    tab.on("console", (message) => /Content Security Policy|Refused to/i.test(message.text()) && violations.push(message.text().slice(0, 200)));
    const open = async (path) => {
      await tab.goto(`${HOST}/?path=${encodeURIComponent(path)}`, { waitUntil: "load" });
      await tab.waitForFunction(() => window.__ready === true, null, { timeout: 30_000 });
    };
    const guestFrame = async (name) => {
      for (let i = 0; i < 150; i += 1) {
        const found = tab.frames().find((one) => one.url().endsWith(`/${name}.html`));
        if (found && (await found.evaluate(() => (window.__seen?.length ?? 0) > 0 || Boolean(document.querySelector("#list li"))).catch(() => false))) return found;
        await tab.waitForTimeout(100);
      }
      const frame = tab.frames().find((one) => one.url().endsWith(`/${name}.html`));
      const inside = frame ? await frame.evaluate(() => ({ seen: window.__seen?.length ?? null, client: typeof GraviewGuest, body: document.body.innerHTML.slice(0, 300) })).catch((error) => String(error)) : "no frame";
      throw new Error(`${name} never drew: ${JSON.stringify({ inside, frames: tab.frames().map((one) => one.url()), errors: report.pageErrors, violations })}`);
    };
    /* A token as the browser computes a color, read off the embed's own root. */
    const token = (name) =>
      tab.evaluate((variable) => {
        const value = getComputedStyle(document.querySelector("[data-graview-scheme]")).getPropertyValue(variable).trim();
        const probe = document.createElement("div");
        probe.style.backgroundColor = value;
        document.body.appendChild(probe);
        const said = getComputedStyle(probe).backgroundColor;
        probe.remove();
        return said;
      }, name);
    const drawn = (frame) =>
      frame.evaluate(() => ({
        scheme: window.__seen.at(-1)?.theme?.scheme ?? null,
        background: getComputedStyle(document.body).backgroundColor,
        packages: [...document.querySelectorAll(".package")].map((one) => ({ title: one.querySelector("h2").textContent, offers: [...one.querySelectorAll("a")].map((link) => link.textContent) })),
        text: document.body.textContent,
        wire: JSON.stringify(window.__seen),
        pushes: window.__seen.length,
        height: document.documentElement.scrollHeight,
        connected: typeof GraviewGuest === "object" && typeof GraviewGuest.connect === "function",
      }));

    // ── the place, and what it was handed ──
    await open("/places");
    await tab.waitForTimeout(400);
    claim('the pages face lists the guest view among the app\'s places, by its title, "The price sheet"', await tab.evaluate(() => document.body.textContent.includes("The price sheet")));
    await open("/places/the-price-sheet");
    const prices = await guestFrame("prices");
    const first = await drawn(prices);
    claim("the graview-embed skill's worked example, the client inlined, is served with Cloud's view policy, and GraviewGuest.connect() connects under it", first.connected && first.pushes > 0 && violations.length === 0, { connected: first.connected, pushes: first.pushes, violations, policy: VIEW_POLICY });
    const frameTitle = await tab.evaluate(() => document.querySelector('iframe[data-guest-view="prices"]')?.getAttribute("title") ?? null);
    claim('its frame is named by its title, "The price sheet", at the place\'s own address', frameTitle === "The price sheet", frameTitle);
    const start = first.packages.find((one) => one.title.startsWith("A way in"));
    claim("it draws each package's offers, read across kinds from the offers and the includes edges", first.packages.length === 3 && JSON.stringify(start?.offers) === JSON.stringify(["Team coaching", "AI strategy sprint"]), first.packages);
    claim("nothing it was handed or drew names the offer Lin may not see", !first.wire.includes("Internal margin review") && !first.wire.includes("offer:margin") && !first.text.includes("Internal margin review"), first.packages);

    // ── the theme, and the app's toggle ──
    const lightPanel = await token("--graview-panel");
    claim("it is painted from props.theme in the app's light panel", first.scheme === "light" && first.background === lightPanel, { background: first.background, lightPanel });
    await tab.evaluate(() => window.__handle.setScheme("dark"));
    await until(prices, () => window.__seen.at(-1)?.theme?.scheme === "dark");
    const dark = await drawn(prices);
    const darkPanel = await token("--graview-panel");
    const system = await tab.evaluate(() => matchMedia("(prefers-color-scheme: dark)").matches);
    claim("toggling the app to dark pushes it the dark theme and it repaints, though the system says light", !system && dark.scheme === "dark" && dark.background === darkPanel && darkPanel !== lightPanel, { dark: dark.background, darkPanel, system });

    // ── it resizes ──
    const height = await tab.evaluate(() => document.querySelector('iframe[data-guest-view="prices"]')?.style.height ?? null);
    claim("it resizes: the frame takes the height the guest asked for", dark.height > 160 && height === `${dark.height}px`, { asked: dark.height, height });

    // ── it acts ──
    const opsBefore = await tab.evaluate(() => window.__handle.store.log.all().length);
    await prices.click("button");
    /* Lin may not see every offer, so she is shown what it writes first, in the app's own look. */
    const DIALOG = "dialog[data-graview-confirm-act]";
    await tab.waitForSelector(`${DIALOG}[open]`, { timeout: 10_000 });
    const asked = await tab.evaluate((selector) => {
      const dialog = document.querySelector(selector);
      return { text: dialog.innerText, background: getComputedStyle(dialog).backgroundColor, focus: document.activeElement?.textContent, ops: window.__handle.store.log.all().length };
    }, DIALOG);
    await tab.screenshot({ path: resolve(repoRoot, `docs/survey/guest-confirm-in-app-${browser.browserType().name()}.png`) }).catch(() => undefined);
    claim("a press in it is shown to Lin before it applies, with the words it writes, in the app's own panel", asked.text.includes("Compared the packages on price") && asked.focus === "Cancel" && asked.ops === opsBefore && asked.background !== "rgba(0, 0, 0, 0)", asked);
    await tab.waitForSelector(`${DIALOG} [data-confirm][aria-disabled=false]`);
    await tab.click(`${DIALOG} [data-confirm]`);
    await until(prices, () => document.querySelector("button")?.textContent !== "Note that we compared prices");
    const answer = await prices.evaluate(() => document.querySelector("button")?.textContent);
    const last = await tab.evaluate(() => {
      const op = window.__handle.store.log.all().at(-1);
      return op ? { author: op.author.id, via: op.via, intent: op.intent } : null;
    });
    claim("a press in it asks for an act, applied as Lin through the view (via view:prices)", answer === "Noted." && last?.author === "party:lifelogics" && last?.via === "view:prices" && last?.intent.includes("Compared the packages on price"), { answer, last });

    // ── it navigates ──
    await prices.getByText("Team coaching").first().click();
    await tab.waitForFunction(() => /Team coaching/.test(document.querySelector("[data-graview-page-title]")?.textContent ?? ""), null, { timeout: 10_000 }).catch(() => {});
    const heading = await tab.evaluate(() => document.querySelector("[data-graview-page-title]")?.textContent ?? null);
    claim("a link in it goes to the record's own page", /Team coaching/.test(heading ?? ""), heading);

    // ── the home ──
    await tab.evaluate(() => window.__handle.setScheme("light"));
    await open("/");
    const front = await guestFrame("front");
    const home = await tab.evaluate(() => ({ inBody: Boolean(document.querySelector('[data-testid="home-view"] iframe[data-guest-view="front"]')), title: document.querySelector('iframe[data-guest-view="front"]')?.getAttribute("title") ?? null }));
    const listed = await front.evaluate(() => [...document.querySelectorAll("#list li")].map((li) => li.textContent));
    claim("a frame guest attached to the home is the routed home's body, drawn over what it reads", home.inBody && home.title === "The front page" && listed.length === 3, { home, listed });
    // ── the faces the app lends its views, in a frame (Roadmap f-faces-lent-to-frames) ──
    await open("/places/the-lettering");
    const lettering = await guestFrame("lettering");
    await until(lettering, () => [...document.fonts].some((face) => face.family.replace(/["']/g, "") === "Rock Face" && face.status === "loaded"), 15_000);
    const lettered = await lettering.evaluate(() => ({
      faces: [...document.fonts].filter((face) => face.family.replace(/["']/g, "") === "Rock Face").map((face) => face.status),
      drawn: document.fonts.check('32px "Rock Face"'),
      lent: document.getElementById("lent").getBoundingClientRect().width,
      mono: document.getElementById("mono").getBoundingClientRect().width,
    }));
    claim(
      "a frame guest is lent the face the app lends its views as a data: font, under Cloud's view policy with font-src data: alone, and its text draws in it",
      lettered.faces.length === 1 && lettered.faces[0] === "loaded" && lettered.drawn && Math.abs(lettered.lent - lettered.mono) > 1 && violations.length === 0,
      { ...lettered, violations, policy: LETTERING_POLICY },
    );
    // ── a frame that grows only with itself, and one that really grows (Roadmap f-guest-growth-guard) ──
    const frameHeight = (name) => tab.evaluate((view) => {
      const frame = document.querySelector(`iframe[data-guest-view="${view}"]`);
      return { height: frame ? Number.parseInt(frame.style.height, 10) : null, held: frame?.getAttribute("data-guest-view-held") ?? null, sizes: window.__sizes[view] ?? [], said: window.__held.filter(([one, said]) => one === view && /held at/.test(said)).map(([, said]) => said) };
    }, name);
    await open("/places/the-tall-page");
    await guestFrame("tall");
    await tab.waitForFunction(() => document.querySelector('iframe[data-guest-view="tall"]')?.hasAttribute("data-guest-view-held"), null, { timeout: 10_000 }).catch(() => {});
    await tab.waitForTimeout(800);
    const tall = await frameHeight("tall");
    claim(
      "a frame guest whose page is its own frame's height (100vh) is held a few rounds in rather than grown to Cloud's 20,000px, and the host is told why in words",
      tall.held !== null && tall.height !== null && tall.height < 400 && tall.said.length === 1 && /held at \d+px/.test(tall.said[0]) && tall.sizes.at(-1) === tall.height,
      { ...tall, sizes: tall.sizes.slice(-6) },
    );
    await open("/places/the-long-list");
    await guestFrame("long");
    await tab.waitForFunction(() => Number.parseInt(document.querySelector('iframe[data-guest-view="long"]')?.style.height ?? "0", 10) >= 20_000, null, { timeout: 15_000 }).catch(() => {});
    const long = await frameHeight("long");
    claim("a frame guest whose content really grows, 25,000px of rows, grows to the 20,000px cap and is not held, and guestView's onSize is told each height", long.height === 20_000 && long.held === null && long.said.length === 0 && long.sizes.at(-1) === 20_000, { ...long, sizes: long.sizes.length });
    const past = await tab.evaluate(() => window.__held.filter(([one, , code]) => one === "long" && code === "taller-than-allowed").map(([, said, code]) => ({ said, code })));
    claim("asked for more than the 20,000px it may be, it is not cut unsaid: the host is told once, as taller-than-allowed", past.length === 1 && past[0].code === "taller-than-allowed" && /more than the 20000px it may be/.test(past[0].said), past);
    // ── a frame view as tall as it draws at every width (Graview HQ f-frame-view-autosize-short-on-desk) ──
    await open("/places/the-model");
    const modelFrame = await guestFrame("model");
    const fits = [];
    for (const width of [1280, 900, 390, 1280, 900]) {
      await tab.setViewportSize({ width, height: 900 });
      let seen;
      for (let i = 0; i < 50; i += 1) {
        await tab.waitForTimeout(100);
        const inside = await modelFrame.evaluate(() => ({ document: Math.ceil(document.documentElement.getBoundingClientRect().height), foot: Math.ceil(document.getElementById("foot").getBoundingClientRect().bottom), canvas: document.getElementById("cv").getBoundingClientRect().height }));
        const outside = await tab.evaluate(() => {
          const frame = document.querySelector('iframe[data-guest-view="model"]');
          const boxes = [];
          for (let at = frame?.parentElement; at && !at.hasAttribute("data-graview-page-main"); at = at.parentElement) {
            const style = getComputedStyle(at);
            if (style.overflowY !== "visible" && at.scrollHeight > at.clientHeight + 1) boxes.push({ testid: at.getAttribute("data-testid"), height: at.clientHeight, scrolls: at.scrollHeight });
          }
          return { frame: frame ? Math.round(frame.getBoundingClientRect().height) : null, held: frame?.getAttribute("data-guest-view-held") ?? null, boxes };
        });
        seen = { width, ...inside, ...outside };
        if (outside.frame !== null && Math.abs(outside.frame - inside.document) <= 1 && inside.foot <= outside.frame && outside.boxes.length === 0) break;
      }
      fits.push(seen);
    }
    const modelSaid = await tab.evaluate(() => window.__held.filter(([one, , code]) => one === "model" && (code === "taller-than-allowed" || code === "held-by-growth-guard")).map(([, said]) => said));
    claim(
      "a frame view shaped like Shed Lean-To's 3D model (a canvas sized by the frame's width, overflow-x hidden, drawn again on each push) is as tall as it draws at 1280, 900 and 390 wide and after each resize, its foot inside the frame",
      fits.every((one) => one.frame !== null && Math.abs(one.frame - one.document) <= 1 && one.foot <= one.frame && one.held === null) && fits.some((one) => one.canvas === 640) && fits.some((one) => one.canvas < 640),
      fits,
    );
    claim("and its place flows with the page: nothing between the frame and the page scrolls inside itself, and nothing is said of its height", fits.every((one) => one.boxes.length === 0) && modelSaid.length === 0, { boxes: fits.map((one) => one.boxes), said: modelSaid });
    await tab.setViewportSize({ width: 1280, height: 900 });
    // ── a frame that asks for WebGL where the browser gives none (Graview HQ feature:f-frame-view-poster-for-pictures) ──
    await open("/places/the-globe");
    // On a loaded runner WebKit has taken past 15 s to say the frame drew, and
    // read at once the still had not finished loading: wait for each, bounded,
    // and name a wait that ran out rather than read it as `drawn: false`.
    const globeDrawnWithin = 45_000;
    const globeDrawn = await tab
      .waitForFunction(() => document.querySelector('iframe[data-guest-view="globe"]')?.hasAttribute("data-guest-view-drawn"), null, { timeout: globeDrawnWithin })
      .then(() => true, () => false);
    claim(`the globe's frame says it drew (data-guest-view-drawn) within ${globeDrawnWithin / 1000} s`, globeDrawn, { waitedMs: globeDrawnWithin });
    const stillLoaded = await tab
      .waitForFunction(() => {
        const still = document.querySelector('img[data-guest-view-poster="globe"]');
        return Boolean(still && still.complete && still.naturalWidth > 0);
      }, null, { timeout: 15_000 })
      .then(() => true, () => false);
    const globe = await tab.evaluate(() => {
      const frame = document.querySelector('iframe[data-guest-view="globe"]');
      const still = document.querySelector('img[data-guest-view-poster="globe"]');
      return {
        notDrawn: frame?.getAttribute("data-guest-view-not-drawn") ?? null,
        drawn: frame?.hasAttribute("data-guest-view-drawn") ?? false,
        frameShown: frame ? getComputedStyle(frame).display !== "none" : null,
        still: still ? { src: new URL(still.src).pathname, loaded: still.complete && still.naturalWidth > 0, alt: still.alt, width: Math.round(still.getBoundingClientRect().width), beside: still.nextElementSibling === frame } : null,
        said: window.__held.filter(([one]) => one === "globe").map(([, said, code]) => ({ said, code })),
      };
    });
    claim(
      "a frame view that asks for WebGL where the browser gives none is said so once (webgl-not-drawn), worn on its frame, and drawn as the still its manifest names, loaded, in the frame's place",
      globe.notDrawn === "webgl" && globe.drawn && globe.frameShown === false && globe.still?.src === PNG_PATH && globe.still.loaded && globe.still.beside && globe.still.width > 0 && globe.said.length === 1 && globe.said[0].code === "webgl-not-drawn" && /asked for WebGL, which this browser can't draw/.test(globe.said[0].said),
      { ...globe, stillLoadedWithin15s: stillLoaded },
    );
    // ── the brand (FR-127) ──
    await open("/places/the-masthead");
    let masthead;
    for (let i = 0; i < 150 && !masthead; i += 1) {
      const found = tab.frames().find((one) => one.url().endsWith("/masthead.html"));
      if (found && (await found.evaluate(() => Boolean(document.getElementById("logo").complete && document.getElementById("logo").naturalWidth > 0)).catch(() => false))) masthead = found;
      else await tab.waitForTimeout(100);
    }
    const brandSeen = async () => {
      const inFrame = await masthead.evaluate(() => {
        const image = document.getElementById("logo");
        const name = document.getElementById("name");
        const [head, body] = image.src.split(",", 2);
        const text = head.endsWith(";base64") ? atob(body) : decodeURIComponent(body ?? "");
        window.__marked ??= true;
        return { name: name.textContent, src: image.src.slice(0, 40), natural: [image.naturalWidth, image.naturalHeight], bytes: [...text].map((c) => c.charCodeAt(0)), font: getComputedStyle(name).fontFamily, radius: getComputedStyle(name).borderTopLeftRadius, pushes: window.__pushes, marked: window.__marked === true };
      });
      const app = await tab.evaluate(() => {
        const heading = document.querySelector("[data-graview-face=pages] [data-graview-page-title]");
        return { headingFont: heading ? getComputedStyle(heading).fontFamily : null, frame: document.querySelector('iframe[data-guest-view="masthead"]') };
      });
      const wordmark = await tab.evaluate((said) => {
        const one = [...document.querySelectorAll("[data-graview-embed] a, [data-graview-embed] span")].find((el) => el.textContent.trim() === said && el.children.length <= 1);
        return one ? getComputedStyle(one).fontFamily : null;
      }, inFrame.name);
      return { ...inFrame, headingFont: app.headingFont, wordmark };
    };
    const same = (seen, expected) => seen.length === expected.length && seen.every((byte, i) => byte === expected[i]);
    if (!masthead) throw new Error(`the masthead never drew its logo: ${JSON.stringify(report.pageErrors)} ${JSON.stringify(violations)}`);
    await tab.evaluate(() => (document.querySelector('iframe[data-guest-view="masthead"]').__marked = true));
    const branded = await brandSeen();
    claim('a frame guest draws the app\'s logo from props.theme, the brand\'s inline SVG byte for byte at its own size, handed as a data: image (Cloud\'s view policy with img-src data:)', same(branded.bytes, [...Buffer.from(SVG_A)]) && branded.natural.join("x") === "48x24" && branded.src.startsWith("data:image/svg+xml"), { ...branded, bytes: branded.bytes.length, policy: MASTHEAD_POLICY });
    claim('and the app\'s name, "En Dash", in the display face of the app\'s wordmark and headings, with the app\'s radius', branded.name === "En Dash" && branded.font === branded.wordmark && (branded.headingFont === null || branded.font === branded.headingFont) && /Georgia/.test(branded.font) && branded.radius === "4px", { ...branded, bytes: branded.bytes.length });
    await tab.evaluate(() => window.__rebrand());
    await until(masthead, () => document.getElementById("name").textContent === "En Dash Consulting" && document.getElementById("logo").src.startsWith("data:image/png") && document.getElementById("logo").complete);
    const rebranded = await brandSeen();
    const kept = await tab.evaluate(() => document.querySelector('iframe[data-guest-view="masthead"]').__marked === true);
    claim("after the brand changes it draws the new name, face, radius and logo — a PNG the host fetched from its own origin, byte for byte — pushed into the same frame, not redrawn", rebranded.name === "En Dash Consulting" && same(rebranded.bytes, [...PNG]) && rebranded.natural.join("x") === "36x18" && /Courier/.test(rebranded.font) && rebranded.font === rebranded.wordmark && rebranded.radius === "16px" && rebranded.marked && kept && rebranded.pushes > branded.pushes, { ...rebranded, bytes: rebranded.bytes.length, kept });
    claim("the guest's policy refused nothing it needed", violations.length === 0, violations);
    claim("the page throws nothing", report.pageErrors.length === 0, report.pageErrors);
    await context.close();
  } finally {
    for (const server of servers) server.close();
    rmSync(out, { recursive: true, force: true });
  }
}
