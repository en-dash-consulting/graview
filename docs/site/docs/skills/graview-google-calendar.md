# graview-google-calendar

`graview-google-calendar` is one of Graview's 69 authoring skills: instructions an AI coding assistant such as Claude Code or Codex reads before it changes a Graview app. What it teaches: Keep a kind of a Graview app in step with a Google calendar, declared as a connection — an event's summary, start, end, place and notes each in a field, all-day days, a weekly or repeating event, a color or a tag filter, and the people on an event invited by their own address only when they asked — and verify with graview check that the first run sends nothing and nobody is invited who did not ask.

Installed into a project by `graview skills install .`, and read by whichever assistant is working beside you.

## The skill

## Keep a kind in step with a Google calendar

A Google calendar is a connection of the document: each event in it (or in its filter) is a record of one kind, and a change on either side reaches the other. What a connection does in general — conflicts, refusals, reports, the acts an inbound change lands through — is `graview-sync`.

### Do this

1. **Declare it** under `connections.<name>`: `system: "google-calendar"`, `calendar` (or `{ env }`), `kind`, `fields` (`summary`, `start`, `end`, `location`, `description`), `filter`, `direction` (`"read"` refuses acts on the kind; `"both"`), `conflicts`, `every`, `paused`.

1. **Say the day the way the event is.** A `date` field is an all-day day. One with `repeats: true` is a recurring event, its repeat the RRULE and each day set apart an EXDATE, kept as a wall time in `brand.timeZone`. With `days` — an enum of weekdays or a list holding `mon`…`sun` — the record is weekly and `start`/`end` are `"HH:MM"` strings there, one event with a weekly rule from the week it is first sent; a one-off or one week's exception in Google is not a record here.

1. **Keep only the events that are the app's.** `filter` is `{ color: "Basil" }` or `{ tag: "#graview", keep? }`, absent for all.

1. **Give the host the credentials, never the document.** `serve` and `preview` run it with `GOOGLE_CLIENT_ID`/`_CLIENT_SECRET`/`_REFRESH_TOKEN` (or `auth: { env, file }`), the cursor in `connections.json` beside the data; `--no-sync` leaves it off.

1. **"Invite my email on events I'm on."** `fields.guests` is a field of addresses (a `list`, or one `email`), or `{ "via": "who" }`, the relation to the people: each person's `emails` is invited while their `inviteMe` is on (`emails` and `invite` name other fields; `invite: false` says the app has no toggle). The recipe:

1. Ask for the addresses; never guess them. 2. Set `emails` and `inviteMe` on that person's record (`add-field` a list of strings and a boolean on the people kind first if it lacks them). 3. Make sure the synced kind has a relation to the people (`add-relation` if not) and link the records already there (a run's driver → its event's who). 4. Put `guests: { via: "<relation>" }` on the connection (`set-connection`). 5. Say the default is quiet — no email is sent (`sendUpdates=none` on every write); `notify: true` on `guests` switches on Google's invitations. 6. Never invite anyone without Invite me; the framework refuses to: an attendee matching them is held as an address, never linked, and one matching nobody is kept and sent back as it was. 7. `"max": 20` on `guests` holds an event over it unsent; a field's form takes it as `{ "field": "<field>", "max": 20 }`. 8. Check: `report.guests`, the history line, `guestsOf`.

A record set aside or merged away here keeps its event, and its guests are mailed nothing (`graview-todoist` says what happens when it is brought back, in any connection).

### Then find out whether it worked

```sh
npx graview check --document app.json
```

It refuses a field of the wrong type for the event's part, a start and an end that are not both days or both moments (`connection-when`), a filter it cannot read (`connection-filter`, `connection-color`, `connection-tag`), and guests in a field that holds no addresses or through a relation that reaches no people (`connection-guests-field`, `connection-guests-via`, each offering the `add-field` that fixes it). It warns `connection-remove` when no act removes the kind, so an event deleted in the calendar would stay here. Report what it said.

Then run it in a test with a scripted `fetch` handed to `googleCalendar` from `@graview/core/sync`, as `packages/core/tests/integration/calendar-events-invite-the-people-they-are-about.test.ts` does: the first pass after a projection sends nothing, a field changed on both sides is held, and nobody without Invite me is an attendee. Against Google itself, `node scripts/verify-google-calendar.mjs` (credentials of your own, never in CI) writes its claims to `docs/google-calendar.json`; `--stub` runs the set-aside claims alone against a scripted calendar.

### What the check cannot see

- Whether the calendar is the account's, and whether the refresh token still works: the pass says what Google refused (`report.problem`).
- Whether a person's addresses are theirs. The framework invites only who asked; it cannot tell a typo from an address.
- Whether a repeat Google holds says what the people meant: an exception made there is not a record here, so read one week on both sides.

---

Keep a kind of a Graview app in step with a Google calendar, declared as a connection — an event's summary, start, end, place and notes each in a field, all-day days, a weekly or repeating event, a color or a tag filter, and the people on an event invited by their own address only when they asked — and verify with graview check that the first run sends nothing and nobody is invited who did not ask.

The page: https://graview.dev/docs/skills/graview-google-calendar.html · Every Graview docs page, for a model: https://graview.dev/llms.txt
