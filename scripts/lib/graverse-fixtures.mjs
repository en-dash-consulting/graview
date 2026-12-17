/**
 * THREE APPS IN TWO SPACES, FOR THE GRAVERSE (FR-245): a club's roster and
 * its fixtures, and a home's kitchen, each a document app with a seed in a
 * git checkout of its own under a scratch folder, registered with a hub
 * under a GRAVIEW_HOME of its own. The roster is registered for a parent,
 * whose sight keeps the players' phone numbers from them: `HIDDEN` is one of
 * those numbers, and no page may ever show it.
 *
 * "Hollis" is in a record of each app, so one find reaches all three.
 */
import { execFileSync } from "node:child_process";
import { mkdirSync, writeFileSync } from "node:fs";
import { join } from "node:path";

/** A phone number the parent's sight keeps from them. */
export const HIDDEN = "07700 900731";
export const FOUND_IN_EACH = "Hollis";

const day = (n) => new Date(Date.UTC(2026, 10, 30) - n * 86_400_000).toISOString();

function roster() {
  const teams = ["Under 9s", "Under 11s", "Under 13s", "Veterans"];
  const first = ["Ann", "Bo", "Cal", "Dee", "Eli", "Fay", "Gus", "Hal", "Ivy", "Jo", "Kit", "Lou", "Max", "Ned"];
  const last = ["Hollis", "Fenwick", "Marsh", "Okafor", "Price", "Quinn", "Reyes"];
  const nodes = teams.map((name, i) => ({ id: `team-${i}`, kind: "team", name, updatedAt: day(i * 3 + 1) }));
  const edges = [];
  for (let i = 0; i < 28; i++) {
    const id = `player-${i}`;
    nodes.push({
      id,
      kind: "player",
      name: `${first[i % first.length]} ${last[(i + Math.floor(i / first.length) * 3) % last.length]}`,
      phone: i === 0 ? HIDDEN : `07700 9008${String(i).padStart(2, "0")}`,
      position: ["keeper", "defense", "midfield", "forward"][i % 4],
      updatedAt: day(i % 9),
    });
    edges.push({ id: `e-${i}`, from: id, to: `team-${i % 4}`, kind: "plays-for" });
  }
  return {
    document: {
      format: "graview-document",
      formatVersion: 2,
      name: "Roster",
      address: "@club/roster",
      description: "Who plays for which of the club's teams.",
      kinds: {
        team: { noun: "team", plural: "teams", label: "{name}", fields: { name: { type: "string", required: true } } },
        player: {
          noun: "player",
          plural: "players",
          label: "{name}",
          fields: { name: { type: "string", required: true }, phone: { type: "string" }, position: { type: "enum", options: ["keeper", "defense", "midfield", "forward"] } },
          edges: { "plays-for": { to: ["team"], cardinality: "one", description: "the team they play for", inverse: "its players" } },
        },
      },
      acts: { "add-player": { title: "Add a player", creates: "player" }, "add-team": { title: "Add a team", creates: "team" } },
      roles: ["coach", "parent"],
      policy: {
        grants: [{ roles: ["coach"], mutations: "*" }],
        sees: [
          { roles: ["coach"], kinds: ["player", "team"] },
          { roles: ["parent"], kinds: ["team"] },
          { roles: ["parent"], kinds: ["player"], hide: ["phone"] },
        ],
      },
    },
    seed: { nodes, edges },
  };
}

function fixtures() {
  const grounds = ["Fenwick Park", "Marsh Lane", "The Rec", "Quinn Fields"];
  const nodes = grounds.map((name, i) => ({ id: `ground-${i}`, kind: "ground", name, updatedAt: day(20 + i) }));
  const edges = [];
  const titles = ["Hollis Cup final", "League match", "Friendly", "Hollis Cup semi-final", "County round", "Charity shield"];
  for (let i = 0; i < 14; i++) {
    const id = `match-${i}`;
    nodes.push({ id, kind: "match", title: `${titles[i % titles.length]}${i >= titles.length ? ` (${Math.floor(i / titles.length) + 1})` : ""}`, on: day(-i * 7).slice(0, 10), updatedAt: day(i + 2) });
    edges.push({ id: `e-${i}`, from: id, to: `ground-${i % 4}`, kind: "played-at" });
  }
  return {
    document: {
      format: "graview-document",
      formatVersion: 2,
      name: "Fixtures",
      address: "@club/fixtures",
      description: "Where and when the club plays.",
      kinds: {
        ground: { noun: "ground", plural: "grounds", label: "{name}", fields: { name: { type: "string", required: true } } },
        match: {
          noun: "match",
          plural: "matches",
          label: "{title}",
          fields: { title: { type: "string", required: true }, on: { type: "date" } },
          edges: { "played-at": { to: ["ground"], cardinality: "one", description: "where it is played", inverse: "its matches" } },
        },
      },
      acts: { "add-match": { title: "Add a match", creates: "match" } },
    },
    seed: { nodes, edges },
  };
}

function kitchen() {
  const ingredients = ["flour", "butter", "apples", "eggs", "sugar", "rice", "lentils", "onions", "garlic", "tomatoes", "basil", "lemons", "potatoes", "leeks", "cream", "cheese"];
  const recipes = [
    ["Mrs Hollis's apple pie", [0, 1, 2, 4]],
    ["Lentil soup", [6, 7, 8, 9]],
    ["Risotto", [5, 7, 14, 15]],
    ["Tomato and basil pasta", [8, 9, 10]],
    ["Leek and potato soup", [12, 13, 14]],
    ["Lemon tart", [0, 1, 3, 4, 11]],
    ["Cheese omelette", [3, 15]],
    ["Fried rice", [3, 5, 7, 8]],
    ["Shepherd's pie", [7, 12, 1]],
    ["Pancakes", [0, 3, 4, 11]],
  ];
  const nodes = ingredients.map((name, i) => ({ id: `ingredient-${i}`, kind: "ingredient", name, updatedAt: day(40 + i) }));
  const edges = [];
  recipes.forEach(([name, uses], r) => {
    nodes.push({ id: `recipe-${r}`, kind: "recipe", name, updatedAt: day(30 + r) });
    for (const i of uses) edges.push({ id: `u-${r}-${i}`, from: `recipe-${r}`, to: `ingredient-${i}`, kind: "uses" });
  });
  for (let m = 0; m < 16; m++) {
    nodes.push({ id: `meal-${m}`, kind: "meal", name: `${["Sunday", "Monday", "Tuesday", "Wednesday", "Thursday", "Friday", "Saturday"][m % 7]} supper`, on: day(m).slice(0, 10), updatedAt: day(m + 33) });
    edges.push({ id: `c-${m}`, from: `meal-${m}`, to: `recipe-${m % recipes.length}`, kind: "cooks" });
  }
  return {
    document: {
      format: "graview-document",
      formatVersion: 2,
      name: "Kitchen",
      address: "@home/kitchen",
      description: "What the house cooks, from what.",
      kinds: {
        ingredient: { noun: "ingredient", plural: "ingredients", label: "{name}", fields: { name: { type: "string", required: true } } },
        recipe: {
          noun: "recipe",
          plural: "recipes",
          label: "{name}",
          fields: { name: { type: "string", required: true } },
          edges: { uses: { to: ["ingredient"], cardinality: "many", description: "what it is made from", inverse: "used in" } },
        },
        meal: {
          noun: "meal",
          plural: "meals",
          label: "{name}",
          fields: { name: { type: "string", required: true }, on: { type: "date" } },
          edges: { cooks: { to: ["recipe"], cardinality: "one", description: "what is cooked", inverse: "cooked for" } },
        },
      },
      acts: { "add-meal": { title: "Plan a meal", creates: "meal" } },
    },
    seed: { nodes, edges },
  };
}

/** The three apps, each written into a git checkout of its own under `scratch`: their folders, by address. */
export function writeGraverseApps(scratch) {
  const out = {};
  for (const [folder, app] of [
    ["club/roster", roster()],
    ["club/fixtures", fixtures()],
    ["home/kitchen-table", kitchen()],
  ]) {
    const path = join(scratch, folder);
    mkdirSync(path, { recursive: true });
    writeFileSync(join(path, "app.json"), `${JSON.stringify(app.document, null, 2)}\n`);
    writeFileSync(join(path, "app.seed.json"), `${JSON.stringify(app.seed, null, 2)}\n`);
    // A store of its own, when a harness gives the app one, is the machine's and never committed.
    writeFileSync(join(path, ".gitignore"), "data/\n");
    const git = (...args) => execFileSync("git", ["-c", "user.name=Harness", "-c", "user.email=harness@example.com", "-c", "commit.gpgsign=false", "-c", "init.defaultBranch=main", ...args], { cwd: path, stdio: "pipe" });
    git("init", "-q");
    git("add", ".");
    git("commit", "-q", "-m", `The first commit of ${folder}`);
    out[app.document.address] = path;
  }
  return out;
}
