import { useEffect, useId, useMemo, useState, type KeyboardEvent, type ReactElement, type RefObject } from "react";
import { mentionablesOf, type Mentionable } from "@graview/core/rooms";
import { layer, type AnySchema, type Store } from "@graview/core";
import { BADGE } from "./chat-message.js";

/*
 * THE @ PICKER (Graview HQ feature:f-mention-any-marked-kind-and-act-as):
 * typing `@` in a composer offers whom it may name — the people, the
 * app's agents (its personas), then each kind its author marked
 * `mentionable` — grouped, each with a badge that says what it is, people
 * and agents never sharing one. Arrow keys move, Enter or Tab names the
 * one chosen, Escape closes it; a pointer picks one too. The field keeps
 * the keyboard throughout.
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

/** Those a query matches: a name that begins with it, or has a word that does, in the order they are offered. */
export function mentionMatches(all: readonly Mentionable[], query: string, most = 8): readonly Mentionable[] {
  const asked = query.trim().toLowerCase();
  if (asked === "") return all.slice(0, most);
  return all.filter((one) => {
    const name = one.name.toLowerCase();
    return name.startsWith(asked) || name.split(/\s+/).some((word) => word.startsWith(asked));
  }).slice(0, most);
}

const GROUP_WORDS: Readonly<Record<string, string>> = { people: "People", agents: "Agents" };

/** What the picker holds while it is open, and the keys and choice that drive it. */
export interface MentionPicking {
  readonly open: boolean;
  readonly listId: string;
  readonly activeId: string | undefined;
  /** Hand a composer's keys here first: true where the picker took the key. */
  readonly onKeyDown: (event: KeyboardEvent<HTMLTextAreaElement>) => boolean;
  /** Hand the field's selection changes here (its `onSelect`): where the caret is says whether an @ is being typed. */
  readonly follow: () => void;
  readonly picker: ReactElement | null;
}

/** The picker for one composer's field: `text` as written, `setText` to write the chosen name in. */
export function useMentionPicker({ store, tick, field, text, setText, on }: { readonly store: Store<AnySchema>; readonly tick?: unknown; readonly field: RefObject<HTMLTextAreaElement | null>; readonly text: string; readonly setText: (text: string) => void; readonly on: boolean }): MentionPicking {
  const listId = useId();
  const [caret, setCaret] = useState<number | null>(null);
  const [active, setActive] = useState(0);
  const [closedAt, setClosedAt] = useState<number | null>(null);
  const at = on && caret !== null ? mentionAt(text, caret) : undefined;
  const asking = at !== undefined && closedAt !== at.start;
  // Shut on one @ only while the caret is still on it: once it is left (sent, named, moved past), the next @ there opens it again.
  useEffect(() => {
    if (closedAt !== null && at?.start !== closedAt) setClosedAt(null);
  }, [closedAt, at?.start]);
  // Read when an @ is typed, as the store stands: who acts as a persona now, and who was added since.
  const all = useMemo(() => (asking ? mentionablesOf(store.graph as never, store.schema) : []), [asking, store, tick]);
  const shown = asking ? mentionMatches(all, at!.query) : [];
  const open = shown.length > 0;
  const chosen = open ? Math.min(active, shown.length - 1) : 0;
  const optionId = (index: number) => `${listId}-${index}`;
  const choose = (one: Mentionable) => {
    if (!at) return;
    const after = text.slice(caret ?? text.length);
    const written = `${text.slice(0, at.start)}@${one.name} ${after.replace(/^ /, "")}`;
    const place = at.start + one.name.length + 2;
    setText(written);
    setActive(0);
    // That @ is named: the picker stays shut on it until another is typed.
    setClosedAt(at.start);
    setCaret(place);
    requestAnimationFrame(() => {
      field.current?.focus({ preventScroll: true });
      field.current?.setSelectionRange(place, place);
    });
  };
  // The caret, read after each key and press: where the field says it is.
  const follow = () => setCaret(field.current?.selectionStart ?? null);
  const onKeyDown = (event: KeyboardEvent<HTMLTextAreaElement>): boolean => {
    // An input method's Enter finishes a word, never names one.
    if (!open || event.nativeEvent.isComposing) return false;
    if (event.key === "ArrowDown" || event.key === "ArrowUp") {
      event.preventDefault();
      setActive((chosen + (event.key === "ArrowDown" ? 1 : shown.length - 1)) % shown.length);
      return true;
    }
    if ((event.key === "Enter" && !event.shiftKey) || event.key === "Tab") {
      event.preventDefault();
      choose(shown[chosen]!);
      return true;
    }
    if (event.key === "Escape") {
      event.preventDefault();
      event.stopPropagation();
      setClosedAt(at!.start);
      return true;
    }
    return false;
  };
  const groups = [...new Set(shown.map((one) => one.group ?? "people"))];
  const picker = open ? (
    <div
      id={listId}
      role="listbox"
      aria-label="Mention somebody"
      data-testid="mention-picker"
      style={{ position: "absolute", insetInlineStart: 0, bottom: "calc(100% + 4px)", zIndex: layer("popover"), minWidth: 220, maxWidth: "min(360px, 100%)", maxHeight: 280, overflowY: "auto", padding: 4, borderRadius: "var(--graview-radius-sm, 8px)", background: "var(--graview-surface, var(--graview-paper, Canvas))", color: "var(--graview-ink)", border: "1px solid var(--graview-edge, color-mix(in srgb, var(--graview-ink) 18%, transparent))", boxShadow: "0 6px 24px color-mix(in srgb, var(--graview-ink) 18%, transparent)" }}
    >
      {groups.map((group) => (
        <div key={group} role="group" aria-label={GROUP_WORDS[group] ?? group} data-testid="mention-group" data-group={group}>
          <div aria-hidden="true" style={{ fontSize: "0.75em", fontWeight: 600, padding: "4px 8px 2px", color: "var(--graview-ink-muted, var(--graview-ink))" }}>
            {GROUP_WORDS[group] ?? group}
          </div>
          {shown.map((one, index) =>
            (one.group ?? "people") !== group ? null : (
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
                style={{ display: "flex", alignItems: "center", justifyContent: "space-between", gap: 8, padding: "6px 8px", borderRadius: 6, cursor: "pointer", background: index === chosen ? "color-mix(in srgb, var(--graview-accent) 16%, transparent)" : undefined }}
              >
                <span style={{ overflow: "hidden", textOverflow: "ellipsis", whiteSpace: "nowrap" }}>{one.name}</span>
                {one.badge ? (
                  <span data-testid="mention-badge" data-badge={one.group === "agents" ? "agent" : one.group === "people" ? "person" : "kind"} style={BADGE}>
                    {one.badge}
                  </span>
                ) : null}
              </div>
            ),
          )}
        </div>
      ))}
    </div>
  ) : null;
  return { open, listId, activeId: open ? optionId(chosen) : undefined, onKeyDown, follow, picker };
}
