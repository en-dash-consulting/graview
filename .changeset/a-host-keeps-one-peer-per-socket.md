---
"@graview/ship": patch
"@graview/skills": patch
---

`LivePeer`, `receive` and `publish` say that a host keeps one peer object per socket for the socket's whole life. Since 0.3.2 the protocol remembers what each page holds by that object, so a host that built a fresh peer for each publish sent every viewer whose sight follows another record, or reads the clock, its whole state again on every write. After hibernation a host rebuilds the peer once from what the socket's attachment kept and keeps it: its first publish then sends that page a whole `welcome` once, and ops after. The graview-ship skill says the same.

Compatibility: no surface changes; the wire, ops and stored formats are unchanged. What Graview Cloud does: keeps one `LivePeer` per socket in its room, rebuilt once from the attachment after it wakes, and hands that object to every `receive` and `publish`.
