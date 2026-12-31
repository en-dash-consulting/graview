# What of the app's past a seat is served

A member is served the app's past as its sight shows it: the values a
record held before, who made each change, and a record since removed as
its sight would have shown it as it last stood. A seat that came by the
app's link (the seat signed-out visitors share, `Principal.shared`, or a
person signed in who is not a member, `Principal.linkVisitor`) is served
the app as it is now: every change in its place, saying only what the app
says now, by nobody's account but its own. It looks back over no moment
(`pastOf` refuses it), and a record since removed is never its to read.

The host says otherwise for one seat with `Principal.seesPast`:

```ts
// The owner chose to show visitors the app's history.
const visitor: Principal = { kind: "human", id: "anonymous", shared: true, visitorKey, roles: ["guest"], seesPast: true };
// A member served the present alone.
const kiosk: Principal = { kind: "human", id: "acct-hall", roles: ["member"], seesPast: false };
```

- **`true`** serves a seat that came by the link the past as a member's
  sight would show it. A record since removed is still none of its.
- **`false`** serves any seat the present alone.
- **Viewing as another seat** (`boundBy`) is served the past only where
  every seat it is judged as is: an owner viewing the app as a visitor is
  served what that visitor is.
- `servesPast(principal)` (`@graview/core/seat`) says which a seat is.

Who made a change is named apart to a seat served the present alone (a
waiting suggestion's author, a vote's). A host keeps those names across a
restart by handing the store a key of its own for the app,
`StoreOptions.authorsApartKey`, kept with the app and served to nobody;
`openStore` (`@graview/ship`) passes the app's own secret. Unsaid, the
store draws a key as it opens, and the names change when it opens again.

Taking back a change of its own that somebody changed since is refused in
fixed sentences that say nothing of the later change.

A store a host opens itself, not through `@graview/ship`, imports
`@graview/core/serving` once (`import "@graview/core/serving";`). Without
it, serving a seat that sees the app only as it is now, or a log holding
records kept as Busy, throws `ServingPartNotLoaded` rather than serving it.
