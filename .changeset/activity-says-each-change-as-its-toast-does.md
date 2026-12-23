---
"@graview/core": patch
"@graview/primitives": patch
---

Activity says each change the way the notice after it does: one sentence about the record it was to, "Redirect the post: marked done" rather than the act's own order, `Finish "Redirect the post"`, with the record's name in the sentence as the way to it, and View and Undo after it as words, faint until the row is hovered or focused, with no box round them. View shows the app as it was after the change (it was "As it was"), and the name goes to the record as it is now. The record chips under each row are gone, and so are the boxes round "Show each" on the app's own run of changes and round the records an agent's call read, which are named in a line. This holds in the scene's Activity, the inbox and the one menu's Activity alike.

A merge, an archive, a bringing back and a removal are each said by their verb, in Activity and in the notice: "Merged “APT-1” into “APT1”", going to the record that stays, and "Archived “Sandworm”", where the notice had said "APT-1: marked $archived". A batch of acts on several records names each record it took out of the counts and counts the rest ("Merged “APT-1” into “APT1”, removed “Comment Crew” and archived “Sandworm”, and 1 more change"), rather than the words its maker gave the batch. A change part of which is kept from the reader is said by the parts it may see alone, in the notice as in Activity.

Compatibility: additive for a host. `changeStatement` takes a batch as well as a batch's id. A test or script that read a row of Activity by the act's own words, by the batch's intent, by "As it was" or by a record chip (`[data-graview-primitive="chip"]` in a row) reads the sentence, "View" and the record's name (`[data-testid="activity-record"]`, now words in the sentence) instead.
