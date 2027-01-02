/**
 * WHAT A PAGE HAD WHEN IT NEVER GOT READY. A harness that waits for a page
 * to say it is ready (`window.__ready`) and times out crashes with
 * "Timeout 30000ms exceeded" and nothing else: no verdict, and no word of
 * what the page was doing. `watchLoads(page)` listens from before the page
 * is opened — its page errors, its console's errors and warnings, each
 * request, which finished, which failed and which answered 400 or more — and
 * `stallOf(page, watched, { entry })` says it all with what the page can
 * still say of itself: its readyState, whether its entry script was fetched
 * and ran, the globals it set, and the start of its text.
 *
 * A harness records it as a named failing claim and writes its verdict
 * (scripts/lib/guest-drop-suite.mjs, the first to use it, after the guest
 * harness's drop run in WebKit timed out waiting for `window.__ready` on
 * Nightly 53311108659 and left no verdict).
 */

/** Listen to a page's loads from now on: call before `goto`, and `reset()` before each. */
export function watchLoads(page) {
  const watched = {
    pageErrors: [],
    console: [],
    requests: new Map(),
    since: Date.now(),
    reset() {
      this.pageErrors.length = 0;
      this.console.length = 0;
      this.requests.clear();
      this.since = Date.now();
    },
  };
  const keyOf = (request) => `${request.method()} ${request.url()}`;
  page.on("pageerror", (error) => watched.pageErrors.push(String(error).slice(0, 300)));
  page.on("console", (message) => {
    if (message.type() === "error" || message.type() === "warning") watched.console.push(`${message.type()}: ${message.text().slice(0, 300)}`);
  });
  page.on("request", (request) => watched.requests.set(keyOf(request), { state: "asked", at: Date.now() }));
  page.on("requestfinished", (request) => {
    const kept = watched.requests.get(keyOf(request));
    if (kept && kept.state === "asked") kept.state = "finished";
  });
  page.on("requestfailed", (request) => {
    const kept = watched.requests.get(keyOf(request));
    if (kept) Object.assign(kept, { state: "failed", why: request.failure()?.errorText ?? "unsaid" });
  });
  page.on("response", (response) => {
    const kept = watched.requests.get(keyOf(response.request()));
    if (kept) kept.status = response.status();
  });
  return watched;
}

/**
 * What the page had: `entry` is the path of the script that sets the page up
 * (`/entry.js`), and `globals` the names it sets on `window`, in the order it
 * sets them, so the last one set says how far it got.
 */
export async function stallOf(page, watched, { entry, globals = [], answerMs = 5_000 } = {}) {
  const requests = [...watched.requests.entries()].map(([key, { at, ...one }]) => ({ request: key, ...one, afterMs: at - watched.since }));
  const path = (key) => {
    try {
      return new URL(key.split(" ").slice(1).join(" ")).pathname;
    } catch {
      return key;
    }
  };
  const entryRequest = requests.find((one) => path(one.request) === entry);
  // A page whose thread is held answers no evaluate: asked for a few seconds at most, so the verdict is still written.
  let gaveUp;
  const unanswered = new Promise((resolve) => {
    gaveUp = setTimeout(() => resolve({ unreadable: `the page did not answer in ${answerMs} ms` }), answerMs);
  });
  const answered = page
    .evaluate(
      (names) => ({
        readyState: document.readyState,
        url: location.href,
        globals: Object.fromEntries(names.map((name) => [name, window[name] === undefined ? "unset" : typeof window[name] === "function" ? "function" : typeof window[name] === "object" ? (Array.isArray(window[name]) ? `array of ${window[name].length}` : "object") : String(window[name])])),
        failures: Array.isArray(window.__failures) ? window.__failures.slice(0, 5) : undefined,
        problems: Array.isArray(window.__problems) ? window.__problems.slice(0, 5) : undefined,
        drawn: document.querySelector("[data-graview-drawn]") !== null,
        text: (document.body?.innerText ?? "").replace(/\s+/g, " ").trim().slice(0, 300),
        scripts: performance.getEntriesByType("resource").filter((one) => one.initiatorType === "script" || one.name.endsWith(".js")).length,
      }),
      globals,
    )
    .catch((error) => ({ unreadable: String(error).slice(0, 300) }));
  const inPage = await Promise.race([answered, unanswered]);
  clearTimeout(gaveUp);
  return {
    page: inPage,
    entry: entry === undefined ? undefined : entryRequest ? { state: entryRequest.state, status: entryRequest.status, why: entryRequest.why } : "never asked for",
    pageErrors: watched.pageErrors.slice(0, 10),
    console: watched.console.slice(0, 20),
    failed: requests.filter((one) => one.state === "failed").slice(0, 20),
    answeredBadly: requests.filter((one) => (one.status ?? 0) >= 400).slice(0, 20),
    unfinished: requests.filter((one) => one.state === "asked").slice(0, 20),
    requests: requests.length,
  };
}
