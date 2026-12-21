// THE SITE: the public page a visitor reads, drawn from the records.
//
// Every word on it is a record. The headline, the about and the contact
// line are blocks of copy the owner changes from the desk (/desk); each
// home is a listing, its price, its rooms and whether it is still on the
// market. Nothing here is written into the page itself, so the desk, Find
// and an agent read what a visitor reads.
//
// It paints its own ground and type: a visitor's page carries no theme
// stylesheet (pages.site), so the design is the only one there.
//
// manifest: {
//   name: "site", attach: "home", cardinality: "many", bleed: "full",
//   reads: { kinds: ["copy", "listing"] }
// }

graview.style(`
.st{--paper:#f6f2ea;--ink:#1d2320;--muted:#56605b;--accent:#2f5d50;--line:#d9d2c3;
  background:var(--paper);color:var(--ink);font-family:"Helvetica Neue",Arial,sans-serif;min-height:100vh;box-sizing:border-box}
.st *{box-sizing:border-box}
.st-wrap{max-width:1080px;margin:0 auto;padding:0 24px}
.st-top{display:flex;justify-content:space-between;align-items:baseline;padding:28px 0 0;font-size:.95rem;letter-spacing:.08em;text-transform:uppercase;color:var(--muted)}
.st-hero{padding:72px 0 56px;border-bottom:1px solid var(--line)}
.st h1{font-family:Georgia,"Times New Roman",serif;font-weight:400;font-size:clamp(2.2rem,5.5vw,4rem);line-height:1.05;margin:0 0 20px;max-width:16ch}
.st-lede{font-size:1.15rem;line-height:1.55;max-width:56ch;color:var(--muted);margin:0}
.st h2{font-family:Georgia,"Times New Roman",serif;font-weight:400;font-size:1.8rem;margin:0 0 20px}
.st-sec{padding:48px 0;border-bottom:1px solid var(--line)}
.st-grid{list-style:none;margin:0;padding:0;display:grid;gap:20px;grid-template-columns:repeat(auto-fill,minmax(260px,1fr))}
.st-home{background:#fffdf8;border:1px solid var(--line);border-radius:6px;padding:20px;display:grid;gap:8px}
.st-home h3{margin:0;font-size:1.1rem;font-weight:600}
.st-price{font-family:Georgia,"Times New Roman",serif;font-size:1.5rem}
.st-facts{color:var(--muted);font-size:.95rem;margin:0}
.st-tag{justify-self:start;font-size:.8rem;font-weight:700;letter-spacing:.06em;text-transform:uppercase;padding:3px 8px;border-radius:3px;background:var(--accent);color:#fff}
.st-tag.sold{background:var(--ink)}
.st-home p{margin:0;line-height:1.5}
.st-body{font-size:1.05rem;line-height:1.6;max-width:60ch;margin:0;white-space:pre-line}
.st-foot{padding:40px 0 64px;color:var(--muted)}
`);

const money = (value) =>
  typeof value === "number" ? value.toLocaleString("en-US", { style: "currency", currency: "USD", maximumFractionDigits: 0 }) : "Price on request";
const STATUS = { available: "For sale", "under-offer": "Under offer", sold: "Sold" };
const ORDER = { available: 0, "under-offer": 1, sold: 2 };

function draw(props) {
  const nodes = props.nodes || [];
  const copy = (name) => nodes.find((node) => node.kind === "copy" && String(node.name).toLowerCase() === name) || {};
  const hero = copy("hero");
  const about = copy("about");
  const contact = copy("contact");
  const homes = nodes
    .filter((node) => node.kind === "listing")
    .sort((a, b) => (ORDER[a.status] ?? 3) - (ORDER[b.status] ?? 3) || String(a.name).localeCompare(String(b.name)));
  const card = (home) => graview.html`<li class="st-home">
      <span class="st-tag${home.status === "sold" ? " sold" : ""}">${STATUS[home.status] || "For sale"}</span>
      <h3>${home.name}</h3>
      <div class="st-price">${money(home.price)}</div>
      <p class="st-facts">${[home.neighborhood, home.beds ? `${home.beds} bed` : "", home.baths ? `${home.baths} bath` : ""].filter(Boolean).join(" · ")}</p>
      ${home.summary ? graview.html`<p>${home.summary}</p>` : ""}
    </li>`;
  graview.render(graview.html`<div class="st">
    <div class="st-wrap">
      <div class="st-top"><span>${copy("masthead").heading || ""}</span><span>${contact.heading || ""}</span></div>
      <section class="st-hero">
        <h1>${hero.heading || "Homes by the harbor"}</h1>
        <p class="st-lede">${hero.body || ""}</p>
      </section>
      <section class="st-sec">
        <h2>${copy("homes").heading || "Homes"}</h2>
        ${homes.length > 0 ? graview.html`<ul class="st-grid">${homes.map(card)}</ul>` : graview.html`<p class="st-body">New homes are on their way.</p>`}
      </section>
      <section class="st-sec">
        <h2>${about.heading || "About"}</h2>
        <p class="st-body">${about.body || ""}</p>
      </section>
      <footer class="st-foot">
        <p class="st-body">${contact.body || ""}</p>
      </footer>
    </div>
  </div>`);
}

graview.onProps(draw);
