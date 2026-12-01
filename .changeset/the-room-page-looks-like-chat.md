---
"@graview/pages": patch
---

A room reads as a conversation, not a form (Graview HQ feature:f-room-page-looks-like-chat). Every app's default room page, a record's comments and the Conversations place are drawn as a chat, in the app's own tokens, light and dark:

- A room's page fills the screen under the bar: its title and what it is for at the top, what was said below with the newest at the bottom, kept in sight as it arrives, and the composer on the bottom edge. A reader who scrolled back is not moved; "1 new message" brings them down. On a phone the composer stands above the level control, and above the keyboard while one is up.
- The composer is one line that grows with its text to a cap and then scrolls, Send an icon at its end; Enter sends and Shift+Enter starts a new line, as before.
- A run of messages from one person within five minutes stands under one picture and name; the picture is the one on the person's record where its kind keeps one, else their initials on the app's tint, and the reader's own is filled with the accent and named "You". A day is said once where it changes: "Today", "Yesterday", the weekday this week, else the date, in the app's locale.
- Reply, Edit, Remove and Copy text are out of sight until a message is pointed at, reached by the keyboard, tapped or held: Reply and "⋯" stand over its corner, and "⋯" opens a menu the arrow keys move in and Escape closes. A message whose menu took the keyboard gives it back to the message, never to the page's body.
- A mention of the reader is marked as theirs and the message tinted; a mention of anybody else is the accent, as before.
- Replies still fold under the message they answer ("2 replies · 1 new"), opened in place at a desk and in a sheet from the foot on a phone.
- An empty room says so in one line ("No messages yet. Say the first thing in Household.") and, at a desk, the keyboard waits in the field.
- A record's comments take the same look and stay compact under the page; the Conversations place shows the last speaker's picture beside each row.
- Sending a message no longer floats "Take back" over the field: a message is removed from its own menu, and ⌘Z still takes the send back.

Held by unit tests (`a-room-reads-as-a-conversation`, `a-reply-folds-under-the-message-it-answers`) and the rooms harness's new claims `newestAtTheBottomAndPinned`, `theComposerStaysAtTheBottomAndGrows`, `messagesGroupByPerson`, `theMessageMenuIsQuietUntilAsked`, `aMentionOfMeStandsOut` and `onAPhoneTheComposerSitsAboveTheKeyboard`; `editAndRemoveOwn`, `keyboardOnly` and `aPhone` now reach Edit and Remove through the menu and close a phone's sheet. An app that styled the room page by its old structure reads it again: the message's `data-testid`s stay, Edit and Remove are rendered only while the menu is open, and a message says it may be edited or removed by `data-editable` and `data-removable`.

Compatibility: ops and primitives, stored formats, the wire, the declaration and check finding codes, and derived tool names and input schemas — unchanged. What Graview Cloud does: nothing; its rooms take the new look as they are.
