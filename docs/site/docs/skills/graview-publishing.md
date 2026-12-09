# graview-publishing

`graview-publishing` is one of Graview's 69 authoring skills: instructions an AI coding assistant such as Claude Code or Codex reads before it changes a Graview app. What it teaches: Let a Graview app's editors work on it live while every reader — a visitor, an embed, a static page, a linked read — is served only what was last published, with a publish act that undoing takes back; reach for it when edits should wait for someone to say they are ready.

Installed into a project by `graview skills install .`, and read by whichever assistant is working beside you.

## The skill

## Edits reach readers when somebody publishes them

By default an app is live: every edit reaches every seat as it is made. An app with editors and readers — a menu, a schedule, a handbook — often wants the editors' half-done work kept from the readers until somebody says it is ready. That is one declaration, and the store keeps both. Storing and serving the app is `graview-ship` and `graview-serve`.

### Do this

1. **Edits reach readers when published, if you say so.** `publishing: { mode: "on-publish", working: ["editor"] }` on the declaration (absent, `"live"`: as they are made). The working roles, and an agent acting for one, edit the head live; every other seat — a visitor, an embed, a static page, a linked read — is served the last publish. A publisher (`publishers`, else `working`) runs the built-in `publish` act; undoing it takes readers back. Writes always land on the head: a visitor's answer reaches readers with the next publish. `?as=published` shows a collaborator what readers see, and `unpublished(store)` from `@graview/core/history` says what is waiting. A server loads `@graview/core/publishing` (ship does). Hand `app.publishing` to any store you make yourself — `openStore` and the embed do — and prove it by opening the app as a visitor.

1. **Publish on a clock.** End a workflow's steps (`graview-workflows`) with `{ "publish": "head" }`: every draft, as the step reaches it, under the same `approve`. `"run"` publishes only through what the run read and made; asked, a yes publishes the drafts as they stand then. The dry run says "It would publish 3 changes (seqs 0 to 2)", and `run.published` names the count and the seqs. In a live app the step is `workflow-publish-live`.

### Then find out whether it worked

```sh
npx graview check --document app.json
```

It refuses a publishing app no role works on (`publishing-nobody-working`), a working role or a publisher the policy does not name (`publishing-unknown-role`), and an act of the app's own called `publish` (`publishing-act-taken`), which would keep readers where they are for good; it warns a publisher who is not a working role (`publishing-publisher-not-working`), who would publish what they cannot see. Report what it said.

Then try it: edit as a working role, open the app as a visitor and read that the edit is not there; publish, and read that it is; undo the publish and read that it is gone again. `?as=published` shows the same from the editor's own seat.

### What the check cannot see

- Whether the roles that work on the app are the right ones: a role named in `working` is served the head, half-done edits and all.
- Whether a store you made yourself was handed `app.publishing`: without it, every seat is served the head and nothing says so. Open it as a visitor.
- Whether readers should see a visitor's own answer at once: it lands on the head and waits for the next publish.

---

Let a Graview app's editors work on it live while every reader — a visitor, an embed, a static page, a linked read — is served only what was last published, with a publish act that undoing takes back; reach for it when edits should wait for someone to say they are ready.

The page: https://graview.dev/docs/skills/graview-publishing.html · Every Graview docs page, for a model: https://graview.dev/llms.txt
