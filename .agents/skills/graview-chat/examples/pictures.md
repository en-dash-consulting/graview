# Pictures in a message

A comment, a room's message or a request to the owners may carry pictures:
a screenshot pasted into the composer, a photo dropped on it, or one picked
with its picture button. Each goes to the host's upload exactly as a
record's picture field does, waits small above the field (× takes it off),
and is posted with the words, or alone. The thread shows it small and opens
it full size.

## What the host gives

The same `files` a record's picture field uses (`HostFiles`), handed to
`mount`, `<Embed>`, `GraviewProvider`, the Shell or `PagesApp`:

```ts
files: filesAt("/graview/files", { maxBytes: 10_000_000, kinds: ["image/*"] })
```

`upload(blob, name)` stores the bytes and answers the `FileValue` the
message keeps (`href`, a path on the host, `name`, `type`, `bytes`). A host
that takes no pictures (no `files`, `maxBytes: 0`, or no `image/*` among
its kinds) is offered no picture button, and a paste stays in the field.

The host decides which stored pictures a seat may attach, with
`mayAttach` where it opens the store (`StoreOptions.mayAttach`, or
`createStoreHandler`'s `mayAttach` on a server):

```ts
mayAttach: (href, seat) => myFiles.uploadedBy(href) === seat?.id && myFiles.appOf(href) === appId
```

`post-message` and `keep-ai-turn` ask it of each picture, with the seat
acting; anything it does not answer `true` is refused. Unsaid, a store
takes only a picture this page's own upload answered this session
(`uploadedHere`, kept by the composer through `rememberUpload`), so a
server's store takes none until its host answers. Answer from what you
stored: the seat that uploaded each file, and the app it was uploaded in.

The host serves a picture's bytes only to a seat that may read a message
of this app that holds it now, the same rule as a record's picture: the
message's sight decides. Removing the message takes
`pictures` off it, but undo puts them back and another record may hold the
same file: the host lets the bytes go only once no record holds them and
no change that could bring one back is kept.

## Who may attach

Anybody who joined the app, wherever they may post. A visitor only where
the owner allowed it, said where the host opens the store:

```ts
talk: { visitors: "limited", visitorPictures: true }
```

Unsaid, a visitor's picture is refused ("Visitors may not add pictures
here.") and their composer shows no picture button
(`mayAttachPictures(principal, talkOfSchema(schema))` from
`@graview/core/rooms`).

## What an agent does

- **Reads them:** `get_node` returns a message's `pictures`
  (each `href`, `name`, `type`, `caption`), and `list_conversations`
  returns the pictures in a conversation with the AI. The agent opens an
  `href` where the host serves files, as whoever it acts for.
- **Attaches one:** `post-message` with `pictures: [FileValue, …]`, up to
  `MOST_PICTURES` (10), `body` optional. `edit-message` with `pictures`
  keeps or takes off what the message carries and never adds one.
- **Keeps what a person showed the AI:** `keep-ai-turn` with `askPictures`.

## Then find out whether it worked

1. Paste a screenshot into a comment. It shows small, and opens full size.
2. Open the thread as a seat that may not read the record: no message and
   no `href` in what that seat is served (`store.seenBy(principal)`).
3. Remove the message: the thread says it was removed, and the message no
   longer holds `pictures`.
4. As a visitor with `visitorPictures` unsaid, a post with a picture is
   refused.
