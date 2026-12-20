# A public app is found by search and AI

An app its host serves to people signed out can be found by search engines,
answer engines and AI assistants. Everything they are told is read as the
seat a signed-out visitor is served — its sights, its hidden fields, and in
an app that publishes only the last publish — so a record or a field a
visitor may not see is in none of it. Serving the app is `graview-ship` and
`examples/serve.md`; who sees what is `graview-sight`.

## Do this

1. **Say how, in one key.** Absent, a public app is found with defaults.

   ```ts
   findable: {
     title: "Lions under-tens",              // a search result's name; else the brand's, else the app's
     description: "Saturday games and what parents ask.", // else purpose.for
     ai: false,                              // AI crawlers kept out, no llms.txt or Markdown
     hide: { kinds: ["note"], places: ["the-week"], records: ["game:called-off"] },
     kinds: {
       game: { is: "event", fields: { startDate: "kickoff", location: "pitch" } },
       question: { is: "faq", fields: { answer: "answer" } },
     },
   }
   ```

   `findable: false` turns it off: every page says `noindex`, no sitemap,
   no structured data, no `llms.txt`. A hidden kind, place or record is
   still opened by a visitor who may; it is left out of the sitemap and
   `llms.txt`, and its page says `noindex`.

2. **What each kind is.** `is` is one of `event`, `place`, `product`,
   `article`, `person` and `faq`; `fields` names the field that fills each
   property (`startDate`, `endDate`, `location`, `organizer` for an event;
   `address`, `geo`, `telephone`, `openingHours` for a place; `price`,
   `sku`, `brand` for a product; `datePublished`, `author`, `articleBody`
   for an article; `jobTitle`, `email`, `telephone`, `worksFor` for a
   person; `answer` for a question), and `name`, `description` and
   `image` for any. A property left out is guessed — the kind's date, a
   place field, its first picture, a field named for it — never a phone
   or an email, which only a declaration fills. A relation fills
   `location`, `organizer`, `author`, `worksFor` and `brand` with the name
   of the record it reaches. A kind that says no type is a web page with
   its name, its describe line and its picture.

3. **What a host serves.** `@graview/pages/found` (no React, Node or a
   Worker): `answerFound(store, app, path, { site, public?, seat?, files?, pages? })`
   answers `/robots.txt`, `/sitemap.xml`, `/llms.txt`, a page's Markdown
   (`/games/game-1.md`, the home's `/index.md`) and, with `pages: true`, a
   page's plain HTML at its address, as `{ status, type, body, headers }`;
   undefined for anything else. `foundHead(store, app, address, options)`
   is a page's head alone — `html` to write after a host's own `<title>`,
   with `title`, `index` and `jsonLd`. `site` is the absolute address the
   app is at (`https://example.com/a/lions`); `public` defaults to whether
   the app's own policy shows the signed-out seat (`SIGNED_OUT`, or the
   `seat` a host serves visitors as) any record — an app with no policy is
   not public. `graview serve` answers them all (`--site` names the
   address; unsaid, the one it listens on), whatever seat a request's
   headers name. A page a visitor may not open is left to the host.

## Then find out whether it worked

`graview check` says a malformed `findable` (`findable-shape`; one that
reaches a host is read as off), and names a kind, place, property or field
it names that the app has not got (`findable-kind`, `findable-place`,
`findable-property`, `findable-field`), and warns of a question with no
answer (`findable-answer`) and a title or description longer than a
result shows (`findable-long`). Then fetch the sitemap and open every
address in it as a visitor, and grep every output for a value you keep
from visitors: it must be in none.
