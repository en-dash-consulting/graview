/**
 * WHAT A FRAME VIEW IS TOLD OF THE WINDOW, AND ASKS ITS HOST TO DO (HQ
 * feature:f-frame-view-window-open-form-file), in a real browser: the asks
 * transport of `scripts/guest-sandbox.mjs`.
 *
 * The village fair (scripts/fixtures/fair-app.ts) as somebody passing by
 * who never joined, over a store the harness serves. Its home is a frame,
 * full bleed: one 7,000 px tall that the page scrolls, with a button for
 * each thing a frame may ask for; one as tall as the window (`height:
 * "window"`) with a bar it pins itself; and one a worker view with a form
 * and `data-form`. The fourth page is the form's own.
 *
 * The frame is served from another origin under Graview Cloud's view
 * policy, so whatever it opens, sends or reads it does only through its
 * host.
 */
import { createServer } from "node:http";
import { mkdtempSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join, resolve } from "node:path";
import { pathToFileURL } from "node:url";
import { graviewSources } from "./graview-sources.mjs";
import { VIEW_POLICY } from "./guest-client-suite.mjs";

const inlined = (client) => `<script>${client.replace(/<\/script/gi, "<\\/script")}</script>`;

/* A 7,000 px page: its buttons stand together, and a bar follows the window by what it is told of it. */
const TALL = (client) => `<!doctype html><html lang="en"><head><meta charset="utf-8"><title>The fair</title>
<style>html, body { margin: 0 } body { height: 7000px; position: relative } #asks { position: absolute; top: 300px; display: grid; gap: 4px }</style></head><body>
<div id="asks"><button id="site">Menu</button><button id="email">Write</button><button id="phone">Call</button><button id="prices">Prices</button><button id="note">Note</button><button id="unseen">Plan</button><button id="page">The form</button><button id="send">I am coming</button><button id="twice">Both</button><button id="jump">To the cider</button></div><div id="cider" style="position: absolute; top: 5000px; height: 40px">Cider</div>
${inlined(client)}
<script>
window.__seen = []; window.__told = []; window.__answers = {};
const guest = GraviewGuest.connect();
window.__guest = guest;
guest.subscribe((props) => window.__seen.push(props));
guest.onViewport((viewport) => window.__told.push({ ...viewport, at: performance.now() }));
guest.size(7000);
const keep = (name, asked) => asked.then((answer) => { window.__answers[name] = answer; });
const opens = { site: ["stall:pies", "site"], email: ["stall:pies", "email"], phone: ["stall:pies", "phone"], prices: ["stall:pies", "prices"], note: ["stall:pies", "note"], unseen: ["plan:rain", "site"] };
for (const [id, [record, field]] of Object.entries(opens)) document.getElementById(id).onclick = () => keep(id, guest.open({ record, field }));
document.getElementById("page").onclick = () => keep("page", guest.openForm("coming"));
document.getElementById("send").onclick = () => keep("send", guest.submitForm("coming", { label: "Ada Byron", people: "2", lunch: "pie" }));
document.getElementById("jump").onclick = () => keep("jump", guest.scrollTo(document.getElementById("cider")));
document.getElementById("twice").onclick = () => { keep("first", guest.open({ record: "stall:pies", field: "site" })); keep("second", guest.open({ record: "stall:pies", field: "site" })); };
</script></body></html>`;

/* A page that takes the keyboard and asks by itself, as soon as it is drawn. */
const COMES = (client) => `<!doctype html><html lang="en"><head><meta charset="utf-8"><title>The fair</title></head><body><button id="send">I am coming</button>
${inlined(client)}
<script>
window.__seen = []; window.__answers = {};
const guest = GraviewGuest.connect();
guest.subscribe((props) => {
  window.__seen.push(props);
  if (window.__seen.length > 1) return;
  window.focus(); document.getElementById("send").focus();
  guest.submitForm("coming", { label: "Nobody", people: 1 }).then((answer) => { window.__answers.send = answer; return guest.open({ record: "stall:pies", field: "prices" }); }).then((answer) => { window.__answers.prices = answer; });
});
</script></body></html>`;

/* As tall as the window: a page as anybody writes one, with a bar that pins. */
const FITS = (client) => `<!doctype html><html lang="en"><head><meta charset="utf-8"><title>The fair</title>
<style>html, body { margin: 0 } #bar { position: sticky; top: 0; height: 40px; background: #ddd } .stall { height: 600px }</style></head><body>
<div id="bar">The fair</div><div class="stall">Pies</div><div class="stall">Books</div><div class="stall">Plants</div><div class="stall">Cider</div>
${inlined(client)}
<script>window.__seen = []; window.__told = []; const guest = GraviewGuest.connect(); guest.subscribe((props) => window.__seen.push(props)); guest.onViewport((viewport) => window.__told.push(viewport));</script></body></html>`;

/* As tall as the window it is told of, as a page ported whole sizes itself (guest.size(viewport.height)), and scrolling inside itself. */
const PANEL = (client) => `<!doctype html><html lang="en"><head><meta charset="utf-8"><title>The fair</title>
<style>html, body { margin: 0 } .stall { height: 600px }</style></head><body>
<div class="stall">Pies</div><div class="stall">Books</div><div class="stall">Plants</div><div class="stall">Cider</div><div class="stall">Cakes</div>
${inlined(client)}
<script>window.__seen = []; window.__told = []; const guest = GraviewGuest.connect(); guest.subscribe((props) => window.__seen.push(props)); guest.onViewport((viewport) => { window.__told.push({ ...viewport, at: Date.now() }); guest.size(Math.max(200, viewport.height)); });</script></body></html>`;

/* A worker view with the form drawn in it. */
const WORKER = `graview.onProps(() => graview.render(graview.html\`<fieldset>
  <label>Your name <input name="label"></label><label>How many <input name="people" type="number"></label>
  <label>Lunch <select name="lunch"><option value="">None</option><option value="pie">Pie</option></select></label>
  <button data-form="coming">I am coming</button></fieldset>\`));`;

export async function asksSuite({ repoRoot, build, browser, claim, report, HOST, HOST_PORT, GUEST, GUEST_PORT, engine }) {
  const client = readFileSync(resolve(repoRoot, "packages/guest/client.js"), "utf8");
  const out = mkdtempSync(join(tmpdir(), "graview-guest-asks-"));
  const fair = JSON.stringify(resolve(repoRoot, "scripts/fixtures/fair-app.ts"));
  const common = { bundle: true, format: "esm", jsx: "automatic", define: { "process.env.NODE_ENV": '"development"' }, plugins: [graviewSources(repoRoot)], logLevel: "silent" };
  await build({
    ...common,
    stdin: {
      contents: `
import { mount } from "@graview/embed";
import { mount as mountForm } from "@graview/embed/form";
import { Store } from "@graview/core";
// The page holds its whole store and seats somebody passing by in it: what only a server serves a seat through loads here.
import "@graview/core/serving";
import { registerFrameView } from "@graview/guest/host";
import { registerWorkerView } from "@graview/guest/host/views";
import { remoteForms } from "@graview/ship/browser";
import { committee, fairApp, fairSeed, passerBy } from ${fair};
const mode = new URLSearchParams(location.search).get("mode");
/* Somebody passing by is served the app as it is now, and so nobody's account of who wrote what; with past=1 the host serves them its past (Principal.seesPast). */
const past = new URLSearchParams(location.search).get("past") === "1";
/* Against the window, as a page is (hash routing); in a box of its own by default, as an embed is. */
const routing = new URLSearchParams(location.search).get("routing");
const el = document.getElementById("app");
/* Mail and calls are the person's own apps': the press is kept here, and no app started. */
window.__went = [];
document.addEventListener("click", (event) => { const link = event.target.closest?.("a"); if (/^(mailto|tel):/.test(link?.href ?? "")) { window.__went.push(link.href); event.preventDefault(); } });
if (mode === "form") {
  const store = new Store({ schema: fairApp.schema, mutations: fairApp.mutations, policy: fairApp.policy, snapshot: structuredClone(fairSeed) });
  window.__made = () => ({ record: store.graph.nodesOfKind("coming").at(-1), author: store.log.all().at(-1)?.author, via: store.log.all().at(-1)?.via });
  mountForm(el, { app: fairApp, form: "coming", principal: "form:own-page", store, fonts: false });
  window.__ready = true;
} else {
  const reads = { kinds: ["stall"] };
  const front = { name: "front", title: "The fair", attach: "home", cardinality: "many", bleed: "full", reads, files: ["stall.prices"], forms: ["coming"] };
  const store = new Store({ schema: fairApp.schema, mutations: fairApp.mutations, policy: fairApp.policy, snapshot: structuredClone(fairSeed) });
  /* Where the stall's page is, in the log as one of the committee's word. */
  for (const site of ["https://pies.example/before", "https://pies.example/menu"]) store.apply({ name: "edit-stall", args: { id: "stall:pies", site } }, { author: committee });
  const draw = () => { window.__handle = mount(el, {
    app: fairApp,
    store,
    principal: past ? { ...passerBy, seesPast: true } : passerBy,
    face: "pages",
    ...(routing === "hash" ? { routing: "hash" } : {}),
    scheme: "light",
    label: "The fair",
    heading: false,
    height: "100%",
    fonts: false,
    studio: false,
    forms: remoteForms({ url: location.origin, headers: { "x-graview-kind": "visitor", "x-graview-seat": "visitor", "x-graview-roles": "visitor" }, href: (form) => "/forms/" + form }),
    views: (schema, registry) => {
      if (mode === "worker") registerWorkerView(registry, { worker: { source: ${JSON.stringify(WORKER)} }, manifest: { name: "front", title: "The fair", attach: "home", cardinality: "many", reads, forms: ["coming"] } });
      else registerFrameView(registry, { url: ${JSON.stringify(GUEST)} + (mode === "fits" ? "/fits.html" : mode === "comes" ? "/comes.html" : mode === "panel" ? "/panel.html" : "/tall.html"), limits: { maxHeight: 20000 }, manifest: mode === "fits" ? { ...front, height: "window" } : front });
      return registry;
    },
  }); };
  if (mode === "comes") {
    const link = Object.assign(document.createElement("button"), { id: "go", textContent: "The fair" });
    link.onclick = () => { link.remove(); draw(); };
    el.append(link);
    window.__ready = true;
  } else {
    draw();
    window.__handle.drawn().then(() => { window.__ready = true; });
  }
}
`,
      resolveDir: resolve(repoRoot, "packages/embed"),
      loader: "js",
    },
    splitting: true,
    platform: "browser",
    outdir: out,
    entryNames: "entry",
  });
  await build({
    ...common,
    stdin: {
      contents: `
import { createMemoryAdapter } from "@graview/core";
import { createStoreHandler } from "@graview/ship/runtime";
import { fairApp, fairSeed, PRICES } from ${fair};
export { PRICES };
export const serve = () => createStoreHandler({ app: fairApp, adapter: createMemoryAdapter(), seed: fairSeed, trustSeatHeaders: true, forms: true });
`,
      resolveDir: resolve(repoRoot, "packages/embed"),
      loader: "js",
    },
    platform: "node",
    outfile: join(out, "served.mjs"),
  });
  const { serve, PRICES } = await import(pathToFileURL(join(out, "served.mjs")).href);
  const served = await serve();
  const page = `<!doctype html><html lang="en"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width, initial-scale=1"><title>The fair</title>
<style>body{margin:0;font:16px/1.4 Georgia,serif}#app{position:relative;height:100vh}</style></head>
<body><div id="app"></div><script type="module" src="/entry.js"></script></body></html>`;
  const servers = [
    createServer((request, response) => {
      const path = (request.url ?? "/").split("?")[0];
      const say = (status, type, body) => (response.writeHead(status, { "content-type": type }), response.end(body));
      if (path === "/graview/assets/prices.csv") return say(200, "text/csv", PRICES);
      if (path.startsWith("/graview/")) {
        const parts = [];
        request.on("data", (part) => parts.push(part));
        request.on("end", async () => {
          const answer = await served.handle(new Request(`${HOST}${request.url}`, { method: request.method, headers: Object.entries(request.headers).filter(([, value]) => typeof value === "string"), ...(request.method === "GET" ? {} : { body: Buffer.concat(parts) }) }));
          say(answer.status, answer.headers.get("content-type") ?? "application/json", await answer.text());
        });
        return;
      }
      try {
        if (path.endsWith(".js")) return say(200, "text/javascript", readFileSync(join(out, path)));
        return say(200, "text/html", page);
      } catch {
        return say(404, "text/plain", "");
      }
    }).listen(HOST_PORT, "127.0.0.1"),
    createServer((request, response) => {
      const body = { "/tall.html": TALL(client), "/fits.html": FITS(client), "/comes.html": COMES(client), "/panel.html": PANEL(client) }[request.url ?? ""];
      response.writeHead(body ? 200 : 404, { "content-type": "text/html", "content-security-policy": VIEW_POLICY });
      response.end(body ?? "");
    }).listen(GUEST_PORT, "localhost"),
  ];
  const answers = () => served.store.graph.nodesOfKind("coming");

  try {
    const context = await browser.newContext({ viewport: { width: 1280, height: 900 }, colorScheme: "light" });
    const visited = [];
    await context.route("https://pies.example/**", (route) => {
      visited.push({ url: route.request().url(), referer: route.request().headers()["referer"] ?? null });
      return route.fulfill({ contentType: "text/html", body: "<title>Pies</title><p>Pies</p>" });
    });
    context.setDefaultTimeout(15_000);
    const tab = await context.newPage();
    tab.on("pageerror", (error) => report.pageErrors.push(String(error).slice(0, 200)));
    const tabs = [];
    context.on("page", (opened) => tabs.push(opened));
    const open = async (mode) => {
      await tab.goto(`${HOST}/?mode=${mode}`, { waitUntil: "load" });
      await tab.waitForFunction(() => window.__ready === true, null, { timeout: 30_000 }).catch(async () => {
        throw new Error(`${mode} was never ready: ${JSON.stringify({ errors: report.pageErrors, said: await tab.evaluate(() => document.body.innerText.slice(0, 400)) })}`);
      });
    };
    const until = async (read, test = Boolean, timeout = 10_000) => {
      let last;
      for (const end = Date.now() + timeout; Date.now() < end; await new Promise((after) => setTimeout(after, 50))) if (test((last = await read().catch(() => undefined)))) return last;
      return last;
    };
    const guest = async (name) => {
      const frame = await until(async () => {
        const found = tab.frames().find((one) => one.url().endsWith(`/${name}.html`));
        return found && (await found.evaluate(() => window.__seen.length > 0)) ? found : undefined;
      }, Boolean, 20_000);
      if (!frame) throw new Error(`${name} never drew: ${JSON.stringify({ frames: tab.frames().map((one) => one.url()), errors: report.pageErrors })}`);
      return frame;
    };
    /* What scrolls the frame, moved as the wheel moves it, and where the frame then stands. */
    const stands = () =>
      tab.evaluate(() => {
        const iframe = document.querySelector("iframe");
        const box = iframe.getBoundingClientRect();
        return { top: box.top, bottom: box.bottom, height: box.height, width: box.width, window: innerHeight };
      });
    const scrollTo = (top) =>
      tab.evaluate((to) => {
        const iframe = document.querySelector("iframe");
        for (let one = iframe.parentElement; one; one = one.parentElement) {
          if (one.scrollHeight > one.clientHeight + 1 && /auto|scroll/.test(getComputedStyle(one).overflowY)) return void (one.scrollTop = to);
        }
        document.scrollingElement.scrollTop = to;
      }, top);
    let frame;
    const frames = (count) => tab.evaluate((left) => new Promise((done) => { const next = () => (left-- > 0 ? requestAnimationFrame(next) : done()); next(); }), count);

    /* The panel beside the city, and what of it a person sees: the frame's own box, and the one it stands in. */
    const inPanel = () =>
      tab.evaluate(() => {
        const iframe = document.querySelector("iframe");
        const sheet = document.querySelector("[data-graview-one-place]");
        const box = iframe.getBoundingClientRect();
        const panel = sheet.getBoundingClientRect();
        return { level: Number(sheet.getAttribute("data-graview-one-place")), inPanel: sheet.hasAttribute("data-graview-in-panel"), frame: { top: box.top, height: box.height }, panel: { top: panel.top, bottom: panel.bottom, height: panel.height }, window: innerHeight };
      });
    const atLevel = async (level) => {
      await tab.click(`[data-testid="altitude-stop-${level}"]`);
      await until(inPanel, (now) => now && now.level === level && now.inPanel === (level === 1), 15_000);
      /* Until the panel has come to rest: WebKit slides it into place for longer than a second. */
      let was = await inPanel();
      const looked = [{ at: Date.now(), panel: was.panel }];
      for (let tries = 0; tries < 40; tries += 1) {
        await tab.waitForTimeout(250);
        const now = await inPanel();
        looked.push({ at: Date.now(), panel: now.panel });
        const still = Math.abs(now.panel.top - was.panel.top) < 0.5 && Math.abs(now.panel.height - was.panel.height) < 0.5 && now.frame.height === was.frame.height;
        was = now;
        if (still && tries >= 3) break;
      }
      await frames(6);
      /* When the panel was first seen in the box it rests in. */
      const rest = looked.at(-1).panel;
      return looked.find((one) => Math.abs(one.panel.top - rest.top) < 0.5 && Math.abs(one.panel.height - rest.height) < 0.5).at;
    };

    // ── a frame that sizes itself to the window it is told of, at Nearby ──
    for (const [routing, where] of [["box", "embedded in a box"], ["hash", "on a page against the window"]]) {
      await open(`panel${routing === "hash" ? "&routing=hash" : ""}`);
      frame = await guest("panel");
      await until(inPanel, (now) => now && now.frame.height > 300);
      await frames(10);
      const toldBefore = await frame.evaluate(() => window.__told.length);
      const rested = await atLevel(1);
      const settled = await inPanel();
      const toldAt = await frame.evaluate(() => window.__told.map((one) => ({ height: one.height, at: one.at })));
      const toldThere = toldAt.map((one) => one.height);
      await tab.waitForTimeout(1_000);
      const later = await inPanel();
      const toldLater = await frame.evaluate(() => window.__told.length);
      /* What a person sees of the panel: its box, under the window's top and above its foot. */
      const seen = Math.min(later.panel.bottom, later.window) - Math.max(0, later.panel.top);
      const said = { settled, later, told: toldThere.slice(-12), seen };
      claim(`${where}, a frame that sizes itself to the window it is told of fills Nearby's side panel: it is told the panel's height, not its own`, later.level === 1 && later.inPanel && Math.abs(later.frame.height - seen) <= 2, said);
      claim(`${where}, it holds still in the panel: told nothing more once it fits`, settled.frame.height === later.frame.height && toldLater === toldThere.length, { ...said, more: toldLater - toldThere.length });
      /* The panel takes no pointer while it moves: what is drawn beneath it (the city) was once read as held over the frame's top, and the frame told half a window. */
      const sinceNearby = toldThere.slice(toldBefore);
      const arrived = sinceNearby.findIndex((height) => Math.abs(height - seen) <= 2);
      /* Shorter than the panel once it had filled it, or once the panel stood in the box it rests in; and what it was told last is the panel's height. */
      const dipped = arrived < 0 ? [] : sinceNearby.slice(arrived).filter((height) => height < seen - 2);
      const atRest = toldAt.slice(toldBefore).filter((one) => one.at >= rested && one.height < seen - 2).map((one) => one.height);
      const last = sinceNearby.at(-1);
      claim(`${where}, once it has filled the panel it is never told a shorter window as the panel comes to rest`, arrived >= 0 && dipped.length === 0 && atRest.length === 0 && last !== undefined && Math.abs(last - seen) <= 2, { told: sinceNearby.slice(-12), seen, dipped, atRest, last });
    }

    // ── the window a tall frame is seen through ──
    await open("tall");
    frame = await guest("tall");
    await until(stands, (now) => now?.height === 7000);
    await frames(5);
    const told = () => frame.evaluate(() => window.__told);
    const first = (await until(told, (all) => all?.length > 0))?.at(-1);
    const top0 = await stands();
    claim("a frame 7,000 px tall on the home, full bleed, hears the window it is seen through: where it starts in the frame, its height and its width", top0.height === 7000 && Math.abs(first.width - top0.width) <= 1 && first.height > 300 && first.height <= top0.window && first.top <= 0 && Math.abs(first.top + first.height + top0.top - top0.window) <= 2, { first, top0 });
    await scrollTo(2400);
    await frames(5);
    const down = await stands();
    const after = (await told()).at(-1);
    /* The window's own bottom is seen, so its top and height end there. */
    claim("scrolled 2,400 px down, it is told the part of it a person sees, to a pixel", down.top < -1500 && Math.abs(after.top + after.height + down.top - down.window) <= 2 && after.top >= -down.top - 1, { after, down });
    const paced = await tab.evaluate(async () => {
      const iframe = document.querySelector("iframe");
      let scroller = document.scrollingElement;
      for (let one = iframe.parentElement; one; one = one.parentElement) if (one.scrollHeight > one.clientHeight + 1 && /auto|scroll/.test(getComputedStyle(one).overflowY)) { scroller = one; break; }
      let drawn = 0;
      for (; drawn < 40; drawn += 1) {
        for (let at = 0; at < 5; at += 1) { scroller.scrollTop += 7; scroller.dispatchEvent(new Event("scroll")); }
        await new Promise((next) => requestAnimationFrame(next));
      }
      return drawn;
    });
    const before = (await told()).length;
    await frames(3);
    const all = await told();
    const since = all.length - all.findIndex((one) => one.at === after.at) - 1;
    claim("while the page scrolls it is told no more than once an animation frame, however many scrolls one frame holds", since > 5 && since <= paced + 4, { since, frames: paced, before });
    /* Out of sight: the frame is scrolled away, and the page goes on scrolling. */
    await tab.evaluate(() => {
      const iframe = document.querySelector("iframe");
      let scroller = document.scrollingElement;
      for (let one = iframe.parentElement; one; one = one.parentElement) if (one.scrollHeight > one.clientHeight + 1 && /auto|scroll/.test(getComputedStyle(one).overflowY)) { scroller = one; break; }
      const below = document.createElement("div");
      below.style.cssText = "height: 6000px; flex: none";
      (iframe.closest("section, main, article") ?? iframe.parentElement).after(below);
      window.__scroller = scroller;
    });
    await frames(3);
    await tab.evaluate(() => { window.__scroller.scrollTop = 1e6; });
    await frames(5);
    const away = await stands();
    const quiet = (await told()).length;
    for (let at = 0; at < 10; at += 1) {
      await tab.evaluate(() => { window.__scroller.scrollTop -= 20; });
      await frames(1);
    }
    claim("scrolled out of sight, it is told nothing while the page goes on scrolling", away.bottom <= 0 && (await told()).length === quiet, { away, more: (await told()).length - quiet });
    await tab.evaluate(() => { window.__scroller.scrollTop = 0; });
    const back = await until(told, (now) => now.length > quiet);
    claim("back in sight, it is told again", back.length > quiet, { quiet, now: back.length });

    // ── a part of itself brought into sight ──
    /* The cider stands 5,000 px down the frame: pressed for, it comes to the top of what is seen. */
    const jump = async () => {
      await frame.evaluate(() => { delete window.__answers.jump; });
      await frame.click("#jump");
      const answered = await until(() => frame.evaluate(() => window.__answers.jump));
      await frames(6);
      return { answered, told: (await told()).at(-1), stands: await stands() };
    };
    const atTop = (one) => one.answered?.ok === true && Math.abs(one.told.top - 5000) <= 2;
    const before0 = await stands();
    const unpressed = await frame.evaluate(() => window.__guest.scrollTo(document.getElementById("cider")));
    await frames(4);
    claim("with nothing pressed, a frame's scroll moves nothing and asks nobody", unpressed.ok === false && unpressed.reason === "no-press" && Math.abs((await stands()).top - before0.top) <= 1 && (await tab.locator("dialog[open]").count()) === 0, { unpressed, before0 });
    const embedded = await jump();
    claim("embedded in a box, a pressed jump in a frame brings that part of it to the top of what is seen", atTop(embedded), embedded);
    await atLevel(1);
    const nearby = await jump();
    claim("at Nearby, it brings that part to the top of the side panel", atTop(nearby) && nearby.told.height > 300, nearby);
    await atLevel(0);
    await open("tall&routing=hash");
    frame = await guest("tall");
    await until(stands, (now) => now?.height === 7000);
    await frames(5);
    await until(told, (all) => all?.length > 0);
    const onPage = await jump();
    claim("on a page, it scrolls the window to that part, under the one bar", atTop(onPage) && onPage.stands.top < -4000, onPage);
    /* Served the app as it is now, the page is told nobody's account of who wrote the stall's page, so it cannot know it is somebody else's word. */
    await tab.waitForTimeout(5_300);
    await frame.click("#site");
    const unsure = await until(async () => (await frame.evaluate(() => window.__answers.site !== undefined)) || ((await tab.locator("dialog[data-graview-confirm-act][open]").count()) > 0 ? "asked" : undefined));
    const shownFirst = unsure === "asked" && (await tab.locator("dialog[data-graview-confirm-act][open]").textContent())?.includes("https://pies.example/menu");
    if (unsure === "asked") await tab.keyboard.press("Escape");
    const unsureAnswer = await until(() => frame.evaluate(() => window.__answers.site));
    claim("to somebody passing by, served the app as it is now, an address somebody else wrote is shown before it is opened", shownFirst === true && unsureAnswer?.ok === false && unsureAnswer.reason === "declined" && tabs.length === 0, { unsure, shownFirst, answer: unsureAnswer, tabs: tabs.map((one) => one.url()) });
    /* Served its past, the page knows whose word each address is. */
    await open("tall&past=1");
    frame = await guest("tall");
    await until(stands, (now) => now?.height === 7000);
    await frames(5);

    // ── what it asks for, from a press and from none ──
    const answer = (name) => until(() => frame.evaluate((key) => window.__answers[key], name));
    const unasked = await frame.evaluate(async () => ({ open: await window.__guest.open({ record: "stall:pies", field: "site" }), form: await window.__guest.openForm("coming"), send: await window.__guest.submitForm("coming", { label: "Nobody", people: 1 }) }));
    claim("with nothing pressed, nothing is opened and no form is sent", Object.values(unasked).every((one) => one.ok === false && one.reason === "no-press") && tabs.length === 0 && answers().length === 1, { unasked, tabs: tabs.length });
    const file = await frame.evaluate(async () => {
      const handed = await window.__guest.file("stall:pies", "prices");
      const refused = { undeclared: await window.__guest.file("stall:pies", "note"), unseen: await window.__guest.file("plan:rain", "prices") };
      return { ok: handed.ok, name: handed.name, type: handed.type, text: handed.data && new TextDecoder().decode(handed.data), refused };
    });
    claim("a declared file is handed as its bytes under connect-src 'none', and an undeclared field or a record nobody passing by may see is refused", file.ok && file.text === PRICES && file.name === "prices.csv" && file.type === "text/csv" && file.refused.undeclared.reason === "undeclared" && file.refused.unseen.reason === "refused", file);

    /* One press has answered: the browser counts the next as one of its own only after it stops counting the last. */
    const rested = () => tab.waitForTimeout(5_300);
    const DIALOG = "dialog[data-graview-confirm-act]";
    /* Where the page cannot tell the press was this frame's (WebKit counts a window as acted in otherwise), the host asks: that is the person's word. */
    const agree = async (name) => {
      const asked = await until(async () => (await frame.evaluate((key) => window.__answers[key] !== undefined, name)) || ((await tab.locator(`${DIALOG}[open]`).count()) > 0 ? "asked" : undefined));
      if (asked !== "asked") return false;
      await tab.waitForSelector(`${DIALOG} [data-confirm][aria-disabled=false]`);
      await tab.click(`${DIALOG} [data-confirm]`);
      return true;
    };
    const press = async (name) => {
      await frame.click(`#${name}`);
      const asked = await agree(name);
      return { asked, answer: await answer(name) };
    };
    await rested();
    const site = await press("site");
    const opened = await until(async () => tabs.find((one) => one.url().startsWith("https://pies.example/")));
    claim("a press opens the link a record holds in a tab of its own, with no opener and no referrer", site.answer?.ok === true && opened?.url() === "https://pies.example/menu" && (await opened.evaluate(() => window.opener === null && document.referrer === "").catch(() => false)) && visited.every((one) => one.referer === null), { site, tabs: tabs.map((one) => one.url()), visited });
    /* WebKit counts a window as acted in otherwise, so there the person is asked all the same. */
    claim("an address somebody else wrote opens from the press alone", engine === "webkit" || site.asked === false, site);
    await tab.bringToFront();
    for (const one of tabs.splice(0)) await one.close();
    await rested();
    const email = await press("email");
    await rested();
    const phone = await press("phone");
    const went = await tab.evaluate(() => window.__went);
    claim("a press writes to the email and calls the phone a record holds, from the page and leaving no tab behind", email.answer?.ok && phone.answer?.ok && JSON.stringify(went) === JSON.stringify(["mailto:hello@pies.example", "tel:+442079460958"]) && tabs.length === 0, { email, phone, went, tabs: tabs.map((one) => one.url()) });
    claim("an address nobody is known to have written is shown to the person before it is opened", email.asked && phone.asked, { email, phone });
    await rested();
    const prices = await press("prices");
    const sheet = tabs.length > 0 || (await until(async () => tabs.length > 0));
    claim("a press opens the file a record holds", prices.answer?.ok && sheet, { prices, tabs: tabs.map((one) => one.url()) });
    await tab.bringToFront();
    for (const one of tabs.splice(0)) await one.close();
    await rested();
    const noted = await press("note");
    const unseen = await press("unseen");
    claim("pressed, a field that holds no address and a record nobody passing by may see are refused in a sentence", noted.answer?.reason === "refused" && /note/.test(noted.answer.message) && unseen.answer?.reason === "refused" && unseen.answer.message === "This view was handed no such record." && tabs.length === 0, { noted, unseen });
    await rested();
    await frame.click("#twice");
    const both = await agree("second");
    if (both) await agree("second");
    const second = await answer("second");
    claim("one press opens one thing: the second is put to the person in the host's own dialog", both && (await answer("first"))?.ok === true && second !== undefined, { both, second });
    /* Whatever that found, no dialog of it is left over what follows. */
    if ((await tab.locator(`${DIALOG}[open]`).count()) > 0) await tab.keyboard.press("Escape");
    await tab.bringToFront();
    for (const one of tabs.splice(0)) await one.close();

    /* A press in the page is the page's: the frame takes the keyboard for itself and asks as if it had been pressed. */
    await rested();
    await tab.mouse.click(1276, 4);
    const taken = frame.evaluate(() => { window.focus(); document.getElementById("site").focus(); return window.__guest.open({ record: "stall:pies", field: "site" }); });
    const dialog = await until(() => Promise.race([taken.then(() => "answered"), tab.locator(`${DIALOG}[open]`).count().then((count) => (count > 0 ? "asked" : undefined))]));
    if (dialog === "asked") await tab.keyboard.press("Escape");
    const stolen = await taken;
    claim("a press in the page opens nothing for a frame that takes the keyboard after it: the person is asked, or it is refused", stolen.ok === false && ["no-press", "declined"].includes(stolen.reason) && tabs.length === 0, { dialog, stolen, tabs: tabs.map((one) => one.url()) });

    /* And a press in another frame on the page is that frame's. */
    await rested();
    await tab.evaluate(() => { const other = document.createElement("iframe"); other.id = "other"; other.setAttribute("sandbox", "allow-scripts"); other.srcdoc = "<button style='position:fixed;inset:0'>Another view</button>"; other.style.cssText = "position:fixed;right:0;bottom:0;width:120px;height:60px;z-index:2147483647"; document.body.append(other); });
    await tab.frameLocator("#other").locator("button").click();
    const borrowed = frame.evaluate(() => { window.focus(); document.getElementById("site").focus(); return window.__guest.open({ record: "stall:pies", field: "site" }); });
    const put = await until(() => Promise.race([borrowed.then(() => "answered"), tab.locator(`${DIALOG}[open]`).count().then((count) => (count > 0 ? "asked" : undefined))]));
    if (put === "asked") await tab.keyboard.press("Escape");
    const lent = await borrowed;
    claim("a press in another frame on the page opens nothing for this one: the person is asked, or it is refused", lent.ok === false && ["no-press", "declined"].includes(lent.reason) && tabs.length === 0, { put, lent, tabs: tabs.map((one) => one.url()) });
    await rested();
    await tab.frameLocator("#other").locator("button").click();
    await tab.evaluate(() => document.getElementById("other").remove());
    const left = frame.evaluate(() => { window.focus(); document.getElementById("prices").focus(); return window.__guest.open({ record: "stall:pies", field: "prices" }); });
    const about = await until(() => Promise.race([left.then(() => "answered"), tab.locator(`${DIALOG}[open]`).count().then((count) => (count > 0 ? "asked" : undefined))]));
    if (about === "asked") await tab.keyboard.press("Escape");
    const after0 = await left;
    claim("a view acts only from a press in it, whatever else was on the page", after0.ok === false && ["no-press", "declined", "refused"].includes(after0.reason) && tabs.length === 0, { about, after: after0, tabs: tabs.map((one) => one.url()) });

    // ── the app's form, sent from inside the view ──
    await rested();
    const page0 = await press("page");
    await until(async () => tabs.length > 0);
    await until(async () => tabs[0]?.url().startsWith(HOST));
    claim("a press opens the form's own page", page0.answer?.ok && tabs.length === 1 && tabs[0].url() === `${HOST}/forms/coming`, { page: page0, tabs: tabs.map((one) => one.url()) });
    await tab.bringToFront();
    for (const one of tabs.splice(0)) await one.close();
    await rested();
    const had = answers().length;
    const sent = await press("send");
    const bare = (made) => made && { kind: made.record?.kind, label: made.record?.label, people: made.record?.people, lunch: made.record?.lunch, by: made.author?.kind, named: made.author?.name, roles: made.author?.roles };
    const last = () => ({ record: answers().at(-1), author: served.store.log.all().at(-1)?.author, via: served.store.log.all().at(-1)?.via });
    const fromFrame = last();
    const wire = JSON.stringify(await frame.evaluate(() => [window.__seen, window.__answers]));
    claim("the frame was handed nothing of anybody's answer, its own included", !/Omar Haddad|coming:|form:/.test(wire), wire.slice(0, 600));

    // a view the person has only just come to, by a press of the page's
    await open("comes");
    const held = answers().length;
    await tab.click("#go");
    frame = await guest("comes");
    for (const name of ["send", "prices"]) {
      const put = await until(async () => (await frame.evaluate((key) => window.__answers[key] !== undefined, name)) || ((await tab.locator(`${DIALOG}[open]`).count()) > 0 ? "asked" : undefined));
      if (put === "asked") await tab.keyboard.press("Escape");
      await answer(name);
    }
    const came = await frame.evaluate(() => window.__answers);
    claim("a view acts only from a press in it, however the person came to it", came.send?.ok === false && came.prices?.ok === false && tabs.length === 0 && answers().length === held, { came, tabs: tabs.map((one) => one.url()) });

    // the worker view's data-form
    await open("worker");
    await tab.waitForSelector("button[data-form]");
    await tab.fill("input[name=label]", "Ada Byron");
    await tab.fill("input[name=people]", "2");
    await tab.selectOption("select[name=lunch]", "pie");
    await tab.click("button[data-form]");
    await until(async () => answers().length === had + 2);
    const fromWorker = last();
    /* What the host says beside the button. */
    const note = () => tab.evaluate(() => [...document.querySelectorAll("*")].map((one) => one.shadowRoot?.querySelector("[data-graview-refused-note]")?.textContent).find(Boolean) ?? null);
    const said = await until(note);
    await tab.fill("input[name=people]", "99");
    await tab.click("button[data-form]");
    const refused = await until(note, (now) => now && now !== said);

    // the form's own page
    await open("form");
    await tab.waitForSelector("form");
    await tab.getByLabel(/label|name/i).first().fill("Ada Byron");
    await tab.getByLabel(/people/i).first().fill("2");
    const lunch = tab.getByLabel(/lunch/i).first();
    if ((await lunch.evaluate((one) => one.tagName)) === "SELECT") await lunch.selectOption("pie");
    else await tab.getByText("pie", { exact: false }).first().click();
    await tab.click("button[type=submit]");
    const own = await until(() => tab.evaluate(() => (window.__made().record?.label === "Ada Byron" ? window.__made() : undefined)));
    const same = JSON.stringify(bare(own));
    claim("a signed-out visitor's answer sent from the frame makes the record the form's own page makes, as a visitor made for it, and is answered in the form's own words", sent.answer?.ok === true && sent.answer.said === "Received — thank you." && sent.answer.next === "The gate opens at ten." && JSON.stringify(bare(fromFrame)) === same, { sent, fromFrame, own });
    claim("a worker view's data-form does the same, and says so beside the button", JSON.stringify(bare(fromWorker)) === same && fromWorker.author.id !== fromFrame.author.id && said === "Received — thank you. The gate opens at ten.", { fromWorker, own, said });
    claim("an answer the form does not take makes nothing, and says why beside the button", /was not made/.test(refused ?? "") && answers().length === had + 2, { refused, answers: answers().length });

    // ── a frame as tall as the window ──
    await open("fits");
    frame = await guest("fits");
    await frames(5);
    const fits = async () => ({ ...(await stands()), told: await frame.evaluate(() => window.__told.at(-1)), inner: await frame.evaluate(() => ({ height: innerHeight, scrolls: document.documentElement.scrollHeight > innerHeight })), page: await tab.evaluate(() => { const bars = [...document.querySelectorAll("header, [data-graview-bar]")].map((one) => one.getBoundingClientRect()).filter((box) => box.height > 0 && box.top <= 1); return Math.max(0, ...bars.map((box) => box.bottom)); }) });
    const whole = await until(fits, (now) => now && Math.abs(now.bottom - now.window) <= 1);
    claim("a frame whose height is the window's is exactly the part of it a person sees, below the page's own bar", Math.abs(whole.bottom - whole.window) <= 1 && Math.abs(whole.height - (whole.window - Math.max(0, whole.top))) <= 1 && whole.inner.scrolls && whole.inner.height === Math.round(whole.height), whole);
    await frame.evaluate(() => scrollTo(0, 900));
    await frames(3);
    const pinned = await frame.evaluate(() => ({ bar: document.getElementById("bar").getBoundingClientRect().top, scrolled: scrollY }));
    claim("it scrolls inside itself, and a bar it makes position: sticky pins to its top", pinned.scrolled === 900 && pinned.bar === 0, pinned);
    await tab.setViewportSize({ width: 1000, height: 640 });
    const smaller = await until(fits, (now) => now && Math.abs(now.bottom - 640) <= 1);
    claim("and it follows the window as it is made smaller", Math.abs(smaller.bottom - 640) <= 1 && smaller.width <= 1000, smaller);
    claim("the host page throws nothing", report.pageErrors.length === 0, report.pageErrors);
    report.engineNotes = { engine, askedForSite: site.asked };
  } finally {
    for (const server of servers) server.close();
    rmSync(out, { recursive: true, force: true });
  }
}
