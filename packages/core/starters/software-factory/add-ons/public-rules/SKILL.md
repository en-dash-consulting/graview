---
name: factory-public-sync
description: Before anything in this Software Factory app goes to a public page — release notes, a roadmap, a changelog — read the active public rules in order and do what they say: bring it over, keep it private, redact it, or ask a person.
---

# What may go public

This app has a `rule` kind (shown as "public rules"): one record per rule for
what may leave it. Every sync, by an agent or a person, reads the **active**
rules in **order** (lower first) and applies each one that matches the
record's kind (`appliesTo`, or `any`).

## Do this

1. **Read the rules.** The active ones, sorted by `order`. A job that syncs
   names the rules it follows (`follows-rules`), so its runs read the same ones.
2. **For each record you would publish**, take the matching rules:
   - **keep-private** or **ask-a-person** wins over **bring-over**. Ask a
     person means hold it and say so in the run's notes; never guess.
   - **redact** means bring it over with what the rule names taken out.
   - **bring-over** means it may go as it stands.
   - No rule matches: keep it private and say so.
3. **Write the public text in plain words.** Never put a security fault's
   mechanism in public text; say "security and reliability fixes".
4. **Add a rule** (`add-rule`) the first time you hold something back for a
   reason that will come up again, and `retire-rule` one that no longer holds.

## Check

- `graview check` passes after adding the add-on.
- Every record that went public matched a bring-over or redact rule; every
  one held back is named in the run's notes with the rule that held it.
