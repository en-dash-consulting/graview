# graview-typed-together

`graview-typed-together` is one of Graview's 69 authoring skills: instructions an AI coding assistant such as Claude Code or Codex reads before it changes a Graview app. What it teaches: Let two people type into a Graview record's prose at once, each keeping their words — which fields are typed together and which are written whole, the act each keystroke rides and the rule it is held to, and the served store the face is handed — verified by graview check (typing-act-without-allowed-on) and by typing in two browsers rather than assuming the words merge.

Installed into a project by `graview skills install .`, and read by whichever assistant is working beside you.

## The skill

## Type a record's prose together

A note, a brief, an essay: two people open the same record and type. A whole-value save makes the second Save overwrite the first. A field

**typed together** sends each keystroke as a splice instead, at once, with no Save, and draws the others' carets, so both keep their words.

### Which fields are typed together

- **By default, prose.** A Markdown field, a document's `text` field, and a string declared to hold more than 500 characters (`z.string().max(20_000)`) are typed together.
- **A short string is not**, and stays a whole value with a Save: a name or a title is changed whole, two people merging letters into one name is a worse name, and a whole write keeps its stale-write check.
- **Say otherwise where you mean it.** In TypeScript, `markCollaborative(schema, false)` (`@graview/core`) writes a long field whole, and `markCollaborative(schema)` types a short one together. A document's field says `"collaborative": false` or `true`; only a `text` or `string` field may (`field-collaborative`).

### Do this

1. **Hand the face the store's typing.** Over a served store, give the face `typing` — `openRemote`'s `remote.typing` — in `PagesApp`'s context; an embed passes it from the `remote` it was handed. Without it every field is a whole value with a Save, which is right for a page alone over a store in memory.
2. **Give the field an act that writes it.** A keystroke rides an act that writes the field and would run on the record now — its `allowedWhen`, its `allowedOn`, or its `apply` asked — so a record the act refuses is read only to typing too, and no keystroke gets past a rule a Save would have met.
3. **Declare `allowedOn` on a TypeScript act that needs more than the record.** A keystroke gives the act its subject and the field's value and nothing else, so an act whose `apply` reads another required argument, or refuses its absence first, is asked without it — and would lend typing on a record it would refuse. `allowedOn` is its rule about the record alone, judged without the other arguments. A document's act and a derived edit are asked faithfully as they are.

### Worked example

- `packages/pages/tests/unit/the-pages-alone-type-together-when-handed-typing.test.tsx` — an essay's body typed live with no Save, its name still saved whole
- `packages/core/tests/unit/typing-rides-an-act-only-while-its-rule-holds.test.ts` — a record the act refuses is read only to typing

### Then find out whether it worked

```sh
pnpm build && npx graview check ./dist/domain/app.js
```

`typing-act-without-allowed-on` names a TypeScript act that writes a field typed together and needs an argument a keystroke never gives, and says to declare `allowedOn`. A document's `"collaborative"` on a field that is neither text nor string is an error, `field-collaborative`.

Then open one record in two browsers on one served store (`graview serve`): type into the prose in both, see each other's caret and both sets of words kept, and no Save; change the name in one and see it saved whole; sit as a seat the act refuses and find the prose read only.

### What the check cannot see

- Whether a field should be typed together. A long code or an address is a string past 500 characters only if declared so; whether people write it as prose is yours to judge.
- The network. Splices sent while a browser is offline are carried over what lands under them once it is back; how long people work apart is not something a declaration says.
- An act's rule that reads the world outside the record. `allowedOn` judges the record; a rule about something else is asked only on a Save.

---

Let two people type into a Graview record's prose at once, each keeping their words — which fields are typed together and which are written whole, the act each keystroke rides and the rule it is held to, and the served store the face is handed — verified by graview check (typing-act-without-allowed-on) and by typing in two browsers rather than assuming the words merge.

The page: https://graview.dev/docs/skills/graview-typed-together.html · Every Graview docs page, for a model: https://graview.dev/llms.txt
