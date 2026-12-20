import { HTML_NAMESPACE, NAMED_ROLES, OPEN_MAX_TEXT, openAttribute, REFERENCE_ATTRIBUTES, SVG_NAMESPACE } from "../open-kit.js";
import { isPlain } from "./plain.js";
import { isEmptyElement, judgeAttribute, judgeElement, type JudgeContext, type OpenNamespace, type OpenRefusal } from "./open-judge.js";

/*
 * A WORKER VIEW'S DRAWING, DRAWN (FR-90): Remote DOM mutation records from
 * the view's worker, judged one element and one attribute at a time against
 * the open kit (open-judge.ts) and drawn into a parent the host owns — a
 * shadow root, in a page. A node refused holds its place as an empty
 * comment, so the view's indices stay true, and nothing under it is drawn.
 *
 * It uses a handful of DOM calls (createElementNS, createTextNode,
 * createComment, setAttribute, removeAttribute, insertBefore, removeChild),
 * so a host without a DOM can hand it a document of its own that has them.
 */

const INSERT_CHILD = 0;
const REMOVE_CHILD = 1;
const UPDATE_TEXT = 2;
const UPDATE_PROPERTY = 3;
const PROPERTY = 1;
const ATTRIBUTE = 2;
const EVENT_LISTENER = 3;
const ELEMENT = 1;
const TEXT = 3;
const COMMENT = 8;
const ROOT_ID = "~";

export interface OpenRendererOptions extends JudgeContext {
  /** The most nodes a view may have drawn at once. 25 000 by default. */
  readonly maxNodes?: number;
  /**
   * The view went past `maxNodes`: what it drew past them is left out, and
   * the rest stays drawn. Called each time it goes past after it fit.
   */
  readonly onOverBudget?: () => void;
  /** Everything the view drew fits again: nothing it drew is left out for `maxNodes`. Called once a batch ends, after `onOverBudget`. */
  readonly onWithinBudget?: () => void;
  /** An element was made, with its first attributes: the host's chance to set what is its own on it (a button's type, a link's role). */
  readonly decorate?: (element: Element, name: string, namespace: OpenNamespace) => void;
  /** An attribute the view gave was drawn, or taken away. */
  readonly onAttribute?: (element: Element, name: string) => void;
  /** The view set what a field holds (its `value`, `checked`, `selected`, or a textarea's text): it is no longer what the person typed. */
  readonly onFieldSet?: (field: Element) => void;
  /**
   * WHAT THE PERSON TYPED SINCE THE VIEW LAST HEARD IS THEIRS. True where
   * this drawing was made before the person's last keystroke in the field:
   * its `value` is drawn as what the field says, and what the field holds
   * is left as typed. A view that draws a field from what was typed is a
   * beat behind fast typing, and would otherwise put letters back.
   */
  readonly keepsTyped?: (field: Element) => boolean;
  /** Something the view drew was refused, as it was: the host's chance to say it. */
  readonly onRefused?: (refusal: OpenRefusal) => void;
  /**
   * An image's address the view gave (an `<img>`'s `src`) was drawn, as the
   * view gave it, or taken away (`null`): the host's chance to see a record's
   * picture it handed come into sight, and draw it then (Graview HQ
   * f-view-pictures-lazy).
   */
  readonly onPicture?: (element: Element, name: string, value: string | null) => void;
  /**
   * Where a child the view puts in an element goes, when not in the element
   * itself: a far row of a long list keeps what the view drew in it aside
   * while it is far (near-window.ts).
   */
  readonly holderOf?: (parent: Node) => Node;
}

export interface OpenRenderer {
  /**
   * Draw one batch. `spent`, asked between records, says the host's time
   * for drawing this view has run out: the rest of the batch is not drawn,
   * and `apply` says false.
   */
  apply(records: unknown, spent?: () => boolean): boolean;
  /** What was refused, oldest first (the last 200). */
  readonly refused: readonly OpenRefusal[];
  /** How many nodes are drawn. */
  readonly size: number;
  /** The view's id for a node the host drew, for an event to name. */
  idOf(node: Node): string | undefined;
  /** The element the host drew for a view's id. */
  elementOf(id: string): Element | undefined;
  dispose(): void;
}

interface Drawn {
  readonly dom: Node;
  readonly name?: string;
  readonly namespace?: OpenNamespace;
  readonly children: Drawn[];
  readonly refused?: true;
  /** Left out because the view had drawn `maxNodes`. */
  readonly overBudget?: true;
  readonly text?: true;
  readonly id?: string;
  /** What it was drawn in: another element, where the view moved it. */
  parent?: Drawn;
}

/** The types of input that hold words as they were typed. */
const WORDS = new Set(["text", "password", "search", "email", "tel", "url"]);

const isRecord = (value: unknown): value is Record<string, unknown> => typeof value === "object" && value !== null && !Array.isArray(value);
/** The most children and names one batch may bring. */
const MOST_VISITS = 100_000;
const STOPPED = {};
/** A word the view sent: a list or an object is none. */
const said = (value: unknown): string => (typeof value === "string" ? value : typeof value === "number" || typeof value === "boolean" ? String(value) : "");
const FIELDS = new Set(["input", "select", "textarea", "option"]);
const FIELD_ATTRIBUTES = new Set(["value", "checked", "selected"]);
/* What names an element, for a role drawn only while it has a name (`NAMED_ROLES`). */
const NAMING = ["aria-label", "aria-labelledby", "title"];
const named = (element: Element) => NAMING.some((name) => (element.getAttribute(name) ?? "").trim() !== "");

export function createOpenRenderer(into: Node, options: OpenRendererOptions): OpenRenderer {
  const document = (into.ownerDocument ?? into) as Document;
  const maxNodes = options.maxNodes ?? 25_000;
  const maxVisits = Math.max(MOST_VISITS, maxNodes * 16);
  const refused: OpenRefusal[] = [];
  const byId = new Map<string, Drawn>();
  const ids = new WeakMap<Node, string>();
  const root: Drawn = { dom: into, name: "div", namespace: "html", children: [], id: ROOT_ID };
  byId.set(ROOT_ID, root);
  let size = 0;
  let over = false;
  /* How many of what the view drew are left out for maxNodes, still standing in the drawing: once none are, it fits again. */
  let leftOut = 0;
  /* How many drawn nodes this batch took out and may yet put back: not counted toward maxNodes, so a view that swaps what it drew at the cap draws the new. */
  let takenOut = 0;
  const countOf = (drawn: Drawn): number => (drawn.refused ? 0 : drawn.children.reduce((sum, child) => sum + countOf(child), 1));
  /* The role a view gave an element whose role is drawn only while it has a name: kept here while it has none. */
  const heldRoles = new WeakMap<Element, string>();
  /* What a batch took out, by id, until it ends: put back as it was if the view only moved it. */
  const detached = new Map<string, Drawn>();
  /* Each `aria-labelledby` and `aria-describedby` the view gave, by element, and whether it is drawn: settled as each batch ends. */
  const references = new Map<Drawn, Map<string, { readonly value: string; drawn: boolean }>>();

  const refuse = (refusal: OpenRefusal) => {
    refused.push(refusal);
    if (refused.length > 200) refused.shift();
    options.onRefused?.(refusal);
  };
  const placeholder = (): Drawn => ({ dom: document.createComment(""), children: [], refused: true });
  /** The field a node is, or is inside (an option's select, a textarea's text). */
  const fieldOf = (drawn: Drawn, parent?: Drawn): Element | undefined => {
    if (drawn.namespace === "html" && drawn.name && FIELDS.has(drawn.name)) return drawn.dom as Element;
    if (parent?.namespace === "html" && parent.name === "textarea") return parent.dom as Element;
    return undefined;
  };

  /**
   * A ROLE THAT NEEDS A NAME (2026-10-23): `role="region"` is drawn while the
   * element has a name and held back while it has none, however the view
   * orders its attributes or changes them. `say` refuses it out loud, once,
   * where the view gave the role just now.
   */
  const settleRole = (drawn: Drawn, say: boolean) => {
    const element = drawn.dom as Element;
    const role = heldRoles.get(element) ?? element.getAttribute("role");
    if (role === null || !role.split(/\s+/).some((one) => (NAMED_ROLES as readonly string[]).includes(one.toLowerCase()))) return void heldRoles.delete(element);
    if (named(element)) {
      heldRoles.delete(element);
      if (element.getAttribute("role") !== role) element.setAttribute("role", role);
      return;
    }
    heldRoles.set(element, role);
    element.removeAttribute("role");
    if (say) refuse({ reason: "value", element: drawn.name!, name: "role" });
  };

  /**
   * A NAME TAKEN FROM THE VIEW'S OWN DRAWING (FR-219): an `aria-labelledby`
   * or `aria-describedby` is drawn as it is given, and judged when the batch
   * ends — the heading a section is labeled by often comes after it — by
   * whether every id it names is an element the view drew. One naming
   * nothing there is taken back and said, and drawn again once it does.
   */
  const settleReferences = () => {
    if (references.size === 0) return;
    const present = new Set<string>();
    const walk = (node: Drawn) => {
      for (const child of node.children) {
        if (child.refused || child.text) continue;
        const id = (child.dom as Element).getAttribute("id");
        if (id) present.add(id);
        walk(child);
      }
    };
    walk(root);
    for (const [drawn, given] of references) {
      if (drawn.id === undefined || byId.get(drawn.id) !== drawn) {
        references.delete(drawn);
        continue;
      }
      const element = drawn.dom as Element;
      for (const [name, state] of given) {
        const named = state.value.split(/\s+/).filter((id) => id !== "");
        const missing = named.filter((id) => !present.has(id));
        if (named.length > 0 && missing.length === 0) {
          if (state.drawn) continue;
          state.drawn = true;
          element.setAttribute(name, state.value);
          settleRole(drawn, false);
        } else if (state.drawn) {
          state.drawn = false;
          element.removeAttribute(name);
          refuse({ reason: "reference", element: drawn.name!, name, ids: missing.length > 0 ? missing : named });
          settleRole(drawn, true);
        }
      }
    }
  };

  const setAttribute = (drawn: Drawn, name: string, value: unknown, settle = true) => {
    const element = drawn.dom as Element;
    if (value !== null && value !== undefined && typeof value !== "string") return refuse({ reason: "value", element: drawn.name!, name });
    const judged = judgeAttribute(drawn.namespace!, drawn.name!, name, (value as string | null | undefined) ?? null, options);
    /* An image's address, as the view gave it: the host sees each picture it handed wherever it is drawn. */
    const picture = options.onPicture && openAttribute(drawn.namespace!, drawn.name!, name)?.kind === "image" ? options.onPicture : undefined;
    if ("refused" in judged) {
      /* Refused: what it would have said is not drawn, and anything it said before goes too. */
      const known = judgeAttribute(drawn.namespace!, drawn.name!, name, null, options);
      if (!("refused" in known)) element.removeAttribute(known.name);
      if (!("refused" in known)) picture?.(element, known.name, null);
      if (!("refused" in known) && known.name === "role") heldRoles.delete(element);
      return refuse(judged.refused);
    }
    for (const one of judged.dropped ?? []) refuse(one);
    const isField = drawn.namespace === "html" && FIELD_ATTRIBUTES.has(judged.name) && FIELDS.has(drawn.name!);
    const field = element as HTMLInputElement & HTMLOptionElement;
    /* What the field showed before the view spoke: a view that says what is already there has not changed it. */
    const before = isField ? (judged.name === "value" ? field.value : judged.name === "checked" ? field.checked : field.selected) : undefined;
    if (judged.name === "role") heldRoles.delete(element);
    if (REFERENCE_ATTRIBUTES.includes(judged.name)) {
      const given = references.get(drawn) ?? new Map<string, { readonly value: string; drawn: boolean }>();
      if (judged.value === null) given.delete(judged.name);
      else given.set(judged.name, { value: judged.value, drawn: true });
      if (given.size > 0) references.set(drawn, given);
      else references.delete(drawn);
    }
    /* A type that changes what a field is counts as a value the view sets; one it already has, or another box for the same words (a password shown), does not. */
    const typeWas = judged.name === "type" && drawn.namespace === "html" && drawn.name === "input" && (field.value !== "" || element.hasAttribute("value")) ? field.type : undefined;
    if (judged.value === null) element.removeAttribute(judged.name);
    else element.setAttribute(judged.name, judged.value);
    picture?.(element, judged.name, judged.value === null ? null : (value as string));
    if (settle && (judged.name === "role" || NAMING.includes(judged.name))) settleRole(drawn, judged.name === "role");
    options.onAttribute?.(element, judged.name);
    if (typeWas !== undefined && typeWas !== field.type && !(WORDS.has(typeWas) && WORDS.has(field.type))) options.onFieldSet?.(element);
    if (!isField) return;
    /* What a field holds live, as well as what it says. */
    if (judged.name === "value" && "value" in field) {
      if (field.value !== (judged.value ?? "") && options.keepsTyped?.(element)) return;
      field.value = judged.value ?? "";
      if (before !== field.value) options.onFieldSet?.(element);
    } else if (judged.name === "checked" && "checked" in field) {
      field.checked = judged.value !== null;
      if (before !== field.checked) options.onFieldSet?.(element);
    } else if (judged.name === "selected" && "selected" in field) {
      field.selected = judged.value !== null;
      if (before !== field.selected) options.onFieldSet?.(element.parentElement?.closest("select") ?? element);
    }
  };

  const forget = (drawn: Drawn) => {
    if (drawn.refused) {
      if (drawn.overBudget) leftOut -= 1;
      return;
    }
    size -= 1;
    if (drawn.id !== undefined) byId.delete(drawn.id);
    for (const child of drawn.children) forget(child);
  };

  /* Every child and every name a batch brings is counted. */
  let visits = 0;
  let asks: (() => boolean) | undefined;
  const visit = () => {
    visits += 1;
    if (visits > maxVisits || (visits % 32 === 0 && asks?.())) throw STOPPED;
  };
  const entries = (of: unknown): [string, unknown][] => {
    if (!isPlain(of)) return [];
    const all = Object.keys(of);
    for (let at = 0; at < all.length; at += 1) visit();
    return all.map((key) => [key, of[key]]);
  };

  const build = (raw: unknown, parent: Drawn): Drawn => {
    visit();
    if (!isRecord(raw) || typeof raw["id"] !== "string" || byId.has(raw["id"])) {
      refuse({ reason: "record" });
      return placeholder();
    }
    if (size - takenOut >= maxNodes) {
      refuse({ reason: "budget" });
      if (!over) {
        over = true;
        options.onOverBudget?.();
      }
      leftOut += 1;
      return { ...placeholder(), overBudget: true };
    }
    const id = raw["id"];
    if (raw["type"] === COMMENT) return placeholder();
    if (raw["type"] === TEXT) {
      if (isEmptyElement(parent.namespace!, parent.name!)) {
        refuse({ reason: "child", element: parent.name! });
        return placeholder();
      }
      const text = document.createTextNode(said(raw["data"]).slice(0, OPEN_MAX_TEXT));
      const drawn: Drawn = { dom: text, children: [], text: true, id, parent };
      byId.set(id, drawn);
      ids.set(text, id);
      size += 1;
      return drawn;
    }
    if (raw["type"] !== ELEMENT) {
      refuse({ reason: "record" });
      return placeholder();
    }
    const asked = said(raw["element"]);
    if (isEmptyElement(parent.namespace!, parent.name!)) {
      refuse({ reason: "child", element: asked });
      return placeholder();
    }
    const judged = judgeElement(asked, parent.namespace!);
    if ("refused" in judged) {
      refuse(judged.refused);
      return placeholder();
    }
    const element = document.createElementNS(judged.namespace === "svg" ? SVG_NAMESPACE : HTML_NAMESPACE, judged.name);
    /* A `<nav>` drawn as a `<div>` says so, and the view's `nav` selectors are read as `[data-graview-as="nav"]` (host/css.ts). */
    if (judged.as) element.setAttribute("data-graview-as", judged.as);
    /* An image asks with no referrer, set before its source is: an origin the host lists for images learns nothing of the page it is drawn on. */
    if (judged.namespace === "html" && judged.name === "img") element.setAttribute("referrerpolicy", "no-referrer");
    /* A link out opens in a tab of its own, with no hold on this page and nothing said of it: set before its address is, and never the view's to change. */
    if (judged.namespace === "html" && judged.name === "a") {
      element.setAttribute("target", "_blank");
      element.setAttribute("rel", "noopener noreferrer");
      element.setAttribute("referrerpolicy", "no-referrer");
    }
    const drawn: Drawn = { dom: element, name: judged.name, namespace: judged.namespace, children: [], id, parent };
    byId.set(id, drawn);
    ids.set(element, id);
    size += 1;
    if (isRecord(raw["attributes"])) {
      for (const [key, value] of entries(raw["attributes"])) setAttribute(drawn, key, value, false);
      settleRole(drawn, true);
    }
    options.decorate?.(element, judged.name, judged.namespace);
    /* A native element has attributes, never Remote DOM properties or listeners: those are a kit component's. */
    for (const [key] of entries(raw["properties"])) refuse({ reason: "attribute", element: judged.name, name: key });
    for (const [key, value] of entries(raw["eventListeners"])) if (value != null) refuse({ reason: "attribute", element: judged.name, name: `on${key}` });
    if (Array.isArray(raw["children"])) {
      for (const child of raw["children"]) {
        const built = build(child, drawn);
        drawn.children.push(built);
        element.appendChild(built.dom);
      }
    }
    return drawn;
  };

  const one = (record: unknown) => {
    if (!Array.isArray(record)) return refuse({ reason: "record" });
    const [type, id] = record as [unknown, unknown];
    const target = typeof id === "string" ? byId.get(id) : undefined;
    if (!target) return refuse({ reason: "record" });
    switch (type) {
      case INSERT_CHILD: {
        if (target.text) return refuse({ reason: "record" });
        const index = Number(record[3]);
        const at = Number.isInteger(index) && index >= 0 && index <= target.children.length ? index : target.children.length;
        const raw = record[2];
        const moved = isRecord(raw) && typeof raw["id"] === "string" ? detached.get(raw["id"]) : undefined;
        /*
         * A KEYED ELEMENT MOVED (0.1.47): the view's runtime keeps an element
         * with the same key (`data-key`) and moves it, which is a removal and
         * an insertion of the same node. Put back where it was judged to stand
         * — the same namespace, in an element that holds children — it is the
         * same element on the page, with what the host knows of it: what the
         * person typed, the keyboard, the links and presses it was made.
         */
        let built: Drawn;
        if (moved && moved.parent?.namespace === target.namespace && !isEmptyElement(target.namespace!, target.name!)) {
          detached.delete(raw["id"] as string);
          takenOut -= countOf(moved);
          moved.parent = target;
          built = moved;
        } else built = build(raw, target);
        (options.holderOf?.(target.dom) ?? target.dom).insertBefore(built.dom, target.children[at]?.dom ?? null);
        target.children.splice(at, 0, built);
        if (target.namespace === "html" && target.name === "textarea") options.onFieldSet?.(target.dom as Element);
        return;
      }
      case REMOVE_CHILD: {
        const index = Number(record[2]);
        const gone = target.children[index];
        if (!gone) return refuse({ reason: "record" });
        target.children.splice(index, 1);
        gone.dom.parentNode?.removeChild(gone.dom);
        /* Kept until the batch ends: a node the view moved is taken out and put back in one batch, and is put back as it was drawn. */
        if (gone.id !== undefined && !gone.refused) {
          detached.set(gone.id, gone);
          takenOut += countOf(gone);
        } else forget(gone);
        return;
      }
      case UPDATE_TEXT: {
        if (!target.text) return refuse({ reason: "record" });
        (target.dom as Text).data = said(record[2]).slice(0, OPEN_MAX_TEXT);
        const field = fieldOf(target, target.parent);
        if (field) options.onFieldSet?.(field);
        return;
      }
      case UPDATE_PROPERTY: {
        if (target === root || target.text) return refuse({ reason: "record" });
        const name = said(record[2]);
        const kind = record[4] ?? PROPERTY;
        if (kind === ATTRIBUTE) return setAttribute(target, name, record[3]);
        if (kind === PROPERTY || kind === EVENT_LISTENER) return refuse({ reason: "attribute", element: target.name!, name: kind === EVENT_LISTENER ? `on${name}` : name });
        return refuse({ reason: "record" });
      }
      default:
        return refuse({ reason: "record" });
    }
  };

  return {
    apply(records, spent) {
      if (!Array.isArray(records)) {
        refuse({ reason: "record" });
        return true;
      }
      visits = 0;
      asks = spent;
      try {
        for (let index = 0; index < records.length; index += 1) {
          /* Asked every 32 records: often enough that no batch holds the page past its budget by much. */
          if (spent && index % 32 === 0 && spent()) return false;
          one(records[index]);
        }
        return true;
      } catch (error) {
        if (error !== STOPPED) throw error;
        return false;
      } finally {
        /* What was taken out and not put back in this batch is gone. */
        for (const gone of detached.values()) forget(gone);
        detached.clear();
        takenOut = 0;
        settleReferences();
        if (over && leftOut === 0) {
          over = false;
          options.onWithinBudget?.();
        }
      }
    },
    get refused() {
      return refused;
    },
    get size() {
      return size;
    },
    idOf: (node) => ids.get(node),
    elementOf(id) {
      const drawn = byId.get(id);
      return drawn && !drawn.text && drawn !== root ? (drawn.dom as Element) : undefined;
    },
    dispose() {
      for (const child of root.children) forget(child);
      root.children.length = 0;
      while (into.firstChild) into.removeChild(into.firstChild);
    },
  };
}
