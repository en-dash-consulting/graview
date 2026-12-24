---
"@graview/pages": patch
---

A comment sent by Enter keeps the keyboard in the thread. Whatever the send redraws around the field (a thread's first message, the record's page, the places that count what was said), a keyboard that falls to the page's body in the frames after is put back in the field before the frame is painted; a press, or the keyboard moved anywhere else, is left as it is. The `rooms` harness says so by name (`aCommentSentByEnterKeepsTheKeyboard`), on a desk and on a phone, every frame for a second after Enter.

Compatibility: no surface changes.
