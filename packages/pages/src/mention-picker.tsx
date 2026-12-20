import { useEffect, useId, useMemo, useRef, useState, type FocusEvent, type KeyboardEvent, type ReactElement, type RefObject } from "react";
import { declaresPeople, editorRolesOf, mentionablesOf, talksAsVisitor, type Mentionable, type ResolvedRoom } from "@graview/core/rooms";
import { layer, type AnySchema } from "@graview/core";
import { BADGE } from "./chat-message.js";
import type { PageContext } from "./page-context.js";

/*
 * THE @ PICKER (Graview HQ feature:f-mention-any-marked-kind-and-act-as):
 * typing `@` in a composer offers whom it may name — the people, the
 * app's agents (its personas), then each kind its author marked
 * `mentionable` — grouped, each with a badge that says what it is, people
 * and agents never sharing one. Arrow keys move, Enter or Tab names the
 * one chosen, Escape closes it; a pointer picks one too. The field keeps
 * the keyboard throughout.
 *
 * IT ALWAYS SAYS WHO CAN BE NAMED (Graview HQ
 * feature:f-at-offers-an-apps-members): in an app that declares no people,
 * the members its host names (`PageContext.people`); with nobody to name,
 * one line that says so, and how to have somebody for whoever may change
 * the app. A name whose mention tells nobody says that beside it. An @
 * button at the field's start opens the same list. A word typed after an @
 * that matches nobody shows nothing: an @ is ordinary text too.
 */

/** The `@` being typed just before the caret, and what follows it: none where the caret is not in one. */
export function mentionAt(text: string, caret: number): { readonly start: number; readonly query: string } | undefined {
  const before = text.slice(0, caret);
  const match = /(?:^|[^\p{L}\p{N}_'-])@([\p{L}\p{N}_'&.-]*(?: [\p{L}\p{N}_'&.-]*){0,2})$/u.exec(before);
  if (!match) return undefined;
  const query = match[1]!;
  if (query.length > 40) return undefined;
  return { start: caret - query.length - 1, query };
}

/** Those a query matches: a name that begins with it, or has a word that does, in the order they are offered — at most so many of a group, so many people never hide the agents below them. */
export function mentionMatches(all: readonly Mentionable[], query: string, most = 50): readonly Mentionable[] {
  const asked = query.trim().toLowerCase();
  const listed = new Map<string, number>();
  return all.filter((one) => {
    const name = one.name.toLowerCase();
    if (asked !== "" && !name.startsWith(asked) && !name.split(/\s+/).some((word) => word.startsWith(asked))) return false;
    const group = one.group ?? "people";
    listed.set(group, (listed.get(group) ?? 0) + 1);
    return listed.get(group)! <= most;
  });
}

/** What is said of a name whose mention tells nobody else: nothing where it tells somebody. */
export function tellsWords(one: Mentionable, me: string | undefined): string | undefined {
  if (!one.reaches) return undefined;
  if (one.reaches.length === 0) return "Tells nobody you can see";
  return me !== undefined && one.reaches.every((reach) => reach.id === me) ? "You" : undefined;
}

/** What an @ says where there is nobody (else) to name; and, to whoever may change the app, how to have somebody. */
export function nobodyWords(context: PageContext<AnySchema>, others: boolean): string {
  const nobody = `Nobody ${others ? "else " : ""}to name here yet.`;
  const { store, principal, people } = context;
  const editors = editorRolesOf(store.policy);
  if (talksAsVisitor(principal) || (editors !== "*" && !(principal?.roles ?? []).some((role) => editors.includes(role)))) return nobody;
  if (declaresPeople(store.schema)) return `${nobody} Add a person to this app and they show here.`;
  return `${nobody} ${people ? "Invite somebody to this app, or give it a list of its agents," : "Give this app a list of its people or its agents,"} and they show here.`;
}

const GROUP_WORDS: Readonly<Record<string, string>> = { people: "People", agents: "Agents" };

/** What the picker holds while it is open, and the keys and choice that drive it. */
export interface MentionPicking {
  /** Whether this composer names anybody at all: what the button is drawn on. */
  readonly on: boolean;
  /** The list, or the line that says there is nobody, is in sight. */
  readonly shown: boolean;
  readonly listId: string;
  /** What the field says of the list while it is open. */
  readonly fieldProps: { readonly "aria-autocomplete"?: "list"; readonly "aria-controls"?: string; readonly "aria-activedescendant"?: string };
  /** Hand a composer's keys here first: true where the picker took the key. */
  readonly onKeyDown: (event: KeyboardEvent<HTMLTextAreaElement>) => boolean;
  /** Hand the field's selection changes here (its `onSelect`): where the caret is says whether an @ is being typed. */
  readonly follow: () => void;
  /** Hand the field's `onFocus` here: the keyboard is back, the caret where it was unless `follow` hears otherwise. */
  readonly enter: () => void;
  /** Hand the field's `onBlur` here: the list goes when the keyboard leaves. */
  readonly leave: (event: FocusEvent<HTMLTextAreaElement>) => void;
  /** The button's press: opens the list at the caret, or puts it away. */
  readonly press: () => void;
  readonly picker: ReactElement | null;
}

/** What one composer hands its picker. */
export interface MentionPickerOptions {
  readonly context: PageContext<AnySchema>;
  readonly field: RefObject<HTMLTextAreaElement | null>;
  /** The text as written, and how to write the chosen name in. */
  readonly text: string;
  readonly setText: (text: string) => void;
  readonly on: boolean;
  /** The room the words go to: one only some may read says who hears of a mention there. */
  readonly room?: ResolvedRoom;
  /** The record whose thread they go to: one only some may see says so too. */
  readonly about?: string;
  /** Said under the list. */
  readonly note?: string;
}

/** The picker for one composer's field. */
export function useMentionPicker({ context, field, text, setText, on, room, about, note }: MentionPickerOptions): MentionPicking {
  const { store, people, principal } = context;
  const listId = useId();
  const [caret, setCaret] = useState<number | null>(null);
  const [active, setActive] = useState(0);
  const [closedAt, setClosedAt] = useState<{ readonly start: number; readonly named: boolean } | null>(null);
  /** The keyboard is elsewhere: the list waits, and what was closed or named stays so. */
  const [away, setAway] = useState(false);
  /** What the button wrote, with all before it: taken back where nothing came of it. */
  const pressed = useRef<{ readonly upTo: string; readonly wrote: number } | null>(null);
  const at = on && caret !== null ? mentionAt(text, caret) : undefined;
  const asking = !away && at !== undefined && closedAt?.start !== at.start;
  // Shut on one @ only while the caret is still on it: once it is left (sent, named, moved past), the next @ there opens it again.
  useEffect(() => {
    if (closedAt !== null && at?.start !== closedAt.start) setClosedAt(null);
  }, [closedAt?.start, at?.start]);
  // Read when an @ is typed, as the store stands: who acts as a persona now, and who was added since.
  const all = useMemo(() => (asking ? mentionablesOf(store.graph as never, store.schema, { people }) : []), [asking, store, people]);
  const matched = asking ? mentionMatches(all, at!.query) : [];
  const open = matched.length > 0;
  // Said at the @ itself, and gone with the next letter: an @ in ordinary text is not nagged.
  const nobody = asking && at!.query === "" && all.every((one) => tellsWords(one, principal?.id) === "You");
  const shown = open || nobody;
  const chosen = open ? Math.min(active, matched.length - 1) : 0;
  const optionId = (index: number) => `${listId}-${index}`;
  useEffect(() => {
    if (open) document.getElementById(optionId(chosen))?.scrollIntoView?.({ block: "nearest" });
  }, [open, chosen]);
  /** The text written, and the caret put in it once it is drawn. */
  const write = (next: string, place: number) => {
    setText(next);
    setActive(0);
    setCaret(place);
    setAway(false);
    // At once too: a phone brings its keyboard only for a focus inside the press.
    field.current?.focus({ preventScroll: true });
    requestAnimationFrame(() => {
      field.current?.focus({ preventScroll: true });
      field.current?.setSelectionRange(place, place);
      setCaret(place);
    });
  };
  const choose = (one: Mentionable) => {
    if (!at) return;
    pressed.current = null;
    // That @ is named: the picker stays shut on it until another is typed.
    setClosedAt({ start: at.start, named: true });
    write(`${text.slice(0, at.start)}@${one.name} ${text.slice(caret ?? text.length).replace(/^ /, "")}`, at.start + one.name.length + 2);
  };
  const close = () => {
    const by = pressed.current;
    pressed.current = null;
    const end = at!.start + 1;
    if (by && at!.query === "" && text.slice(0, end) === by.upTo) write(text.slice(0, end - by.wrote) + text.slice(end), end - by.wrote);
    else setClosedAt({ start: at!.start, named: false });
  };
  const press = () => {
    if (shown) {
      close();
      field.current?.focus({ preventScroll: true });
      return;
    }
    // Where the caret is, or was when the keyboard left; a field never entered is written at its end.
    const to = field.current && (document.activeElement === field.current || field.current.selectionStart > 0) ? field.current.selectionEnd : text.length;
    const here = mentionAt(text, to);
    // An @ there already, bare or put away half typed: its list again. One that named somebody is done.
    if (here && (here.query === "" || (closedAt?.start === here.start && !closedAt.named))) {
      setClosedAt(null);
      write(text, to);
      return;
    }
    const wrote = /[^\s(]$/u.test(text.slice(0, to)) ? " @" : "@";
    pressed.current = { upTo: text.slice(0, to) + wrote, wrote: wrote.length };
    write(text.slice(0, to) + wrote + text.slice(to), to + wrote.length);
  };
  // The caret, read after each key and press: where the field says it is.
  const follow = () => {
    setCaret(field.current?.selectionStart ?? null);
    setAway(false);
  };
  const enter = () => setAway(false);
  const leave = (event: FocusEvent<HTMLTextAreaElement>) => {
    // The window itself left (another tab, a phone's share sheet): the list waits.
    if (document.activeElement !== event.currentTarget) setAway(true);
  };
  const onKeyDown = (event: KeyboardEvent<HTMLTextAreaElement>): boolean => {
    // An input method's Enter finishes a word, never names one.
    if (!shown || event.nativeEvent.isComposing) return false;
    if (event.key === "Escape") {
      event.preventDefault();
      event.stopPropagation();
      close();
      return true;
    }
    if (!open) return false;
    if (event.key === "ArrowDown" || event.key === "ArrowUp") {
      event.preventDefault();
      setActive((chosen + (event.key === "ArrowDown" ? 1 : matched.length - 1)) % matched.length);
      return true;
    }
    if ((event.key === "Enter" && !event.shiftKey) || event.key === "Tab") {
      event.preventDefault();
      choose(matched[chosen]!);
      return true;
    }
    return false;
  };
  const groups = [...new Set(matched.map((one) => one.group ?? "people"))];
  // A host's member carries no word of which rooms they read: said once, in a room only some do.
  const member = matched.some((one) => one.kind === undefined);
  const recordKind = about === undefined ? undefined : (store.graph.getNode(about)?.kind as string | undefined);
  const foot = note ?? (member && room && (room.read || room.to) ? "Only those who may read this room are told." : member && recordKind !== undefined && store.policy?.sees?.some((sight) => sight.kinds.includes(recordKind)) ? "Only those who may see this record are told." : undefined);
  const says = !shown ? "" : nobody ? nobodyWords(context, open) : (foot ?? "");
  const line = { margin: 0, padding: "6px 8px", fontSize: "var(--graview-text-small)", color: "var(--graview-ink-muted, var(--graview-ink))" };
  const list = shown ? (
    <div
      data-testid="mention-picker"
      // A press anywhere in it, on its scroll bar too, leaves the keyboard in the field.
      onMouseDown={(event) => event.preventDefault()}
      style={{ position: "absolute", insetInlineStart: 0, bottom: "calc(100% + 4px)", zIndex: layer("popover"), boxSizing: "border-box", minWidth: 220, maxWidth: "min(360px, 100%)", maxHeight: 280, overflowY: "auto", overscrollBehavior: "contain", padding: 4, borderRadius: "var(--graview-radius-sm, 8px)", backgroundColor: "var(--graview-ground, Canvas)", backgroundImage: "linear-gradient(var(--graview-panel, transparent), var(--graview-panel, transparent))", color: "var(--graview-ink)", border: "1px solid var(--graview-edge, color-mix(in srgb, var(--graview-ink) 18%, transparent))", boxShadow: "0 6px 24px color-mix(in srgb, var(--graview-ink) 18%, transparent)" }}
    >
      {open ? (
        <div id={listId} role="listbox" aria-label="Mention somebody">
          {groups.map((group) => (
            <div key={group} role="group" aria-label={GROUP_WORDS[group] ?? group} data-testid="mention-group" data-group={group}>
              <div aria-hidden="true" style={{ fontSize: "0.75em", fontWeight: 600, padding: "4px 8px 2px", color: "var(--graview-ink-muted, var(--graview-ink))" }}>
                {GROUP_WORDS[group] ?? group}
              </div>
              {matched.map((one, index) => {
                if ((one.group ?? "people") !== group) return null;
                const tells = tellsWords(one, principal?.id);
                return (
                  <div
                    key={one.id}
                    id={optionId(index)}
                    role="option"
                    aria-selected={index === chosen}
                    data-testid="mention-option"
                    data-kind={one.kind}
                    data-badge={one.badge}
                    onMouseDown={(event) => {
                      // The field keeps the keyboard: a press picks, and never blurs it.
                      event.preventDefault();
                      choose(one);
                    }}
                    onMouseEnter={() => setActive(index)}
                    style={{ display: "flex", alignItems: "center", gap: 8, padding: "6px 8px", borderRadius: 6, cursor: "pointer", background: index === chosen ? "color-mix(in srgb, var(--graview-accent) 16%, transparent)" : undefined }}
                  >
                    <span style={{ overflow: "hidden", textOverflow: "ellipsis", whiteSpace: "nowrap" }}>{one.name}</span>
                    {tells ? (
                      <span data-testid="mention-tells" style={{ fontSize: "0.75em", color: "var(--graview-ink-muted, var(--graview-ink))" }}>
                        {tells}
                      </span>
                    ) : null}
                    {one.badge ? (
                      <span data-testid="mention-badge" data-badge={one.group === "agents" ? "agent" : one.group === "people" ? "person" : "kind"} style={{ ...BADGE, marginInlineStart: "auto" }}>
                        {one.badge}
                      </span>
                    ) : null}
                  </div>
                );
              })}
            </div>
          ))}
        </div>
      ) : null}
      {says ? (
        <p aria-hidden="true" data-testid={nobody ? "mention-nobody" : "mention-note"} style={line}>
          {says}
        </p>
      ) : null}
    </div>
  ) : null;
  // The line is heard as well as seen: its region stands before it has words, or a screen reader says nothing of them.
  const picker = on ? (
    <>
      <span role="status" data-testid="mention-says" style={{ position: "absolute", width: 1, height: 1, overflow: "hidden", clipPath: "inset(50%)", whiteSpace: "nowrap" }}>
        {says}
      </span>
      {list}
    </>
  ) : null;
  const fieldProps = open ? { "aria-autocomplete": "list" as const, "aria-controls": listId, "aria-activedescendant": optionId(chosen) } : {};
  return { on, shown, listId, fieldProps, onKeyDown, follow, enter, leave, press, picker };
}

/** The @ button at a composer's field: opens whom it may name, by mouse, touch or keyboard. Nothing where it names nobody. */
export function MentionButton({ picking }: { readonly picking: MentionPicking }) {
  if (!picking.on) return null;
  return (
    <button
      type="button"
      className="gv-icon gv-attach"
      data-testid="composer-mention"
      aria-label="Mention somebody"
      title="Mention somebody"
      aria-haspopup="listbox"
      aria-expanded={picking.shown}
      // The field keeps the keyboard, and a phone's stays up.
      onMouseDown={(event) => event.preventDefault()}
      onClick={picking.press}
    >
      <span aria-hidden="true" style={{ fontSize: "1.25rem", lineHeight: 1 }}>
        @
      </span>
    </button>
  );
}
