import { listed } from "../capital.js";
import { actsFromCode } from "../permissions/acts-from-code.js";
import { actsFromFrame } from "../permissions/acts-from-frame.js";
import { everyKindSeenWhole } from "../permissions/total-sight.js";
import { isPlaceless } from "../rooms/kind.js";
import type { AnySchema } from "../schema/schema.js";
import type { Policy } from "../permissions/types.js";
import type { HostView } from "../views/types.js";
import type { Finding } from "./findings.js";
import { pluralWords } from "./policy-words.js";
import type { GraviewDocument } from "./schema.js";
import { canonicalize } from "./canonical.js";

/*
 * WHAT A CHANGE TO WHO SEES WHAT DOES THAT NOBODY ASKED FOR (Graview HQ
 * feature:f-sights-sharp-edges). Each said as a notice a host can show
 * before it applies the change, naming what it reaches, and in the change's
 * words too:
 *
 *   - `kinds-no-sight-names`: once a policy says who sees anything, a kind
 *     no sight names is seen by nobody, the app's owner included.
 *   - `owner-sees-every-record`: a host gives its owner every record, so a
 *     sight that keeps a kind to each seat's own keeps nothing from the
 *     owner unless it says `owner: "bound"`.
 *   - `view-acts-from-code`: once some members may not see some records, a
 *     kept view's act from its own code is refused, and applies only from a
 *     press the host saw.
 *   - `frame-acts-confirmed`: a frame view's act is from then on confirmed
 *     by the person in the host's dialog.
 *
 * And one a change to the kinds makes (Graview HQ
 * feature:f-add-kind-asks-for-a-name-field), carried the same way:
 *
 *   - `kind-unnamed`: a kind the change adds has no name field and no
 *     label, so each of its records is shown by its id (`kind-unnamed.ts`).
 */

/** A notice a change carries: a warning in the checker's shape, and what it names (`names`: the kinds or the views). */
export interface ChangeNotice extends Finding {
  readonly code: "kinds-no-sight-names" | "owner-sees-every-record" | "view-acts-from-code" | "frame-acts-confirmed" | "kind-unnamed";
  readonly names: readonly string[];
}

type Doc = GraviewDocument;
type SightSpec = NonNullable<NonNullable<Doc["policy"]>["sees"]>[number];

/** A sight that shows each seat only some records of a kind: its own, those a relation joins to it, those a field says, those it holds a role in, the credential it came in on. */
const keepsRecords = (sight: SightSpec): boolean => {
  const one = sight as SightSpec & Readonly<Record<string, unknown>>;
  return one.own === true || one.via !== undefined || one["where"] !== undefined || one["unless"] !== undefined || one["follows"] !== undefined || one["reachedFrom"] !== undefined || one["mine"] !== undefined || one["heldIn"] !== undefined || one["credential"] !== undefined || one["whileCredential"] !== undefined;
};

const warning = (code: ChangeNotice["code"], path: string, names: readonly string[], message: string, fix: string, edits?: readonly Record<string, unknown>[]): ChangeNotice => ({
  severity: "warning",
  code,
  path,
  message,
  fix,
  names,
  ...(edits ? { edits } : {}),
});

/**
 * The kinds the app had before that no sight names after, where somebody
 * saw them before, and each sight the change adds that keeps a kind to each
 * seat's own without binding the owner: judged on the documents alone.
 */
export function sightNotices(before: Doc, after: Doc): ChangeNotice[] {
  const out: ChangeNotice[] = [];
  const was = before.policy?.sees ?? [];
  const now = after.policy?.sees ?? [];
  if (now.length > 0) {
    const named = new Set(now.flatMap((sight) => sight.kinds));
    const namedBefore = new Set(was.flatMap((sight) => sight.kinds));
    const unseen = Object.keys(after.kinds).filter((kind) => kind in before.kinds && !named.has(kind) && (was.length === 0 || namedBefore.has(kind)));
    if (unseen.length > 0) {
      const plurals = listed(unseen.map((kind) => pluralWords(after.kinds, kind)));
      out.push(
        warning(
          "kinds-no-sight-names",
          "policy.sees",
          unseen,
          `No sight names ${plurals}, so once this applies nobody sees them, the app's owner included: a kind no sight names is seen by nobody but the system.`,
          `Name ${unseen.length === 1 ? "it" : "them"} in a sight for whoever should see ${unseen.length === 1 ? "it" : "them"}, in the same change.`,
        ),
      );
    }
  }
  const before_ = new Set(was.map((sight) => canonicalize(sight)));
  const bound = new Set(now.flatMap((sight) => (sight.owner === "bound" ? sight.kinds : [])));
  const added = now.filter((sight) => !before_.has(canonicalize(sight)) && sight.owner !== "bound" && keepsRecords(sight));
  const loose = [...new Set(added.flatMap((sight) => sight.kinds.filter((kind) => !bound.has(kind))))];
  if (loose.length > 0) {
    const plurals = listed(loose.map((kind) => pluralWords(after.kinds, kind)));
    out.push(
      warning(
        "owner-sees-every-record",
        "policy.sees",
        loose,
        `The app's owner still sees every one of the ${plurals}: a host gives its owner every record, and this sight does not hold the owner to it.`,
        `To show the owner only the ${plurals} it shows them, say owner: "bound" on the sight.`,
      ),
    );
  }
  return out;
}

/** What judges a view's acts: the compiled app before and after the change. */
type Sighted = { readonly schema: AnySchema; readonly policy?: Policy | undefined };

/**
 * Each kept view whose script asks for an act from its own code, where the
 * change makes the app's sight no longer total: from then on such an act
 * is refused, and applies only from a press the host saw; and each kept
 * frame view whose page asks for one, confirmed from then on. A view the host
 * handed without its `source` cannot be read, and is not named.
 */
export function viewActNotices(before: Sighted, after: Sighted, views: readonly HostView[]): ChangeNotice[] {
  if (!everyKindSeenWhole(before) || everyKindSeenWhole(after)) return [];
  return viewsHeld(after, views, "Once this applies");
}

/**
 * Each view that asks for acts in an app whose sight is not total: a script
 * view's from its own code, refused unless pressed, and a frame view's,
 * confirmed by the person. What `graview check` says of the views it is
 * handed, and a change of those it makes so. Where sight is total, only those
 * that read a conversation, which is told to the seats in it.
 */
export function viewsHeld(app: Sighted, views: readonly HostView[], when: "Once this applies" | "Here"): ChangeNotice[] {
  const whole = everyKindSeenWhole(app);
  /* A view that reads a conversation is handed what its seat is told, whatever the app's sight. */
  const reads = (view: HostView) => [view.attach, ...(view.reads?.kinds ?? [])].some((kind) => isPlaceless(app.schema.tryDefinition(kind)));
  const readable = views.filter((view): view is HostView & { source: string } => typeof view.source === "string" && (!whole || reads(view)));
  // A view files are dropped on may act from its code with those files alone, which the host lets through: not named.
  const acting = readable.filter((view) => !view.frame && !view.accepts?.length && actsFromCode(view.source));
  const framed = readable.filter((view) => view.frame && actsFromFrame(view.source));
  const named = (some: readonly HostView[]) => `${some.length === 1 ? "The view" : "The views"} ${listed(some.map((view) => `"${view.title ?? view.name}"`))} ${some.length === 1 ? "asks" : "ask"}`;
  return [
    ...(acting.length === 0
      ? []
      : [
          warning(
            "view-acts-from-code",
            "views",
            acting.map((view) => view.name),
            `${named(acting)} for acts from ${acting.length === 1 ? "its" : "their"} own code (graview.act). ${when}, some records are read only by some members, so each of those acts is refused and applies only when a person presses it.`,
            `Bind each act to a button the person presses instead (data-act="<the act>", with data-record for its record), and check each view again with graview view check.`,
          ),
        ]),
    ...(framed.length === 0
      ? []
      : [
          warning(
            "frame-acts-confirmed",
            "views",
            framed.map((view) => view.name),
            `${named(framed)} for acts from ${framed.length === 1 ? "its" : "their"} own page (guest.act). ${when}, some records are read only by some members, so the person confirms each of those acts in the host's dialog before it applies.`,
            `Ask for an act from a button the person presses, once, and read its answer ("declined" where they said no); or draw it as a script view, whose data-act buttons apply at the press.`,
          ),
        ]),
  ];
}
