import { mkdtempSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { afterAll, describe, expect, it } from "vitest";
import { pushTarget, pushView } from "../../src/push.js";

/**
 * `graview view push` (HQ feature:f-frame-view-delivered-whole): a finished
 * page put on an app as the file it is, so no model types its HTML. It is
 * checked as `graview view check` checks it and nothing is sent when that
 * fails; the host's answer is said; and the token is in nothing it prints.
 */
const dir = mkdtempSync(join(tmpdir(), "graview-push-"));
afterAll(() => rmSync(dir, { recursive: true, force: true }));
const file = (name: string, text: string) => {
  writeFileSync(join(dir, name), text);
  return join(dir, name);
};
const APP = "packages/core/tests/document/fixtures/org.gdd.json";
const page = file("front.html", `<!doctype html><title>Front</title>${"x".repeat(449_000)}`);
const good = file("good.json", JSON.stringify({ name: "front", attach: "home", cardinality: "many", bleed: "full", reads: { kinds: ["person"] } }));
const TOKEN = "gvt_not-to-be-said";
const CLOUD_APP = "https://endash.graview.app/a/homes";

async function push(argv: readonly string[], answer: (url: string, init: RequestInit) => Response | Promise<Response> = () => ok(), env: Record<string, string> = { GRAVIEW_TOKEN: TOKEN }, stdin = "") {
  const sent: { readonly url: string; readonly init: RequestInit }[] = [];
  let out = "";
  let err = "";
  const code = await pushView(argv, {
    fetch: (async (url: string, init: RequestInit) => {
      sent.push({ url, init });
      return answer(url, init);
    }) as typeof fetch,
    env,
    stdin: () => stdin,
    out: (said) => (out += said),
    err: (said) => (err += said),
  });
  return { code, sent, out, err };
}
const json = (status: number, body: unknown) => new Response(JSON.stringify(body), { status, headers: { "content-type": "application/json" } });
const ok = (more: object = {}) => json(200, { ok: true, app: { id: "app_1", name: "Homes", url: CLOUD_APP }, view: "front", replaced: false, bytes: 449_035, max: 2_097_152, ...more });

describe("graview view push", () => {
  it("sends nothing when the check fails, with the app's declaration to hand or not", async () => {
    const unsound = file("unsound.json", JSON.stringify({ name: "front", attach: "home", cardinality: "many", bleed: "wide" }));
    const bare = await push([page, "--app", CLOUD_APP, "--manifest", unsound]);
    expect([bare.code, bare.sent.length]).toEqual([1, 0]);
    expect(bare.err).toContain("view-bleed");
    const ofNoKind = file("no-kind.json", JSON.stringify({ name: "front", attach: "castle", cardinality: "many" }));
    const against = await push([page, "--app", CLOUD_APP, "--manifest", ofNoKind, "--declaration", APP]);
    expect([against.code, against.sent.length]).toEqual([1, 0]);
    expect(against.err).toContain('"castle", which is no kind of this app');
  });

  it("sends the file and its manifest whole, with the token as a bearer, and says the size, the cap and where to look", async () => {
    const pushed = await push([page, "--app", CLOUD_APP, "--manifest", good, "--declaration", APP]);
    expect(pushed.err).toBe("");
    expect(pushed.code).toBe(0);
    expect(pushed.sent.map((one) => one.url)).toEqual([`https://graview.cloud/api/apps/${encodeURIComponent(CLOUD_APP)}/views`]);
    const { init } = pushed.sent[0]!;
    expect(new Headers(init.headers).get("authorization")).toBe(`Bearer ${TOKEN}`);
    const form = init.body as FormData;
    expect((form.get("html") as File).size).toBe(449_035);
    expect(JSON.parse(form.get("manifest") as string)).toMatchObject({ attach: "home", bleed: "full" });
    expect(pushed.out).toContain("438.5 KB of the 2.00 MB the host takes (21%)");
    expect(pushed.out).toContain(`Look at it: ${CLOUD_APP}`);
  });

  it("says what the host refused, with each finding, and the cap where the page is too big", async () => {
    const refused = await push([page, "--app", CLOUD_APP, "--manifest", good], () => json(422, { error: "invalid_view", said: "It will not do.", findings: ["One thing.", { message: "Another.", fix: "Mend it." }] }));
    expect(refused.code).toBe(1);
    expect(refused.err).toMatch(/It will not do\.[\s\S]*ERROR One thing\.[\s\S]*ERROR Another\.[\s\S]*fix: Mend it\./);
    const big = await push([page, "--app", CLOUD_APP, "--manifest", good], () => json(413, { error: "too_large", said: "Too big.", max: 1024 * 100 }));
    expect(big.err).toContain("It is 438.5 KB, and the host takes 100.0 KB at most.");
    const none = await push([page, "--app", CLOUD_APP, "--manifest", good], () => json(401, { error: "unauthenticated" }), {});
    expect(none.err).toContain("GRAVIEW_TOKEN");
  });

  it("asks the host to keep nothing with --check, and never keeps one on a misspelled flag", async () => {
    const checked = await push([page, "--app", CLOUD_APP, "--manifest", good, "--check"]);
    expect(checked.sent[0]!.url).toMatch(/\/views\?check=1$/);
    expect(checked.out).toContain("Nothing was kept.");
    const misspelled = await push([page, "--app", CLOUD_APP, "--manifest", good, "--chek"]);
    expect([misspelled.code, misspelled.sent.length]).toEqual([1, 0]);
  });

  it("asks a served address which app it serves, with the key the address carries", async () => {
    const served = await push([page, "--app", "http://127.0.0.1:5903/?graview_key=run-key", "--manifest", good, "--as", "nora", "--roles", "keeper"], (url) => (url.endsWith("/api/apps") ? json(200, { apps: [{ id: "homes" }] }) : ok()), {});
    expect(served.sent.map((one) => one.url)).toEqual(["http://127.0.0.1:5903/api/apps", "http://127.0.0.1:5903/api/apps/homes/views"]);
    expect(new Headers(served.sent[1]!.init.headers).get("authorization")).toBe("Bearer run-key");
    expect(new Headers(served.sent[1]!.init.headers).get("x-graview-seat")).toBe("nora");
  });

  it("never prints the token, takes none as an argument, follows no redirect with it and sends none over plain http", async () => {
    const echoed = await push([page, "--app", CLOUD_APP, "--manifest", good], () => json(403, { error: "forbidden", said: `No: ${TOKEN}\u001b[2J` }));
    expect(echoed.err).toContain("No: …[2J");
    expect((await push([page, "--app", CLOUD_APP, "--manifest", good, "--json"], () => ok({ said: TOKEN }))).out).not.toContain(TOKEN);
    const argued = await push([page, "--app", CLOUD_APP, "--manifest", good, "--token", TOKEN]);
    expect([argued.code, argued.sent.length, argued.err.includes(TOKEN)]).toEqual([1, 0, false]);
    const moved = await push([page, "--app", CLOUD_APP, "--manifest", good], () => new Response(null, { status: 307, headers: { location: "https://elsewhere.example/" } }));
    expect([moved.code, moved.sent.length, moved.sent[0]!.init.redirect]).toEqual([1, 1, "manual"]);
    const plain = await push([page, "--app", "http://homes.example/a/homes", "--manifest", good]);
    expect([plain.code, plain.sent.length]).toEqual([1, 0]);
    const broken = await push([page, "--app", CLOUD_APP, "--manifest", good, "--token-stdin"], undefined, {}, "two\nlines");
    expect([broken.code, broken.sent.length, broken.err.includes("lines")]).toEqual([1, 0, false]);
    const piped = await push([page, "--app", CLOUD_APP, "--manifest", good, "--token-stdin"], undefined, {}, `${TOKEN}\n`);
    expect(new Headers(piped.sent[0]!.init.headers).get("authorization")).toBe(`Bearer ${TOKEN}`);
  });

  it("keeps each token to the host it is for", async () => {
    const LOCAL = "http://127.0.0.1:5903";
    const apps = (url: string) => (url.endsWith("/api/apps") ? json(200, { apps: [{ id: "homes" }] }) : ok());
    const bearer = (pushed: Awaited<ReturnType<typeof push>>) => pushed.sent.map((one) => new Headers(one.init.headers).get("authorization"));
    expect(bearer(await push([page, "--app", `${LOCAL}/`, "--manifest", good], apps))).toEqual([null, null]);
    expect((await push([page, "--app", `${LOCAL}/`, "--manifest", good], () => json(401, {}))).err).toContain(`GRAVIEW_TOKEN was not sent to ${LOCAL}`);
    expect(bearer(await push([page, "--app", `${LOCAL}/`, "--manifest", good], apps, { GRAVIEW_TOKEN: TOKEN, GRAVIEW_HOST: LOCAL }))).toEqual([`Bearer ${TOKEN}`, `Bearer ${TOKEN}`]);
    expect(bearer(await push([page, "--app", `${LOCAL}/a/homes?graview_key=run-key`, "--host", "https://graview.cloud", "--manifest", good]))).toEqual([`Bearer ${TOKEN}`]);
  });

  it("guesses no app for an address that names none", async () => {
    for (const argv of [["https://homes.graview.app"], ["https://graview.cloud/"], ["http://127.0.0.1:5903/", "--host", "https://graview.cloud"]]) {
      const pushed = await push([page, "--app", ...argv, "--manifest", good]);
      expect([pushed.code, pushed.sent.length], argv.join(" ")).toEqual([1, 0]);
      expect(pushed.err).toContain("names no app");
    }
  });

  it("asks this machine's own address before GRAVIEW_HOST, and --host before either", () => {
    expect(pushTarget("http://127.0.0.1:5903/", undefined, "https://graview.cloud").base).toBe("http://127.0.0.1:5903");
    expect(pushTarget("app_1", undefined, "https://graview.example/")).toEqual({ base: "https://graview.example", app: "app_1" });
    expect(pushTarget("app_1", undefined, undefined).base).toBe("https://graview.cloud");
    expect(pushTarget(CLOUD_APP, "https://staging.example", "https://graview.example").base).toBe("https://staging.example");
  });
});
