import "@graview/core/serving";
import { describe, expect, it } from "vitest";
import { checkFrameAsks } from "../../src/headless/frame-asks.js";
import { asksIn } from "../../src/headless/asks-in-page.js";
import { checkFrameView, type FrameViewManifest } from "../../src/host/manifest.js";
import { fair, fairApp, passerBy } from "./fair.js";

/**
 * WHAT A FRAME VIEW'S MANIFEST SAYS OF THE WINDOW, ITS FILES AND THE APP'S
 * FORMS (HQ feature:f-frame-view-window-open-form-file), and what its page
 * asks of its host, judged before either is kept.
 */
const home: FrameViewManifest = { name: "home", attach: "home", cardinality: "many", reads: { kinds: ["stall"] } };
const said = (more: Partial<FrameViewManifest> | Record<string, unknown>) => checkFrameView({ ...home, ...more } as FrameViewManifest, { schema: fairApp.schema as never, policy: fairApp.policy as never, forms: fairApp.forms! });

describe("checkFrameView", () => {
  it("takes a home as tall as the window that reads a file and sends a form", () => {
    expect(said({ height: "window", files: ["stall.prices"], forms: ["coming"] })).toEqual([]);
  });
  it("names a files entry that is no file field, no kind, or of a kind it is not handed", () => {
    expect(said({ files: ["stall.note"] })).toEqual(['The view\'s files names "stall.note", which holds no picture, video or file.']);
    expect(said({ files: ["shed.prices"] })).toEqual(['The view\'s files names "shed.prices", and shed is no kind of this app.']);
    expect(said({ files: ["plan.prices"] })[0]).toContain('add "plan" to its reads.kinds');
    expect(said({ files: ["prices"] })[0]).toContain("a kind and its field");
    expect(said({ files: "stall.prices" })[0]).toContain("a list");
  });
  it("names a form the app does not declare", () => {
    expect(said({ forms: ["going"] })).toEqual(['The view\'s forms names "going", which is no visitor form of this app.']);
    expect(said({ forms: ["constructor"] })).toHaveLength(1);
  });
  it("takes height window only of a home or a place that flows", () => {
    expect(said({ height: 400 })[0]).toContain('it is "window"');
    expect(said({ attach: "stall", cardinality: "one", height: "window" })[0]).toContain("Only a view that is a place");
    expect(said({ attach: "stall", title: "Stalls", height: "window" })).toEqual([]);
    expect(said({ attach: "stall", title: "Stalls", height: "window", flows: false })[0]).toContain("one of the two");
  });
});

const page = `<!doctype html><script>
  const g = await connectGuest();
  g.onViewport(({ top }) => place(top));
  pies.onclick = () => g.open({ record: pie.id, field: "site" });
  send.onclick = async () => { const said = await g.submitForm("coming", Object.fromEntries(new FormData(form))); };
  more.onclick = () => g.openForm("coming");
  const prices = await g.file(pie.id, "prices");
  window.open("https://elsewhere.example");
</script>`;

describe("graview view check of a frame's page", () => {
  it("finds each call the page makes of its guest, and none of anything else's", () => {
    expect(asksIn(page)).toEqual({ open: ["site"], openForm: ["coming"], submitForm: ["coming"], file: ["prices"], onViewport: true, scrollTo: false, any: true });
    expect(asksIn('<script>window.open("x"); zip.file("a", "b")</script>').any).toBe(false);
  });

  it("makes each once, on the seed's records, and writes nothing", async () => {
    const store = fair();
    const before = store.snapshot();
    const asks = await checkFrameAsks({ app: fairApp as never, store: store as never, principal: passerBy, page, manifest: { ...home, files: ["stall.prices"], forms: ["coming"] } });
    expect(asks.map((one) => [one.call, one.ok])).toEqual([
      ['guest.open({ record, field: "site" })', true],
      ['guest.openForm("coming")', true],
      ['guest.submitForm("coming", values)', true],
      ['guest.file(record, "prices")', true],
      ["guest.onViewport(…)", true],
    ]);
    expect(asks[0]!.says).toContain("https://pies.example/menu");
    expect(asks[2]!.says).toContain("Received — thank you.");
    expect(asks[3]!.says).toContain("prices.csv");
    expect(store.snapshot()).toEqual(before);
  });

  it("fails what the manifest does not name and a field that opens nothing", async () => {
    const asks = await checkFrameAsks({ app: fairApp as never, store: fair() as never, principal: passerBy, page: page.replace('"site"', '"note"'), manifest: home });
    expect(asks.filter((one) => !one.ok).map((one) => one.call)).toEqual(['guest.open({ record, field: "note" })', 'guest.openForm("coming")', 'guest.submitForm("coming", values)', 'guest.file(record, "prices")']);
  });
});
