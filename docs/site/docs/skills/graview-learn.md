# graview-learn

`graview-learn` is one of Graview's 69 authoring skills: instructions an AI coding assistant such as Claude Code or Codex reads before it changes a Graview app. What it teaches: Let a Graview app suggest changes to its own declaration, learned from how several people use it — another word people searched with, a text field whose values repeat made a choice, a date written into words, two acts people always take together, a clearer description for an act agents get wrong, a place nobody opens — each accepted or declined by a person, never applied on its own.

Installed into a project by `graview skills install .`, and read by whichever assistant is working beside you.

## The skill

## Let the app learn itself from use

People who use an app say, without meaning to, where it does not fit them: they search for a word it does not know, retype the same few values into a text field, run two acts one after the other every time. The app can put each of those forward as a change to its own declaration, for a person to take or leave. Tidying its records is `graview-tidying`.

### Do this

1. **Let it learn the app from use.** `learnFromUse({ document, friction, log, records, declined, opens })` from `@graview/core/learn` suggests changes to the declaration itself, each resting on at least `minPeople` (3) distinct people: another word for a kind or a field people searched with and found nothing (`add-alias`; a kind's or field's `aliases`, which search finds and a model is told), a text field whose values repeat retyped to a choice, a date field beside dates written into words (nothing is moved), one act for two people take one after the other (only document acts that set fields), a clearer description for an act agents call wrongly, and a place a host's `opens` counts say nobody opens. It changes nothing: `acceptAppSuggestion` applies the edits through `editDocument` with `lineage: { basis, suggestion: key }`, and `declineAppSuggestion` is kept (`learned.json` beside the store) and handed back as `declined`, never offered again. `graview learn <entry> --data ./data` prints them; `--accept <key>` or `--decline <key>`.

1. **Give it what it reads.** `friction` is what people looked for and could not do (`@graview/core/friction`, kept beside the store); `log` and `records` are the store's; `opens` is the host's own count of which places people open, absent if it keeps none.

### Then find out whether it worked

```sh
npx graview check --document app.json
```

An accepted alias another kind or field is already called is refused (`alias-taken`); report what the check says after each accept. Then try it:

- Run `graview learn <entry> --data ./data` and read each suggestion's basis: how many people, and what they did.
- Decline one with `--decline <key>` and run it again: that suggestion is gone, and one person's hundred searches never make one.
- Accept one with `--accept <key>` and run `graview check` on the document it wrote.

### What the check cannot see

- Whether the change is one the app's owner wants. Three people searching for "supplier" say the word is missing, not that the kind should be renamed; an alias is the smallest change that answers them.
- Whether a place nobody opens is unneeded or merely hard to find: the host's counts say which, not why.
- Whether the people it learned from are the people the app is for: a week of one team's use teaches that team's words.

---

Let a Graview app suggest changes to its own declaration, learned from how several people use it — another word people searched with, a text field whose values repeat made a choice, a date written into words, two acts people always take together, a clearer description for an act agents get wrong, a place nobody opens — each accepted or declined by a person, never applied on its own.

The page: https://graview.dev/docs/skills/graview-learn.html · Every Graview docs page, for a model: https://graview.dev/llms.txt
