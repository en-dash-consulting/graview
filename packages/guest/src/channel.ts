import {
  GUEST_PROTOCOL,
  isHostHello,
  navigateRequest,
  type GuestAnswer,
  type GuestAsk,
  type GuestAsked,
  type GuestFileHanded,
  type GuestFormSent,
  type GuestOpened,
  type GuestViewport,
  type GuestEvent,
  type GuestLinked,
  type GuestNode,
  type GuestNavigateTo,
  type GuestProps,
  type GuestRequest,
  type HostMessage,
} from "./protocol.js";

/**
 * A GUEST'S ONE CHANNEL to the host that started it. It can read what the
 * host pushed and ask; it cannot reach the store, and an act it asks for
 * is the viewer's to be refused.
 */
export interface Guest {
  /** What the host last pushed, or undefined until the first push. */
  readonly props: GuestProps | undefined;
  /** Called with every push. Returns the unsubscribe. */
  subscribe(listener: (props: GuestProps) => void): () => void;
  /** Whether the host has it off the page, out of sight: a frame kept for a return, its page left. */
  readonly away: boolean;
  /**
   * Called as the host takes it off the page (`true`) and puts it back
   * (`false`). The frame's client pauses its playing `<video>` and
   * `<audio>` itself; a sound of the guest's own making (Web Audio) is
   * its to stop here. Returns the stop.
   */
  onAway(listener: (away: boolean) => void): () => void;
  /** Ask for an act by name — or several of it, as one change and one undo, with a list of arguments (FR-193). Resolves with the host's answer; never rejects for a refusal. */
  act(name: string, args?: Readonly<Record<string, unknown>> | readonly Readonly<Record<string, unknown>>[]): Promise<GuestAnswer>;
  /**
   * Ask the host to go to a record, by its id, or to one of the app's named
   * places or a kind's list (`{ place: slug }`, one `props.places` lists, or
   * a kind's plural) — narrowed (`where: { stage: "building" }`) and to a
   * section of the page (`section: "shipping-soon"`). A record the viewer
   * may not see, a place the app does not have, and a filter on a field the
   * kind does not have, go nowhere.
   */
  navigate(to: GuestNavigateTo): void;
  /**
   * A VIEW THAT PRESENTS SETS ITS SLIDE (Graview HQ
   * feature:f-present-mode-view-control): open the deck at `slide`, from 0,
   * or where it stood; while it is open, go to that slide; `false` leaves
   * it. `props.deck` says where it stands. Nothing for a view in no deck.
   */
  present(slide?: number | false): void;
  /**
   * THE RECORDS OF ANOTHER APP A RECORD LINKS (HQ
   * feature:f-frame-views-get-linked-reader), by a relation to another
   * app's kind the view reads, in the link's order: each as its own app
   * told whoever is looking (`label`, `describe`, `fields`, `href`, `app`),
   * or `{ denied: true }` where they may not open that app, or
   * `{ unread: true }` until it is read. A worker view's `graview.linked`.
   */
  linked(node: GuestNode | undefined, relation: string): readonly GuestLinked[];
  /**
   * HEAR THE WINDOW THE FRAME IS SEEN THROUGH (HQ
   * feature:f-frame-view-window-open-form-file): the part of it a person
   * sees, in this frame's own pixels, as the page scrolls and the window is
   * resized, at most once an animation frame and only while the frame is in
   * sight. What is drawn at `top` stays in sight, so a frame as tall as its
   * content pins by it. Called at once with the last one heard. Returns the
   * stop. Never called by a host older than it.
   */
  onViewport(listener: (viewport: GuestViewport) => void): () => void;
  /**
   * OPEN WHAT A RECORD'S FIELD HOLDS: its url, its email, its phone or its
   * file, in the host's hands. Ask it as a person presses: with no press it
   * opens nothing. The frame names a record it was handed and a field,
   * never an address. `index` is which of a list of files, from 0.
   */
  open(what: { readonly record: string; readonly field: string; readonly index?: number }): Promise<GuestOpened>;
  /** Open one of the app's visitor forms the view's manifest names (`forms`), on its own page, as a person presses. */
  openForm(form: string): Promise<GuestOpened>;
  /**
   * SEND ONE OF THE APP'S VISITOR FORMS from here, as a person presses: the
   * record the form's own page would make, under the same limits and checks.
   * Answered with what that page says once it is received, or why not, in a
   * sentence. `values` are the form's fields by name; a `FormData`'s entries
   * do (`Object.fromEntries(new FormData(form))`).
   */
  submitForm(form: string, values: Readonly<Record<string, unknown>>): Promise<GuestFormSent>;
  /**
   * BRING ONE OF ITS OWN PARTS INTO SIGHT (Graview HQ
   * feature:f-guest-scroll-host-window), as a person presses: an element of
   * the frame's page, or a distance from its top in its own pixels. Where
   * the frame's page scrolls inside itself it is scrolled there first; the
   * host then scrolls whatever scrolls the frame — the window, the panel at
   * Nearby, the box it is embedded in — so that part stands at the top of
   * what is seen. With nothing pressed, nothing moves (`no-press`).
   */
  scrollTo(to: Element | { readonly top: number }): Promise<GuestOpened>;
  /** The bytes of a file a record holds, where the view's manifest names the field (`files: ["dataset.source"]`): an `ArrayBuffer` of the frame's own. */
  file(record: string, field: string, index?: number): Promise<GuestFileHanded>;
  /** Ask for a height, in CSS pixels. */
  size(height: number): void;
  /** Ask for the height of an element whenever it changes. Returns the stop. In a worker, where nothing is laid out, it does nothing. */
  autoSize(element?: Element): () => void;
  close(): void;
}

/** A request before the nonce is put on it. */
export type Unsent = GuestRequest extends infer R ? (R extends GuestRequest ? Omit<R, "nonce"> : never) : never;

/**
 * Where a guest's hello comes from, and where it says it is ready: the
 * parent window for a frame, the worker's owner for a worker. Everything
 * after the hello is the port's, and the same for both.
 */
export interface GuestLink {
  /** Start hearing messages that might be the hello. Returns the stop. */
  listen(heard: (event: MessageEvent) => void): () => void;
  /** Whether a message came from where a hello may come from. */
  fromHost(event: MessageEvent): boolean;
  /** Say ready. */
  ready(message: { readonly graview: "guest-ready"; readonly protocol: number }): void;
}

/**
 * The guest's half of the protocol, whatever it runs in: say ready, take
 * the first hello from the host, and talk only over the port that came
 * with it, every request carrying the hello's nonce.
 */
export function openGuest(
  link: GuestLink,
  hooks: {
    readonly onEvent?: (event: GuestEvent) => void;
    /** Every message from the host, once the channel's own handling of it is done: a runtime's way to hear what is its own (FR-90). */
    readonly onMessage?: (message: HostMessage) => void;
  } = {},
): { readonly guest: Guest; send(request: Unsent): void } {
  let port: MessagePort | undefined;
  let nonce = "";
  let props: GuestProps | undefined;
  let next = 0;
  const listeners = new Set<(props: GuestProps) => void>();
  const awayListeners = new Set<(away: boolean) => void>();
  let away = false;
  const waiting = new Map<string | number, (answer: GuestAnswer) => void>();
  /* What the host does for a frame that asks, as its hello says; undefined until it is heard. */
  let asks: readonly GuestAsk[] | undefined;
  const asking = new Map<string | number, (answer: GuestAsked["answer"]) => void>();
  let viewport: GuestViewport | undefined;
  const viewportListeners = new Set<(viewport: GuestViewport) => void>();
  const queued: Unsent[] = [];

  const send = (request: Unsent) => {
    if (!port) queued.push(request);
    else port.postMessage({ ...request, nonce });
  };

  /* An ask a host older than it would drop unread is answered here, so it is never waited on for good. */
  type Ask = Extract<Unsent, { type: "open" | "open-form" | "submit-form" | "file" | "scroll" }>;
  const isAsk = (request: Unsent): request is Ask => request.type === "open" || request.type === "open-form" || request.type === "submit-form" || request.type === "file" || request.type === "scroll";
  const notTaken = (request: Ask) => {
    asking.get(request.id)?.({ ok: false, reason: "unsupported", message: "The page this view is drawn on does not do this for a view." });
    asking.delete(request.id);
  };
  const ask = <A extends GuestOpened | GuestFormSent | GuestFileHanded>(request: (id: number) => Ask): Promise<A> => {
    const id = (next += 1);
    return new Promise<A>((resolve) => {
      asking.set(id, (answer) => resolve(answer as A));
      const asked = request(id);
      if (asks && !asks.includes(asked.type)) return notTaken(asked);
      try {
        send(asked);
      } catch {
        asking.delete(id);
        resolve({ ok: false, reason: "malformed", message: "What was sent holds something that is no plain value." } as unknown as A);
      }
    });
  };

  const fromHost = (event: MessageEvent) => {
    const message = event.data as HostMessage;
    if (!message || typeof message !== "object") return;
    if (message.type === "props") {
      props = message.props;
      for (const listener of listeners) listener(message.props);
    } else if (message.type === "answer") {
      waiting.get(message.id)?.(message);
      waiting.delete(message.id);
    } else if (message.type === "asked") {
      asking.get(message.id)?.(message.answer);
      asking.delete(message.id);
    } else if (message.type === "viewport" && typeof message.top === "number") {
      viewport = { top: message.top, height: message.height, width: message.width };
      for (const listener of [...viewportListeners]) {
        try {
          listener(viewport);
        } catch (error) {
          console.error(error);
        }
      }
    } else if (message.type === "event" && typeof message.listener === "number") {
      hooks.onEvent?.(message);
    } else if (message.type === "away" && typeof message.away === "boolean") {
      away = message.away;
    } else if (message.type === "heartbeat" && typeof message.beat === "number") {
      /* The runtime answers, so only a blocked event loop goes quiet. */
      send({ type: "heartbeat", beat: message.beat });
    }
    hooks.onMessage?.(message);
    /* Heard by the guest's code once the client has done its own with it (its media paused): a listener that throws stops nothing of that. */
    if (message.type === "away" && typeof message.away === "boolean") {
      for (const listener of [...awayListeners]) {
        try {
          listener(message.away);
        } catch (error) {
          console.error(error);
        }
      }
    }
  };

  let stop = () => {};
  const hello = (event: MessageEvent) => {
    if (port) return;
    if (!link.fromHost(event)) return;
    if (!isHostHello(event.data) || event.data.protocol !== GUEST_PROTOCOL) return;
    const given = event.ports[0];
    if (!given) return;
    port = given;
    nonce = event.data.nonce;
    asks = Array.isArray(event.data.asks) ? event.data.asks : [];
    port.onmessage = fromHost;
    port.start?.();
    stop();
    for (const request of queued.splice(0)) {
      if (isAsk(request) && !asks.includes(request.type)) notTaken(request);
      else send(request);
    }
  };
  stop = link.listen(hello);
  link.ready({ graview: "guest-ready", protocol: GUEST_PROTOCOL });

  let observer: { disconnect(): void } | undefined;
  const guest: Guest = {
    get props() {
      return props;
    },
    subscribe(listener) {
      listeners.add(listener);
      return () => listeners.delete(listener);
    },
    get away() {
      return away;
    },
    onAway(listener) {
      awayListeners.add(listener);
      return () => void awayListeners.delete(listener);
    },
    act(name, args = {}) {
      const id = (next += 1);
      return new Promise<GuestAnswer>((resolve) => {
        waiting.set(id, resolve);
        send({ type: "act", id, name, args });
      });
    },
    navigate(to) {
      const request = navigateRequest(to);
      if (request) send(request);
    },
    present(slide) {
      if (slide === false) send({ type: "deck", presenting: false });
      else send({ type: "deck", presenting: true, ...(slide !== undefined ? { slide } : {}) });
    },
    linked(node, relation) {
      const far = props?.linked;
      if (!node || !far) return [];
      return (props?.edges ?? []).flatMap((edge) => (edge.from === node.id && edge.kind === relation && Object.hasOwn(far, edge.to) ? [far[edge.to]!] : []));
    },
    onViewport(listener) {
      if (viewportListeners.size === 0) send({ type: "hears", events: ["viewport"] });
      viewportListeners.add(listener);
      if (viewport) listener(viewport);
      return () => {
        if (viewportListeners.delete(listener) && viewportListeners.size === 0) {
          viewport = undefined;
          send({ type: "hears", events: [] });
        }
      };
    },
    open: ({ record, field, index }) => ask((id) => ({ type: "open", id, record, field, ...(index !== undefined ? { index } : {}) })),
    openForm: (form) => ask((id) => ({ type: "open-form", id, form })),
    submitForm: (form, values) => ask((id) => ({ type: "submit-form", id, form, values })),
    file: (record, field, index) => ask((id) => ({ type: "file", id, record, field, ...(index !== undefined ? { index } : {}) })),
    scrollTo(to) {
      const page = (globalThis as { document?: Document }).document;
      const own = (globalThis as { scrollY?: number; scrollTo?: (x: number, y: number) => void });
      const element = to as Element;
      /* Where it stands on its own page, from that page's top. */
      let top = typeof element?.getBoundingClientRect === "function" ? element.getBoundingClientRect().top + (own.scrollY ?? 0) : Number((to as { top?: unknown })?.top);
      if (!Number.isFinite(top)) return Promise.resolve({ ok: false, reason: "malformed", message: "A part of the view is brought into sight by an element of its page, or { top } in its own pixels." });
      /* A page that scrolls inside itself goes there itself first: what is left is the frame's own distance from its top. */
      const scroller = page?.scrollingElement;
      if (scroller && scroller.scrollHeight > scroller.clientHeight + 1 && typeof own.scrollTo === "function") {
        own.scrollTo(0, Math.max(0, top));
        top -= own.scrollY ?? 0;
      }
      return ask((id) => ({ type: "scroll", id, top: Math.round(top) }));
    },
    size(height) {
      send({ type: "size", height });
    },
    autoSize(element) {
      const target = element ?? (globalThis as { document?: Document }).document?.documentElement;
      const Observer = (globalThis as { ResizeObserver?: typeof ResizeObserver }).ResizeObserver;
      if (!target || !Observer || typeof target.getBoundingClientRect !== "function") return () => {};
      observer?.disconnect();
      const watching = new Observer(() => guest.size(Math.ceil(target.getBoundingClientRect().height)));
      watching.observe(target);
      observer = watching;
      return () => watching.disconnect();
    },
    close() {
      observer?.disconnect();
      stop();
      port?.close();
      listeners.clear();
      awayListeners.clear();
      viewportListeners.clear();
    },
  };
  return { guest, send };
}
