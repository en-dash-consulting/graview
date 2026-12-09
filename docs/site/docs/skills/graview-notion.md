# graview-notion

`graview-notion` is one of Graview's 69 authoring skills: instructions an AI coding assistant such as Claude Code or Codex reads before it changes a Graview app. What it teaches: Keep a Graview app in step with a Notion database, declared as a connection — a kind per data source, each property in a field or a relation as an edge, both ways through an internal integration's secret the host holds — and verify with graview check and a scripted Notion that the first run sends nothing and a page linked before its table is read is linked once it is.

Installed into a project by `graview skills install .`, and read by whichever assistant is working beside you.

## The skill

## Keep a kind in step with a Notion database

A Notion database is a connection of the document: each page of a data source is a record of one kind, and a change on either side reaches the other. What a connection does in general — conflicts, refusals, reports, the acts an inbound change lands through — is `graview-sync`.

### Do this

1. **Declare it** under `connections.<name>`: `system: "notion"`, `database` (its 32-character id, or `{ env }`), `source` when the database holds several data sources (name or id), `kind`, `properties` (field → property name, or `{ name, type }` for the checker to judge the type; absent, each field finds the property of its name and the name field the title), `direction`, `conflicts`, `every`, `paused`.

1. **Give the host the secret, never the document.** It is an internal integration's, read from `NOTION_TOKEN` (`<auth.env>_TOKEN`) or handed by the host's `token`; share the database with the integration.

1. **Know what goes both ways.** Title and rich text, number, select and status (an `enum`), multi-select (a `list`), date (`date` or `datetime`), checkbox, URL, email and phone go both ways; people are read as names; formulas, rollups and files are left alone and said once. A page archived there is gone here, and one removed here is archived there; one set aside here keeps its page (`graview-todoist` says what happens when it is brought back, in any connection). A mapped property the source lacks is made on the first pass (`report.said`), never renamed or deleted (`create: false`: none). A computed field may be mapped: sent, never read back. `scriptedNotion()` is a Notion in memory to test against.

1. **Several kinds: `sources` in one database, or one connection per database; relations as edges.** `"sources": [{ "source": "Tasks", "kind": "task", "properties"? }, …]` in place of `source`, `kind`, `properties`. Declare the edge on the kind (`"reindeer": { "to": ["reindeer"], "cardinality": "one" }`) and map it to the relation property in `properties` (`"reindeer": "Reindeer Fleet"`, or `{ "name", "type": "relation" }`); the kind it reaches must be kept by a Notion source. A link in Notion lands through `connect-<kind>-<edge>` / `disconnect-…`. A page not read yet is held and linked once its table is, whatever order the connections run in (`runConnections` shares one `sharedLinks()`; a host making engines itself passes one `links` to every `connection()`). A relation of one keeps the first page and says the rest once. Declare a dual relation on either side or both; an edge conflicts like a field. Each sentence of `report.said` names its kind; `report.saidBy` holds `{ kind, sentence }`.

### Then find out whether it worked

```sh
npx graview check --document app.json
```

It refuses a secret written in the declaration (`connection-secret`), a field that cannot hold the property's type, a relation property mapped to a field or another type mapped to an edge (`connection-relation`), an edge to a kind no Notion source keeps (`connection-relation-target`), and two sources for one kind (`connection-sources`); it warns a people property is only read (`connection-read-only`). Report what it said.

Then run it against `scriptedNotion()` from `@graview/core/sync` in a test: the first pass after a projection sends nothing, a field changed on both sides is held, and a page whose relation reaches a table not read yet is linked once it is. Against a Notion workspace, `node scripts/verify-notion.mjs` (a secret of your own, never in CI) writes its claims to `docs/notion.json`; `--stub` runs them against the scripted one, which proves the claims and not Notion.

### What the check cannot see

- Whether the integration was shared the database: the pass says what Notion refused (`report.problem`).
- Whether a property's meaning matches the field's. A status mapped to the wrong enum syncs faithfully and wrongly; change one page there and read the record here.
- Whether a formula or rollup the app needs should be a computed field here instead: Notion's are left alone, said once.

---

Keep a Graview app in step with a Notion database, declared as a connection — a kind per data source, each property in a field or a relation as an edge, both ways through an internal integration's secret the host holds — and verify with graview check and a scripted Notion that the first run sends nothing and a page linked before its table is read is linked once it is.

The page: https://graview.dev/docs/skills/graview-notion.html · Every Graview docs page, for a model: https://graview.dev/llms.txt
