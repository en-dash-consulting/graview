# n8n-nodes-graview

Graview for [n8n](https://n8n.io): start a workflow when something happens in a Graview app,
and find records, run the app's acts and post messages from one. It works against Graview
Cloud and against a host you run yourself with `graview serve`, which answer the same API.

- **Graview Trigger** starts a workflow on a new message, a record added, a record changed,
  or a record's field reaching a value. It makes its own webhook on the host when the
  workflow is turned on and removes it when the workflow is turned off.
- **Graview** finds records, runs one of the app's acts with its arguments, and posts a
  message in a room or on a record. Its fields follow the app: the acts it offers are the
  ones your credential may run, and an act's arguments are the app's own.

## Install

In n8n, open **Settings > Community nodes**, choose **Install**, and enter
`n8n-nodes-graview`. On a self-hosted n8n you can also install it from the command line in
n8n's custom nodes folder (`~/.n8n/nodes`):

```sh
npm install n8n-nodes-graview
```

Then restart n8n. The nodes are under **Graview** in the nodes panel.

## Credentials

Each node has an **Authentication** field: **Access Token** for any Graview host, or
**OAuth2** for Graview Cloud.

### Graview OAuth2 API (Graview Cloud)

Graview Cloud's own page for n8n, https://graview.cloud/docs/n8n, walks through it.

Choose **Create new credential**, leave **Graview Cloud Address** as `https://graview.cloud`,
and press **Connect my account**. n8n registers itself with Graview Cloud, and Graview asks
you which apps n8n may reach and whether it may have events sent to your workflows. Leave
that box ticked if you use the trigger: without it Graview refuses to make the webhook, and
the trigger says so. n8n asks for `graview:read graview:write graview:hooks offline_access`:
to read your apps, to act in them, to make webhooks, and to stay signed in.

Graview Cloud posts only to a public https address, so a self-hosted n8n needs one (n8n's
`WEBHOOK_URL`).

### Graview API (any host, such as `graview serve`)

| Field | What to put there |
|---|---|
| Host | Where the host answers. For `graview serve`, the address it printed, without `?graview_key=…`: `http://127.0.0.1:5196` by default |
| Token | For `graview serve`, the key from the address it printed (the part after `graview_key=`). Each run mints a new key unless you start it with `GRAVIEW_SERVE_KEY` set to one of at least 16 characters, so set it. For another host, the token it gave you |
| Act As | On `graview serve`: the id of the person n8n acts as. What they may see and do in the app is what n8n may |
| Roles | On `graview serve`: that person's roles in the app, separated by commas, such as `keeper` |

```sh
GRAVIEW_SERVE_KEY=$(openssl rand -hex 24) npx graview serve ./dist/domain/app.js --data ./data
```

`graview serve` listens on this machine only, and believes a request only from a program on
this machine that carries its key, so run n8n on the same machine. Its webhooks are kept in
`hooks.json` beside the data and survive a restart.

## Graview Trigger

| Field | What it does |
|---|---|
| App | The app to listen to: chosen from the list, or typed by its id |
| Trigger On | **New Message**, **Record Added**, **Record Changed** or **Field Reaches a Value** |
| Room | For a new message: only this room (empty for every room) |
| Kind | Only records of this kind (required for a field reaching a value) |
| Field, Value | For a field reaching a value: the field, and the value it comes to hold, as text (`done`, `42`, `true`) |

Each item is the event as the host sent it:

```json
{
  "type": "record.changed",
  "id": "whd_…",
  "at": "2026-12-15T10:00:00.000Z",
  "app": { "id": "todo", "name": "todo", "url": "http://127.0.0.1:5196" },
  "by": { "kind": "human", "id": "nora", "name": "Nora" },
  "record": { "id": "t-van", "kind": "task", "label": "Book the van", "fields": { "done": true } },
  "changed": ["done"],
  "before": { "done": false }
}
```

A new message is `{ "type": "message.created", "message": { "id", "room", "about", "replyTo",
"author", "authorName", "authorKind", "body", "at" } }`. You are sent only what the person the
credential acts as can read, and never a conversation with the app's AI.

The trigger starts the workflow only for a delivery signed with the secret its host gave it
when it made the webhook, made in the last five minutes. A host sends a delivery again when
n8n did not answer, with the same `Graview-Delivery`, and the trigger starts the workflow
once. Deliveries can arrive out of order; a change to a record older than one the trigger
already took is dropped.

A host holds one person to 10 webhooks on one app. When the trigger says so, turn off another
workflow that listens to the same app, or remove a webhook in the app's settings under
**Webhook**.

Graview Cloud and `graview serve` both send new messages and record events.

## Graview

| Resource | Operation | What it does |
|---|---|---|
| Record | Get Many | Finds records by kind, words (as the app's Find box reads them) and exact values (`{"status": "open"}`), as many as **Limit** says or all of them |
| Act | Run | Runs one of the app's acts as the credential's person. **Act** lists the acts it may run; **Arguments** shows that act's arguments, required ones marked, choices as lists. The answer names the records it touched |
| Message | Post | Says something in one of the app's rooms (**Room** lists those the person may post in), on a record's thread with **On Record**, or as a reply with **Reply To** |

A refusal is said in the app's own words: an act the person may not run, a record that is not
there, a rule the change would break.

## What a host answers

Both hosts answer the same paths, with every error as `{ "error": "<code>", "said": "<sentence>" }`:

| Method | Path | |
|---|---|---|
| GET | `/api/apps` | the apps the credential reaches |
| GET | `/api/apps/{app}/acts` | the acts the credential may run, each with its arguments as JSON Schema |
| GET | `/api/apps/{app}/records` | `kind`, `text`, `where`, `limit`, `offset` |
| POST | `/api/apps/{app}/acts/{act}` | `{ "args": { … } }` |
| POST, GET, DELETE | `/api/hooks`, `/api/hooks/{id}` | the webhooks the credential made |

The `@graview/ship` README says what `graview serve` answers in full.

## Developing

From the Graview repository:

```sh
pnpm install
pnpm --filter n8n-nodes-graview build   # dist/, as n8n loads it
pnpm vitest run integrations/n8n-nodes-graview
```

The tests run the nodes as n8n calls them against a fake host, and against a real
`graview serve` of the example to-do app (run `pnpm build` first). n8n's linter
(`@n8n/node-cli`) needs Node 24 and is not a dependency of the repository: run it in a copy of
this folder without `tests/` (its tests are the repository's, not the package's), `npm install -D
@n8n/node-cli eslint` there, and `npx n8n-node lint`.

To try it in n8n, link the built package into n8n's custom nodes folder:

```sh
cd integrations/n8n-nodes-graview && pnpm build && npm link
cd ~/.n8n/nodes && npm link n8n-nodes-graview
```

## License

MIT. See `LICENSE`. This node alone is MIT, as n8n asks of a community node; Graview itself is source-available under the Elastic License 2.0.
