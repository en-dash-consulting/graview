import type { ViewProblemSaid } from "./problems.js";
import type { AnySchema, KindOfSchema, LinkedReader, LinkedViewer, Principal } from "@graview/core";
import { markAhead, markViewPlace, PageOfItsOwn, useGoTo, useGraview, useHostAssets, useHostFiles, useHostForms, useHostReel, useKeptDrawings, type KeptDrawing, type ReactViewRegistry, type ViewComponent, type ViewProps } from "@graview/react/provider";
import type { FrameViewManifest } from "./manifest.js";
import { useCallback, useContext, useEffect, useLayoutEffect, useMemo, useRef, useState } from "react";
import { retryingImport } from "@graview/core/retry";
import type { DeckHears, DeckLink, Presenting as PresentingDeck, RemoteDeck } from "./present.js";
import { frameChunk, untilItArrives, workerChunk } from "./arrive.js";
import type { GuestFrame } from "./frame.js";
import type { GuestBrand } from "./theme.js";
import type { GuestLimits, GuestReads, GuestViewInput, HostActs } from "./session.js";
import type { KitLinks } from "./kit.js";
import type { GuestPictures, PictureServedAt } from "./pictures.js";
import type { GuestWorkerSource } from "./worker.js";

export interface GuestViewOptions {
  /** Where the guest's code is served, for a guest in a frame. */
  readonly url?: string;
  /**
   * The guest's code, for a guest in a worker (FR-68): a `blob:` URL or the
   * script's text. Drawn from the component kit in the host's own page; the
   * worker's half of the host is fetched only when a worker view is drawn.
   */
  readonly worker?: GuestWorkerSource;
  /** The view's name: what the rail says an act came through. */
  readonly name: string;
  /**
   * What it is called (FR-87): the frame's accessible name, and — handed to
   * `register(kind, cell, view, { title })` as well — the place it is on both
   * faces. The view's name by default.
   */
  readonly title?: string;
  /**
   * The other kinds and the edges a frame guest is shown, beyond what it is
   * drawn over (FR-85), as the viewer sees them. A guest drawn as the home
   * (`views.home(guestView(…))`) is drawn over nothing, and sees what it reads.
   */
  readonly reads?: GuestReads;
  /** The kind it is a picture of, as its manifest says it (`registerFrameView`). */
  readonly attach?: string;
  /** The pictures on the records a frame guest is handed, as `data:` images the host made (FR-175, `MountGuestViewOptions.pictures`). */
  readonly pictures?: GuestPictures;
  /** Where a record's file is fetched for those pictures, under the app's base (`MountGuestViewOptions.file`). The page's host's files say where by default (`HostFiles.src`). */
  readonly file?: (href: string) => string | undefined;
  /** Where a picture a frame guest draws is served smaller, at a width in device pixels (`MountGuestViewOptions.picture`). The page's host's copies by default (`HostFiles.picture`); nothing else of the frame asks it. */
  readonly picture?: PictureServedAt;
  /** Where a file the app holds is read from for the faces its brand lends its views, handed to a frame guest as `data:` fonts (`MountGuestViewOptions.asset`). Where the page's host serves the app's images by default (`HostAssets`). */
  readonly asset?: (path: string) => string | undefined;
  /** The `https:` origins a face lent to a frame guest may be read from by address (`MountGuestViewOptions.fonts`). None by default. */
  readonly fonts?: { readonly origins: readonly string[] };
  /**
   * Whether a frame guest drawn as a page of its own is kept as its page is
   * left, to stand at once when it is gone back to (Graview HQ
   * f-custom-pages-do-not-flash): its document runs on out of sight, for five
   * minutes at most, so a guest that plays sound or works on a clock goes on
   * doing it. Where the browser can move a frame without loading it again
   * (`Element.moveBefore`); elsewhere it is drawn anew. `false` by default.
   */
  readonly keeps?: boolean;
  /**
   * Where the frame first stands before the guest asks for a height. 160px
   * by default. `"window"`: a frame that is a page of its own is as tall as
   * what is seen of the window, and scrolls inside itself (HQ
   * feature:f-frame-view-window-open-form-file); drawn anywhere else, as any
   * frame is.
   */
  readonly height?: number | "window";
  /** The file fields whose bytes a frame guest may ask for (`MountGuestViewOptions.files`), as its manifest names them. */
  readonly files?: readonly string[];
  /** The app's visitor forms a frame guest may open and send (`MountGuestViewOptions.forms`), as its manifest names them: by the page's `forms` (`HostForms`). */
  readonly forms?: readonly string[];
  /** The acts a frame guest's host answers itself, in its own time (`MountGuestViewOptions.hostActs`): the host's code says it, never a manifest. */
  readonly hostActs?: HostActs;
  /** The acts a frame guest may run for somebody who has not joined (`MountGuestViewOptions.visitorActs`), as its manifest lists them. None by default. */
  readonly visitorActs?: readonly string[];
  /**
   * Each height a frame guest is given, once the frame has taken it
   * (Roadmap f-guest-growth-guard): what a host that sizes what holds the
   * view reads. Not told a height the growth guard held.
   */
  readonly onSize?: (height: number) => void;
  /**
   * What the host could not do for a frame guest, in a sentence: a face it
   * did not lend, and the guest's height held because it grew only with its
   * own frame. Said in the console as well, whether or not this is given.
   * Beside the sentence, what it is: a code from `VIEW_PROBLEM_CODES` that
   * stays when the words change.
   */
  readonly onProblem?: ViewProblemSaid;
  readonly limits?: GuestLimits;
  /** Where a worker guest's links may go (`mountGuestWorker`'s `links`). Any `https:` address by default. */
  readonly links?: KitLinks;
  /**
   * Whether its place flows with the page (Graview HQ
   * f-frame-view-autosize-short-on-desk): a guest is as tall as it asks to
   * be, so its place draws it in the page's column as long as it is, as a
   * worker view's does. `false` keeps the place's frame, most of the window
   * tall and scrolling inside itself, for a fixed canvas. `true` by default.
   */
  readonly flows?: boolean;
  /**
   * HOW ITS PLACE STANDS ON PAGES (HQ feature:f-frame-view-bleed-and-own-heading),
   * as a script view's manifest says it (`markViewPlace`): `bleed` true, edge
   * to edge on a phone; `"full"`, the page's whole width at every width, from
   * right under the bar where its place says `heading: "own"`.
   */
  readonly bleed?: boolean | "full";
  /** `"own"`: the frame draws its own heading, so its place says the title to a screen reader only, with no count and no list link. A view that is a place. */
  readonly heading?: "own";
  /** `false`: its place draws none of the kind's add forms under the frame (a lens's `"create": false`). A view that is a place. */
  readonly create?: false;
  /**
   * `true`: a deck (Graview HQ feature:f-frame-view-present). On its own
   * place the frame opens full screen, one of the elements its document
   * marks `data-slide` at a time, as a script view's deck does: the host's
   * keys and buttons step it, the frame's client steps its own slides and
   * says which it is on, and a key pressed in the frame steps it too. A
   * view that is a place.
   */
  readonly present?: true;
  /**
   * The still a frame guest is drawn as where the browser gives it no
   * WebGL (Graview HQ feature:f-frame-view-poster-for-pictures): an image
   * field of the record it is drawn over, or a picture the app holds
   * (`MountGuestViewOptions.poster`), as its manifest names it.
   */
  readonly poster?: string;
}

/* Whether two seats are one: who, with which roles, for whom (worker-react.tsx says it too: a module both shared would be a chunk of its own up front). */
// The seat the reader was made for, the seat bounding it included.
const sameSeat = (a: LinkedViewer | undefined, b: Principal): boolean =>
  a !== undefined && a.kind === b.kind && a.id === b.id && (a.roles ?? []).join("\u0000") === (b.roles ?? []).join("\u0000") && JSON.stringify(a.onBehalfOf ?? null) === JSON.stringify(b.onBehalfOf ?? null) && JSON.stringify(a.boundBy ?? null) === JSON.stringify(b.boundBy ?? null) && a.credential === b.credential;

const inputOf = (props: ViewProps<AnySchema>): GuestViewInput => ({
  ...(props.node ? { node: { id: props.node.id } } : {}),
  ...(props.nodes ? { nodes: props.nodes.map((node) => ({ id: node.id })) } : {}),
  ...(props.label !== undefined ? { label: props.label } : {}),
  fidelity: props.fidelity,
  cardinality: props.cardinality,
  mode: props.mode,
  selected: props.selected,
  ...(props.implicated ? { implicated: props.implicated } : {}),
  ...(props.flagged ? { flagged: props.flagged } : {}),
});

/*
 * THE DECK A FRAME PRESENTS IN (Graview HQ feature:f-frame-view-present),
 * fetched with the worker views' host, where a script view's deck already
 * is, when a frame that presents is first drawn on its place: a page of
 * frames that do not carries none of it.
 */
const deckChunk = /* @__PURE__ */ retryingImport(() => import("./views.js"));
/* Once here, a deck drawn again is drawn at once: a frame kept for a return stands in it as it stood. */
let deckHere: typeof PresentingDeck | null = null;

/** A frame off its page, kept to be gone back to (Graview HQ f-custom-pages-do-not-flash). */
interface KeptFrame extends KeptDrawing {
  readonly frame: GuestFrame;
  readonly box: { latest: { current: ViewProps<AnySchema> }; going: { current: ReturnType<typeof useGoTo> }; branded: { current: GuestBrand | undefined }; reeled: { current: ReturnType<typeof useHostReel> }; linked: { current: LinkedReader | undefined }; formed: { current: ReturnType<typeof useHostForms> }; gone: () => void };
}

/**
 * A VIEW SOMEBODY ELSE WROTE, registered like any other:
 *
 *   views.register("recipe", { fidelity: "full", cardinality: "one" },
 *     guestView({ url: "https://recipes.example/card.html", name: "recipe-card" }));
 *
 * It draws an iframe sandboxed to scripts alone — or, given `worker`
 * rather than `url`, a classic worker drawing the component kit — pushes
 * the view's props as the seat at the keyboard sees them, applies what the
 * guest asks for as that seat, and goes to a record or a place where the
 * face goes (`useGoTo`): its page on the routed face, chosen in the scene.
 */
export function guestView(options: GuestViewOptions): ViewComponent<AnySchema> {
  if ((options.url === undefined) === (options.worker === undefined)) throw new Error(`guestView "${options.name}" takes a url or a worker, one of the two`);
  function GuestView(props: ViewProps<AnySchema>) {
    const { store, principal, setSelection, views, brand, linkedReads, app } = useGraview<AnySchema>();
    /*
     * THE PAGE'S READER OF OTHER APPS' RECORDS, AS THIS SEAT (HQ
     * feature:f-frame-views-get-linked-reader), as a worker view is handed
     * it: only where the frame is drawn for the seat it was made for. Read
     * on every push; a reader made anew (another seat, another host) is
     * pushed at once.
     */
    const linkedNow = linkedReads && sameSeat(linkedReads.viewer, principal) ? linkedReads.read : undefined;
    const linked = useRef(linkedNow);
    linked.current = linkedNow;
    const filesNow = useHostFiles();
    const hostFiles = useRef(filesNow);
    hostFiles.current = filesNow;
    const assetsNow = useHostAssets();
    const hostAssets = useRef(assetsNow);
    hostAssets.current = assetsNow;
    // With who the app is for, which a frame is handed as `theme.description` where the brand has no line of its own (HQ feature:f-views-handed-app-description).
    const purpose = app?.purpose?.for;
    const described = useMemo<GuestBrand | undefined>(() => (purpose ? { ...brand, purpose } : brand), [brand, purpose]);
    const branded = useRef(described);
    branded.current = described;
    /* The app's own video (HQ f-reel-mount-tests-and-frames): a frame is handed its facts, never its address. */
    const reelNow = useHostReel();
    const reeled = useRef(reelNow);
    reeled.current = reelNow;
    /* How the page opens and sends the app's visitor forms, beside the forms the app declares (HQ feature:f-frame-view-window-open-form-file). */
    const formsHere = useHostForms();
    const formsNow = formsHere && { ...(app?.forms ? { declared: app.forms } : {}), ...formsHere };
    const formed = useRef(formsNow);
    formed.current = formsNow;
    /* The seat's choice moves as a page arrives: read when asked, never a reason to draw the guest anew. */
    const choose = useRef(setSelection);
    choose.current = setSelection;
    const goTo = useGoTo();
    const going = useRef(goTo);
    going.current = goTo;
    const holder = useRef<HTMLDivElement>(null);
    const frame = useRef<Pick<GuestFrame, "update" | "dispose"> | null>(null);
    const latest = useRef(props);
    latest.current = props;
    /* A page left and gone back to stands as it did, where the host said it may (`keeps`) and the browser can move a frame without loading it again: kept as a worker view is (worker-react.tsx). */
    const keeping = useKeptDrawings();
    const page = useContext(PageOfItsOwn);
    const held = useRef<KeptFrame | undefined>(undefined);
    const now = useRef<{ readonly keep: typeof keeping; readonly as: string; readonly of: readonly unknown[] }>(undefined);
    now.current = { keep: options.keeps && options.url && page !== null && props.mode === "fullscreen" && props.fidelity === "full" ? keeping : null, as: `${page} frame ${options.name} ${props.node?.id ?? ""}`, of: [options, store, principal, views] };
    const stood = useRef(false);
    const [anew, setAnew] = useState(0);
    /* The deck it is drawn in, where it presents: fetched first, then the frame drawn in it, told what the frame says as it says it. */
    const presents = options.present === true && options.url !== undefined && page !== null && props.mode === "fullscreen" && props.fidelity === "full" && props.cardinality === "many";
    const [Deck, setDeck] = useState<typeof PresentingDeck | null>(() => deckHere);
    const waitsForDeck = presents && Deck === null;
    useEffect(() => (waitsForDeck ? untilItArrives(deckChunk, ({ Presenting }) => setDeck(() => (deckHere = Presenting))) : undefined), [waitsForDeck]);
    const deck = useRef<DeckHears | null>(null);
    /* Where the deck stands, handed to the frame on every push, and the way the frame moves it (Graview HQ feature:f-present-mode-view-control). */
    const deckLink = useRef<DeckLink | null>(null);
    const [deckSaid, setDeckSaid] = useState("");
    const onDeck = useCallback((link: DeckLink) => {
      deckLink.current = link;
      setDeckSaid(`${link.state.presenting} ${link.state.slide} ${link.state.slides}`);
    }, []);
    const [drawnFrame, setDrawnFrame] = useState<GuestFrame | null>(null);
    const remote = useMemo<RemoteDeck | null>(() => (drawnFrame ? { present: (on) => drawnFrame.present(on), step: (to) => drawnFrame.step(to) } : null), [drawnFrame]);
    useLayoutEffect(() => {
      const element = holder.current;
      const { keep, as, of } = now.current!;
      const back = held.current ? undefined : keep?.take<KeptFrame>(as, of);
      if (element && back) {
        Object.assign(back.box, { latest, going, branded, reeled, linked, formed });
        if (back.frame.wake(element)) {
          held.current = back;
          frame.current = back.frame;
          setDrawnFrame(back.frame);
        } else back.dispose();
      }
      if (stood.current && !held.current) setAnew((was) => was + 1);
      return () => {
        const one = held.current;
        const { keep, as } = now.current!;
        if (!one || !keep) return;
        one.box.gone = () => keep.forget(one);
        if (!one.frame.rest(() => one.box.gone())) return;
        held.current = undefined;
        frame.current = null;
        keep.keep(as, one);
      };
    }, []);
    useEffect(() => {
      const element = holder.current;
      if (!element || waitsForDeck) return;
      const dispose = () => {
        held.current?.dispose();
        held.current = undefined;
        frame.current = null;
        stood.current = false;
        setDrawnFrame(null);
      };
      /* Taken back as the page came. */
      if (held.current) {
        stood.current = true;
        return dispose;
      }
      const worker = options.worker;
      if (worker) {
        let drawn: { update(): void; dispose(): void } | undefined;
        const stop = untilItArrives(workerChunk, ({ mountGuestWorker }) => {
          drawn = mountGuestWorker(element, {
            worker,
            view: options.name,
            store,
            principal,
            input: () => inputOf(latest.current),
            onNavigate: (id) => choose.current([id]),
            ...(options.limits ? { limits: options.limits } : {}),
            ...(options.links ? { links: options.links } : {}),
          });
          frame.current = drawn;
        });
        return () => {
          stop();
          drawn?.dispose();
          frame.current = null;
        };
      }
      /*
       * The frame's host is fetched as the view is first drawn (FR-179); the
       * holder keeps the frame's first height meanwhile, so nothing moves
       * when it arrives.
       */
      const { of } = now.current!;
      const box: KeptFrame["box"] = { latest, going, branded, reeled, linked, formed, gone: () => undefined };
      const fits = options.height === "window" && latest.current.mode === "fullscreen";
      const first = typeof options.height === "number" ? options.height : 160;
      element.style.minHeight = fits ? "100vh" : `${first}px`;
      /* Where a record's file is fetched: the view's word, else where the page's host serves its files (0.1.36). */
      const file = options.file ?? (hostFiles.current?.src ? (href: string) => hostFiles.current?.src?.(href) ?? href : undefined);
      /* Where a picture it draws is served smaller: the view's word, else the page's host's copies (HQ f-view-pictures-budget-counts-served-copy) where the view says no `file` of its own. */
      const picture = options.picture ?? (!options.file && hostFiles.current?.picture ? (href: string, width: number) => hostFiles.current?.picture?.(href, width) : undefined);
      let mounted: GuestFrame | undefined;
      const stop = untilItArrives(frameChunk, ({ mountGuestView }) => {
        element.style.minHeight = "";
        mounted = mountGuestView(element, {
          url: options.url!,
          view: options.name,
          ...(options.title ? { title: options.title } : {}),
          store,
          principal,
          input: () => inputOf(box.latest.current),
          ...(options.reads ? { reads: options.reads } : {}),
          /* Records of other apps the frame's relations to them link, read as this seat (HQ feature:f-frame-views-get-linked-reader). */
          linked: () => box.linked.current,
          ...(options.pictures ? { pictures: options.pictures } : {}),
          ...(file ? { file } : {}),
          ...(picture ? { picture } : {}),
          /* The faces the app lends its views, read where the app's own files are served: the view's word, else the page's host's (Roadmap f-faces-lent-to-frames). */
          ...(options.asset ? { asset: options.asset } : hostAssets.current ? { asset: (path: string) => hostAssets.current?.(path) ?? path } : {}),
          ...(options.fonts ? { fonts: options.fonts } : {}),
          onProblem: (said, problem) => {
            console.warn(`${options.name}: ${said}`);
            options.onProblem?.(said, problem);
          },
          /* The frame takes each height, and the host is told it. */
          ...(options.onSize
            ? {
                onSize: (height: number) => {
                  if (mounted) mounted.iframe.style.height = `${height}px`;
                  options.onSize?.(height);
                },
              }
            : {}),
          places: () => views.places(),
          items: () => views.items?.(),
          brand: () => box.branded.current,
          reel: () => box.reeled.current,
          /* A record, a place or a kind's list — narrowed and to a section — where the face goes; what goes nowhere is said in the console and to `onProblem`, as `link-goes-nowhere`. */
          goTo: () => box.going.current,
          ...(options.present
            ? {
                onSlide: (at: number, count: number) => deck.current?.slide(at, count),
                onLeave: () => deck.current?.leave(),
                onFullScreen: () => deck.current?.fullScreen(),
                onDeck: (presenting: boolean, slide?: number) => deckLink.current?.go(presenting, slide, true),
                deck: () => deckLink.current?.state,
              }
            : {}),
          ...(options.limits ? { limits: options.limits } : {}),
          ...(fits ? { height: "window" as const } : {}),
          ...(options.files ? { files: options.files } : {}),
          ...(options.forms ? { forms: options.forms, hostForms: () => box.formed.current } : {}),
          ...(options.hostActs ? { hostActs: options.hostActs } : {}),
          ...(options.visitorActs ? { visitorActs: options.visitorActs } : {}),
          ...(options.poster ? { poster: options.poster } : {}),
        });
        if (!mounted.iframe.style.height) mounted.iframe.style.height = fits ? "100vh" : `${first}px`;
        const drawn = mounted;
        held.current = { of, frame: drawn, box, dispose: () => drawn.dispose() };
        frame.current = drawn;
        stood.current = true;
        setDrawnFrame(drawn);
      });
      return () => {
        stop();
        dispose();
      };
      // eslint-disable-next-line react-hooks/exhaustive-deps
    }, [store, principal, views, anew, waitsForDeck]);
    /* The reel by what it says, so a host that hands a new object each render with the same facts pushes nothing more. */
    const reelSaid = reelNow ? JSON.stringify(reelNow) : "";
    useEffect(() => frame.current?.update(), [props, described, reelSaid, deckSaid, linkedNow]);
    // A frame's holder is busy until the frame's host has drawn the frame in it, and the frame is until the guest has drawn (FR-188).
    if (waitsForDeck) return <div data-guest={options.name} aria-busy />;
    const drawn = <div ref={holder} data-guest={options.name} aria-busy={options.url ? true : undefined} />;
    /* A deck on its own place opens full screen, a slide at a time, as a script view's does (Graview HQ feature:f-frame-view-present). */
    if (presents && Deck)
      return (
        <Deck title={options.title ?? options.name} name={options.name} remote={remote} heard={deck} onDeck={onDeck} drawn={drawnAs}>
          {drawn}
        </Deck>
      );
    return drawn;
  }
  const drawnAs = { attach: options.attach ?? "home", ...(options.reads ? { reads: options.reads } : {}) };
  GuestView.displayName = `GuestView(${options.name})`;
  /*
   * ITS PLACE FLOWS WITH THE PAGE (Graview HQ f-frame-view-autosize-short-on-desk).
   * The frame takes the height its guest asks for; held in the place's frame
   * (most of the window tall, at most 760px) a guest taller than that was cut
   * at the frame's foot on a desk and scrolled inside it, though it had asked
   * for all of its height and been given it.
   */
  (GuestView as { flows?: boolean }).flows = options.flows !== false;
  /* Edge to edge, its own heading, no add forms under its place: by the marks a script view's manifest sets (HQ feature:f-frame-view-bleed-and-own-heading). */
  markViewPlace(GuestView, options);
  /* A frame: `graview check` warns it of a face it will not be lent, one the brand names by its family alone (`checkFrameFaces`). */
  if (options.url) (GuestView as { frame?: boolean }).frame = true;
  /* The host's half of a frame, fetched ahead; its document is loaded only where it is drawn. */
  if (options.url) markAhead(GuestView, () => void frameChunk().catch(() => undefined));
  return GuestView;
}

/** A frame view as a host keeps it: its manifest, and the rest of what `guestView` takes. */
export interface FrameViewDefinition extends Omit<GuestViewOptions, "name" | "title" | "reads" | "attach" | "flows" | "bleed" | "heading" | "create" | "present" | "worker" | "files" | "forms" | "visitorActs"> {
  readonly url: string;
  readonly manifest: FrameViewManifest;
}

/**
 * REGISTER A FRAME VIEW FOR WHAT ITS MANIFEST ATTACHES TO (HQ
 * feature:f-frame-view-bleed-and-own-heading), as `registerWorkerView`
 * registers a script view: a kind, in the cell its cardinality says, at
 * full fidelity, and — given a title — as a named place; or `"home"`, the
 * home's body, by its name. Its place is said by the manifest's `bleed`,
 * `heading`, `create` and `flows` (`present` opens it as a deck), and
 * judged by `checkFrameView` (on `@graview/guest/host/manifest`) before a
 * host keeps it. Unlike a script
 * view, it is registered as `guestView` always was: in place of what drew
 * the cell before, with no fallback should its frame fail, and a view of
 * one record is not drawn above the record's own fields.
 */
export function registerFrameView<S extends AnySchema>(views: ReactViewRegistry<S>, definition: FrameViewDefinition): ReactViewRegistry<S> {
  const { manifest, url, ...rest } = definition;
  const view = guestView({
    ...rest,
    url,
    name: manifest.name,
    attach: manifest.attach,
    ...(manifest.title !== undefined ? { title: manifest.title } : {}),
    ...(manifest.reads ? { reads: manifest.reads } : {}),
    ...(manifest.flows !== undefined ? { flows: manifest.flows } : {}),
    ...(manifest.bleed !== undefined ? { bleed: manifest.bleed } : {}),
    ...(manifest.heading !== undefined ? { heading: manifest.heading } : {}),
    ...(manifest.create !== undefined ? { create: manifest.create } : {}),
    ...(manifest.present === true ? { present: true as const } : {}),
    ...(manifest.pictures !== undefined ? { pictures: manifest.pictures } : {}),
    ...(manifest.height !== undefined ? { height: manifest.height } : {}),
    ...(manifest.files !== undefined ? { files: manifest.files } : {}),
    ...(manifest.forms !== undefined ? { forms: manifest.forms } : {}),
    ...(manifest.visitorActs !== undefined ? { visitorActs: manifest.visitorActs } : {}),
    ...(manifest.poster !== undefined ? { poster: manifest.poster } : {}),
  }) as unknown as ViewComponent<S>;
  if (manifest.attach === "home") {
    if (!views.home) throw new Error(`The frame view "${manifest.name}" is the home's body: this registry draws no home.`);
    views.home(view, { name: manifest.name, ...(manifest.roles ? { roles: manifest.roles } : {}) });
    return views;
  }
  views.register(manifest.attach as KindOfSchema<S>, { cardinality: manifest.cardinality, fidelity: "full" }, view, { ...(manifest.title ? { title: manifest.title, lens: "view", ...(manifest.reads?.kinds?.length ? { reads: manifest.reads.kinds } : {}) } : {}), name: manifest.name, ...(manifest.roles ? { roles: manifest.roles } : {}) });
  return views;
}
