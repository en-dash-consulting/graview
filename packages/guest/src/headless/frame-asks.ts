import { isVisitorAuthor, type AnySchema, type GraviewApp, type HostForms, type Principal, type Store } from "@graview/core";
import { openGuest, type Guest } from "../channel.js";
import { createGuestAsks } from "../host/asks.js";
import { fieldOf, opensAs } from "../host/opens.js";
import type { FrameViewManifest } from "../host/manifest.js";
import { createGuestHost, plainNode } from "../host/session.js";
import { kindsRead } from "../host/total.js";
import { storedFilesOf } from "../host/marks.js";
import { GUEST_ASKS, GUEST_PROTOCOL, type HostHello } from "../protocol.js";
import { asksIn, type AsksIn } from "./asks-in-page.js";
import { rehearseForm, sampleAnswer } from "./form-sample.js";

/*
 * WHAT A FRAME'S PAGE ASKS ITS HOST TO DO, DONE ONCE WITH NO PAGE (HQ
 * feature:f-frame-view-window-open-form-file): `graview view check` runs
 * no frame's page, but each call it makes of its guest is made here — by
 * the same client, over a port, to the same judge a page's host asks — on
 * the seed's own records, with and without a press. Nothing is opened,
 * nothing is sent and the store is not written: the form is rehearsed.
 */

/** What became of one call. */
export interface FrameAskChecked {
  /** The call, as the page makes it: `guest.open({ field: "site" })`. */
  readonly call: string;
  readonly ok: boolean;
  readonly says: string;
}

export interface CheckFrameAsksOptions<S extends AnySchema> {
  readonly app: GraviewApp<S>;
  readonly store: Store<S>;
  readonly principal: Principal;
  readonly manifest: FrameViewManifest;
  /** The frame's page, or its script. */
  readonly page: string;
}

const ORIGIN = "https://app.example";

export async function checkFrameAsks<S extends AnySchema>(options: CheckFrameAsksOptions<S>): Promise<readonly FrameAskChecked[]> {
  const { app, manifest, principal } = options;
  const store = options.store as unknown as Store<AnySchema>;
  const asks: AsksIn = asksIn(options.page);
  const done: FrameAskChecked[] = [];
  if (!asks.any) return done;
  const kinds = kindsRead(manifest);
  const graph = store.seenBy(principal).graph;
  const records = kinds.flatMap((kind) => graph.nodesOfKind(kind as never) as unknown as readonly (Readonly<Record<string, unknown>> & { readonly id: string })[]);
  const shape = (kind: string) => Object.keys((store.schema.tryDefinition(kind)?.fields as { readonly shape?: object } | undefined)?.shape ?? {});

  /* What would have been opened, and whether a person pressed. */
  const opened: string[] = [];
  let pressed = false;
  const link = () => ({ href: "", rel: "", click(this: { href: string }) { opened.push(this.href); }, remove() {} });
  const window = {
    URL,
    location: { origin: ORIGIN },
    document: { baseURI: `${ORIGIN}/`, createElement: link, body: { append() {} } },
    open: () => ({ opener: null, close() {}, document: { createElement: link, body: { append() {} } } }),
    /* No host here serves the file: as many bytes as its record says, and none of them its own. */
    fetch: (at: string) => Promise.resolve(new Response(new Uint8Array(records.flatMap((record) => Object.values(record).flatMap(storedFilesOf)).find((one) => new URL(one.href, `${ORIGIN}/`).href === at)?.bytes ?? 0))),
  } as unknown as Window & typeof globalThis;
  const forms: HostForms = {
    declared: app.forms ?? {},
    href: (form) => `/forms/${encodeURIComponent(form)}`,
    submit: (form, values) => Promise.resolve(rehearseForm(app as unknown as GraviewApp, store, form, values, manifest.name)),
  };
  const channel = new MessageChannel();
  const host = createGuestHost({
    store,
    principal,
    view: manifest.name,
    nonce: "graview-view-check",
    send: (message, transfer) => channel.port1.postMessage(message, [...(transfer ?? [])]),
    input: () => ({ nodes: records.map(({ id }) => ({ id })) }),
    onAsk: createGuestAsks({
      window,
      schema: store.schema as AnySchema,
      view: manifest.name,
      title: manifest.title ?? manifest.name,
      ...(manifest.files ? { files: manifest.files } : {}),
      ...(manifest.forms ? { forms: manifest.forms } : {}),
      hostForms: () => forms,
      press: { take: () => Promise.resolve(pressed ? "yes" : "no"), used: () => undefined },
      confirm: () => Promise.resolve(true),
      showsForm: () => !isVisitorAuthor(principal),
      act: () => true,
      /* No page here to scroll: what would scroll it says it was done. */
      scroll: () => Promise.resolve(true),
    }),
    onHears: (events) => {
      if (events.includes("viewport")) channel.port1.postMessage({ type: "viewport", top: 0, height: 900, width: 1440 });
    },
  });
  channel.port1.onmessage = (event) => host.receive(event.data);
  let hear: ((event: MessageEvent) => void) | undefined;
  const guest: Guest = openGuest(
    {
      listen(heard) {
        hear = heard;
        return () => undefined;
      },
      fromHost: () => true,
      ready: () => undefined,
    },
    {},
  ).guest;
  const hello: HostHello = { graview: "host-hello", protocol: GUEST_PROTOCOL, nonce: "graview-view-check", view: manifest.name, asks: GUEST_ASKS };
  hear?.({ data: hello, ports: [channel.port2] } as unknown as MessageEvent);
  host.push();

  /* Once with no press, which does nothing, and once with one. */
  const twice = async <A extends { readonly ok: boolean }>(call: string, ask: () => Promise<A>, says: (answer: Extract<A, { ok: true }>) => string): Promise<void> => {
    pressed = false;
    const alone = await ask();
    pressed = true;
    const answer = await ask();
    if (alone.ok) done.push({ call, ok: false, says: "was done with nothing pressed." });
    else if (answer.ok) done.push({ call, ok: true, says: says(answer as Extract<A, { ok: true }>) });
    else done.push({ call, ok: false, says: `is refused: ${(answer as unknown as { message: string }).message}` });
  };
  const named = (record: { readonly id: string }) => `“${plainNode(store, record as never).label ?? record.id}”`;

  try {
    for (const field of asks.open) {
      const call = `guest.open({ record, field: ${field === undefined ? "…" : `"${field}"`} })`;
      const fields = kinds.flatMap((kind) => shape(kind).filter((one) => (field === undefined || one === field) && opensAs(fieldOf(store.schema as AnySchema, kind, one))).map((one) => [kind, one] as const));
      if (fields.length === 0) {
        done.push({ call, ok: false, says: field === undefined ? "opens nothing: no kind the view is handed has a url, an email, a phone or a file." : `opens nothing: “${field}” is no url, email, phone or file of a kind the view is handed.` });
        continue;
      }
      const found = fields.flatMap(([kind, one]) => records.filter((record) => record["kind"] === kind && record[one] !== undefined && record[one] !== null && record[one] !== "").slice(0, 1).map((record) => [record, one] as const))[0];
      if (!found) done.push({ call, ok: true, says: "was not tried: no record the seat sees holds one to open." });
      else
        await twice(call, () => guest.open({ record: found[0].id, field: found[1] }), () => `opens ${opened.at(-1)} of ${named(found[0])} when pressed, and nothing without a press.`);
    }
    /* A name worked out as it runs may be any the manifest names. */
    const every = (names: readonly (string | undefined)[]) => new Set(names.flatMap((one): readonly (string | undefined)[] => (one === undefined ? (manifest.forms ?? [undefined]) : [one])));
    for (const form of every(asks.openForm))
      await twice(`guest.openForm(${form === undefined ? "…" : `"${form}"`})`, () => guest.openForm(form ?? "…"), () => `opens the page of the “${form}” form when pressed, and nothing without a press.`);
    for (const form of every(asks.submitForm)) {
      const call = `guest.submitForm(${form === undefined ? "…" : `"${form}"`}, values)`;
      const values = form === undefined ? {} : sampleAnswer(app as unknown as GraviewApp, store, form);
      pressed = false;
      const alone = await guest.submitForm(form ?? "…", values);
      pressed = true;
      const answer = await guest.submitForm(form ?? "…", values);
      if (alone.ok) done.push({ call, ok: false, says: "was sent with nothing pressed." });
      else if (answer.ok) done.push({ call, ok: true, says: `sends the form when pressed, and nothing without a press: a sample answer would be taken, and the view told “${answer.said}”` });
      /* The check's own sample may be none the form takes: said, and the form's page judges a person's. */
      else if (answer.reason === "failed") done.push({ call, ok: true, says: `sends the form when pressed; the check's sample answer was not taken: ${answer.message}` });
      else done.push({ call, ok: false, says: `is refused: ${answer.message}` });
    }
    for (const field of asks.file) {
      const call = `guest.file(record, ${field === undefined ? "…" : `"${field}"`})`;
      const listed = (manifest.files ?? []).map((one) => one.split(".") as [string, string]).filter(([, one]) => field === undefined || one === field);
      if (listed.length === 0) {
        done.push({ call, ok: false, says: `is refused: the manifest names ${field === undefined ? "no file field" : `no “${field}” of a kind`} in its files.` });
        continue;
      }
      const found = listed.flatMap(([kind, one]) => records.filter((record) => record["kind"] === kind && storedFilesOf(record[one]).length > 0).slice(0, 1).map((record) => [record, one] as const))[0];
      if (!found) {
        done.push({ call, ok: true, says: "was not tried: no record the seat sees holds a file there." });
        continue;
      }
      const answer = await guest.file(found[0].id, found[1]);
      done.push(answer.ok ? { call, ok: true, says: `is handed “${answer.name}” of ${named(found[0])}, ${answer.data.byteLength.toLocaleString("en-US")} bytes.` } : { call, ok: false, says: `is refused: ${answer.message}` });
    }
    if (asks.scrollTo) await twice("guest.scrollTo(…)", () => guest.scrollTo({ top: 0 }), () => "brings that part of the view into sight when pressed, and nothing without a press.");
    if (asks.onViewport) {
      const heard = await Promise.race([new Promise<string>((told) => guest.onViewport((one) => told(`${one.width} by ${one.height} at ${one.top}`))), new Promise<undefined>((late) => setTimeout(() => late(undefined), 1_000))]);
      done.push({ call: "guest.onViewport(…)", ok: heard !== undefined, says: heard === undefined ? "heard nothing." : `hears the window the frame is seen through (${heard} here), as the page scrolls and the window is resized.` });
    }
  } finally {
    host.dispose();
    guest.close();
    channel.port1.close();
    channel.port2.close();
  }
  return done;
}

/** The calls in lines, as `graview view check` prints them. */
export const frameAsksText = (checked: readonly FrameAskChecked[]): string => checked.map((one) => `  ${one.ok ? "ok   " : "ERROR"} ${one.call} ${one.says}\n`).join("");
