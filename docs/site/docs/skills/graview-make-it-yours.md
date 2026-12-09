# graview-make-it-yours

`graview-make-it-yours` is one of Graview's 69 authoring skills: instructions an AI coding assistant such as Claude Code or Codex reads before it changes a Graview app. What it teaches: Turn a scaffolded Graview app into a product, in the order that pays — who it is for and the jobs they bring, the words every edge and act says, a lens with a name, the pages, a seat and a policy, then a brand and shipping — each step its own skill and a worked chapter, and each judged by graview check before the next.

Installed into a project by `graview skills install .`, and read by whichever assistant is working beside you.

## The skill

## Make the scaffold yours

`graview create` (`graview-new-app`) writes a working app that is deliberately the framework's own face: one kind, one act, one rule, the derived pages. A product replaces it a step at a time, and the order matters — each step makes the next cheaper, and a brand on an app whose edges say nothing is paint on a form.

### In this order

Each step has a skill and a worked chapter in `apps/seedbed` behind it:

1. **Who it is for.** `purpose: { for, jobs }` on `defineApp` or the document: the questions its people bring, each a `kind`, a rule-language `where`, a `sort` and the next `act`. `graview check` holds each (`job-*`); describe and the seat read them (`@graview/core/jobs`).
2. **The words.** Every edge gets `description` and `inverse` — how it reads from each end — or `graview check` says `edge-without-inverse` and the far end is captioned with the edge kind's name. Every mutation gets a `title` and `description`; they are the button and the tool schema. (`graview-node-kind`.)
3. **A lens with a name.** A lens registered over a group with a `title` is a PLACE — a tab on the app bar, one press from anywhere. Start from the three that ship; write your own when the domain has a picture of itself, the way the garden has a map. (`graview-lens`, chapters 10-13.)
4. **The pages.** One page in the product's words first, then, when the product needs to look like a product, every surface: the shell, the home, the lists, the records, the problems — over the same store, acts, rules and permissions. (`graview-pages`, chapters 9 and 13.)
5. **A seat and a policy.** Who may do what, declared once; the strip, the pages and the agent's tools all narrow from it. (`graview-permissions`, `graview-agent-seat`, chapters 5 and 7.)
6. **A brand, and shipping.** The name, the mark, the typefaces, the palette the checker holds to AA; a version and a migration so a stored graph is carried forward. (`graview-brand`, `graview-ship`, chapters 8 and 12.)

Work with an agent beside the declaration: describe a kind, let it draft, run `pnpm verify`, look, declare more.

### Then find out whether it worked

```sh
pnpm verify        # typecheck, tests, build, graview check
```

Run it after every step, not at the end. The findings that say a step is not done: `job-*` for a job the app cannot answer, `edge-without-inverse` and `mutation-undescribed` for words still missing, a lens's findings for a picture that cannot draw, `theme-contrast-below-aa` for a palette. Then look at the step in the app, at a phone's width and at a desk's, before taking the next.

### What the check cannot see

- Whether the order fits this product. It is the order that has paid for the products built so far; a product whose people live in one picture may want its lens before its pages.
- Whether each step is finished. The check says what is missing, not whether what is there is good; the person who will use it decides that.

---

Turn a scaffolded Graview app into a product, in the order that pays — who it is for and the jobs they bring, the words every edge and act says, a lens with a name, the pages, a seat and a policy, then a brand and shipping — each step its own skill and a worked chapter, and each judged by graview check before the next.

The page: https://graview.dev/docs/skills/graview-make-it-yours.html · Every Graview docs page, for a model: https://graview.dev/llms.txt
