import { createSchema, defineNode, Store } from "@graview/core";
import { createViews, type ViewComponent } from "@graview/react";
import { registerDefaultViews } from "@graview/primitives";
import { renderToStaticMarkup } from "react-dom/server";
import { describe, expect, it } from "vitest";
import { z } from "zod";
import { PagesApp, placePath, type PageContext } from "../../src/index.js";

/**
 * THE APP'S PICTURES ARE PAGES, AND THE HOME IS A GALLERY OF THEM.
 *
 * The scene shows each kind's named lenses on its district's board; the
 * routed face showed piles and records and, once it had pictures, two
 * small cards a third of the way down a readme. Given the view registry,
 * every place is a page at its name, the home LANDS on the pictures — large,
 * live, before anything else — and a kind that has no picture of its own is
 * drawn anyway, so no app opens on an empty page.
 */
const task = defineNode("task", { fields: z.object({ label: z.string() }), plural: "Tasks", description: "Things to do." });
const note = defineNode("note", { fields: z.object({ label: z.string() }), plural: "Notes", description: "Something written down." });
const schema = createSchema([task, note]);
const store = (notes: readonly string[] = []) =>
  new Store({
    schema,
    mutations: [],
    snapshot: {
      nodes: [
        { id: "t1", kind: "task", label: "Pay the deposit" },
        { id: "t2", kind: "task", label: "Book the van" },
        ...notes.map((label, index) => ({ id: `n${index}`, kind: "note", label })),
      ] as never,
      edges: [],
    },
  });

/* A lens over the kind: it says how many it holds, and marks each as a pick. */
const Board: ViewComponent<typeof schema> = ({ nodes, label, mode }) => (
  <div data-testid="board-lens" data-mode={mode}>
    {label}: {nodes?.length ?? 0} on the board
    {(nodes ?? []).map((node) => (
      <button key={node.id} type="button" data-graview-pick={node.id}>
        {(node as { label: string }).label}
      </button>
    ))}
  </div>
);
const views = () =>
  registerDefaultViews(schema, createViews(schema))
    .register("task", { cardinality: "many", fidelity: "full" }, Board, { title: "The board" })
    .register("task", { cardinality: "many", fidelity: "full" }, Board, { title: "The week" });

const draw = (path: string, withViews = true, notes: readonly string[] = ["Milk"]) => {
  const context: PageContext<typeof schema> = { store: store(notes), ...(withViews ? { views: views() } : {}) };
  return renderToStaticMarkup(<PagesApp context={context} initialPath={path} />);
};

describe("the pictures on pages", () => {
  it("lands on the standing as the headline, then every picture as a section of the page, its name a heading and the lens at its own size, before anything else", () => {
    const html = draw("/");
    const at = (text: string) => html.indexOf(text);
    expect(html).toContain('data-testid="standing">2 tasks and 1 note.</h2>');
    expect(html).toContain('data-testid="gallery"');
    expect(html.match(/data-testid="place-section"/g)).toHaveLength(2);
    expect(html).toContain(`href="${placePath("the-board")}"`);
    expect(html).toContain(`href="${placePath("the-week")}"`);
    // The lens itself, drawn live: its own words are in the picture, and the picture takes no pointer and no Tab stop of its own.
    expect(html).toContain("The board: 2 on the board");
    expect(html.match(/data-testid="place-picture"[^>]*>(<span inert)/g)).toHaveLength(2);
    expect(html).toMatch(/tabindex="-1"[^>]*data-testid="place-picture"/);
    // No frame, no fixed card, no scaled-down picture (feature:f-derived-home-gallery-unframed).
    expect(html).not.toContain('data-testid="place-card"');
    expect(html).not.toMatch(/transform:scale\(/);
    // The gallery comes before the row of kinds, which comes before anything recent.
    expect(at('data-testid="gallery"')).toBeLessThan(at('data-testid="kinds"'));
    // What used to be the readme is gone from the home: no section per kind with its description.
    expect(html).not.toContain("Things to do.</p>");
  });

  it("sets a kind with no picture of its own as a section anyway — its name and how many, then its records — so naming a lens replaces the section rather than adding to it", () => {
    const html = draw("/");
    // Tasks have two pictures and so no section of their own; notes have none and get one.
    expect(html.match(/data-testid="kind-section"/g)).toHaveLength(1);
    // A narrow kind with no narrow neighbor takes the whole measure rather than half of it beside nothing.
    expect(html).toContain('data-testid="kind-section" data-graview-kind="note" data-graview-wide=""');
    expect(html).toMatch(/<h2[^>]*><a href="\/notes"[^>]*>Notes<\/a><span>1<\/span><\/h2>/);
    expect(html).toContain('data-testid="kind-rows"');
    expect(html).toContain("Milk");
  });

  it("lists a kind's first records as the rows a home of blocks draws, at the reading size, with no panel or chip, and the way to the rest under them (feature:f-derived-home-gallery-unframed)", () => {
    const html = draw("/", true, ["Milk", "Eggs", "Bread", "Tea", "Rice", "Oats", "Salt"]);
    const rows = html.slice(html.indexOf('data-testid="kind-rows"'), html.indexOf('data-testid="kind-more"'));
    expect(rows.match(/data-graview-listed="/g)).toHaveLength(5);
    expect(rows).toContain('data-as="row"');
    expect(rows).not.toContain('data-graview-primitive="panel"');
    expect(rows).not.toContain('data-graview-primitive="chip"');
    // The list says nothing of the rest itself: the section's own line does, once.
    expect(rows).not.toContain('data-testid="see-all"');
    expect(html).toMatch(/data-testid="kind-more"[^>]*>\+2 more · all notes</);
  });

  it("says on an empty picture what would fill it, rather than showing a blank frame, where the pictures are listed", () => {
    const html = draw("/places", true, []);
    expect(html).toContain('data-testid="picture-empty"');
    expect(html).toContain("No notes yet");
  });

  it("leaves a picture of a kind with nothing in it off the home once anything is here (Roadmap f-built-in-home-few-records-no-zeros)", () => {
    const html = draw("/", true, []);
    expect(html).not.toContain('data-testid="picture-empty"');
    expect(html).not.toContain("No notes yet");
    expect(html).not.toContain("none yet");
    expect(html).toContain('data-testid="standing">2 tasks.</h2>');
  });

  it("keeps a picture over several kinds on the home while any of them holds something, and says none of it is empty", () => {
    const over = registerDefaultViews(schema, createViews(schema))
      .register("note", { cardinality: "many", fidelity: "full" }, Board, { title: "The desk", over: ["note", "task"] })
      .register("task", { cardinality: "many", fidelity: "full" }, Board, { title: "The desk", over: ["note", "task"] });
    // Notes only: the picture is filed under tasks, declared first, which hold nothing.
    const notesOnly = new Store({ schema, mutations: [], snapshot: { nodes: [{ id: "n1", kind: "note", label: "Milk" }] as never, edges: [] } });
    const html = renderToStaticMarkup(<PagesApp context={{ store: notesOnly, views: over }} initialPath="/" />);
    expect(html.match(/data-testid="place-section"/g)).toHaveLength(1);
    expect(html).not.toContain('data-testid="picture-empty"');
  });

  it("puts the kinds under the gallery as one row of counts, with the way to the map when there are relations", () => {
    const html = draw("/");
    expect(html).toContain('data-testid="kinds"');
    expect(html).toContain(">Tasks</span><span");
    expect(html).toContain(">Notes</span><span");
    // No relations declared here, so no way to a map is offered.
    expect(html).not.toContain('data-testid="map-link"');
  });

  it("lists every place on the index at /places too, the same sections, titled Views", () => {
    const html = draw("/places");
    expect(html).toMatch(/<h[12][^>]*>Views</);
    expect(html).not.toContain(">Pictures<");
    expect(html.match(/data-testid="place-section"/g)).toHaveLength(2);
    expect(html).toContain("2 tasks");
  });

  it("draws one place full width in fullscreen mode, over the kind's members, with only its own way to the list — the other places are the bar's (FR-138)", () => {
    const html = draw("/places/the-week");
    expect(html).toContain('data-testid="place-lens"');
    expect(html).toContain('data-mode="fullscreen"');
    expect(html).toContain("The week: 2 on the board");
    expect(html).toContain('data-graview-pick="t1"');
    expect(html).toContain('data-testid="place-as-list"');
    expect(html).toContain("All tasks as a list");
    // The page does not repeat the places: no sibling pictures, no way to the scene under the title (the app menu is that).
    const page = html.slice(html.indexOf("<main"));
    expect(page).not.toContain('data-testid="sibling-pictures"');
    expect(page).not.toContain('data-testid="place-stop"');
    expect(page).not.toContain(`href="${placePath("the-board")}"`);
    expect(html).toMatch(/data-testid="app-place-current"[^>]*>The week</);
  });

  it("says so when no picture is called that", () => {
    expect(draw("/places/the-year")).toContain("No picture is called that");
  });

  it("has the one menu and the place you are on on the one bar, and every place in the list it opens: the home, then every view in one list with no heading (FR-137, FR-138)", () => {
    const html = draw("/");
    const bar = html.slice(html.indexOf('data-testid="app-bar"'), html.indexOf("</header>"));
    // The scene and the pages are the one menu's items, fetched when it opens; the bar holds its control at its right end.
    expect(bar).toMatch(/data-testid="app-menu-open"[^>]*aria-label="[^"]*[Mm]enu: [^"]+"/);
    expect(bar).not.toContain("graview-bar-faces");
    expect(bar.toLowerCase()).not.toContain("overview");
    expect(bar).toMatch(/data-testid="app-place-current"[^>]*>Home</);
    const list = html.slice(html.indexOf('data-testid="app-places"'), html.indexOf("</nav>"));
    const at = (text: string) => list.indexOf(text);
    expect(at(">Home<")).toBeGreaterThan(-1);
    expect(at(">Home<")).toBeLessThan(at(">Tasks<"));
    expect(at(">Tasks<")).toBeLessThan(at(">The board<"));
    // No heading: a reader is not told which are lists and which are pictures (Graview HQ feature:f-nav-one-list-of-places).
    expect(list).not.toContain(">Lists<");
    expect(list).not.toContain(">Pictures<");
    // The problems are the standing's to open; the home is the app's name, said once as the heading.
    expect(list).not.toContain("Problems");
    expect(html).toMatch(/<h1[^>]*><a[^>]*data-testid="app-home"[^>]*aria-current="page"/);
    expect(html.match(/<nav /g)).toHaveLength(1);
    // Without any picture the list holds the home and the kinds.
    const plain = draw("/", false);
    expect(plain).toContain(">Tasks<");
    expect(plain).not.toContain(">Lists<");
    expect(plain).not.toContain(">The board<");
  });

  it("gives a kind's page its own pictures, by name", () => {
    const html = draw("/tasks");
    expect(html).toContain('data-testid="kind-pictures"');
    expect(html).toContain("Also as:");
    expect(html).toContain(">The board<");
    expect(html).toContain(">The week<");
  });

  it("still sets every kind when the face is given no views: each a section of its members' names", () => {
    const html = draw("/", false);
    expect(html).not.toContain('data-testid="place-section"');
    expect(html.match(/data-testid="kind-section"/g)).toHaveLength(2);
    expect(html).toContain("Pay the deposit");
    expect(html).toContain("Milk");
    expect(draw("/places", false)).toContain("None of its own yet");
  });
});
