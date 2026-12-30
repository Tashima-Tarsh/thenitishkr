import fs from "node:fs";
import path from "node:path";

const output = path.resolve(process.argv[2] || "dist");
const newsDir = path.join(output, "news");

const STOPWORDS = new Set([
  "the", "and", "for", "that", "this", "with", "from", "into", "over", "after",
  "before", "when", "what", "who", "how", "why", "your", "their", "about", "india",
  "indias", "indian", "thenitishkr", "nitish", "kumar", "analysis", "essay", "record",
  "article", "news", "read", "more", "will", "have", "has", "been", "being", "than",
  "its", "are", "was", "were", "not", "but", "can", "still", "must", "only", "also",
]);

const PILLARS = [
  {
    url: "/digital-arrest-data-harm/",
    label: "Digital Arrest Scam in India: What to Do",
    keywords: ["cyber", "breach", "leak", "scam", "arrest", "cert", "dpdp", "data", "loan", "adtech", "telegram", "surveillance", "stolen", "biometric", "meity"],
  },
  {
    url: "/disha/",
    label: "DISHA 6.6 Architecture & Methodology",
    keywords: ["disha", "architecture", "evidence", "verification", "claim", "record", "vivatech", "ghost", "intelligence", "audit"],
  },
  {
    url: "/article-12/",
    label: "Article 12 Constitutional Accountability",
    keywords: ["article", "constitution", "constitutional", "supreme", "court", "accountability", "state", "citizen", "power", "governance", "grievance", "cpgrams", "pmo", "rti"],
  },
  {
    url: "/digital-constitutional-personhood/",
    label: "Digital Constitutional Personhood Framework",
    keywords: ["dignity", "personhood", "sovereignty", "privacy", "identity", "rights", "trust", "digital", "republic"],
  },
  {
    url: "/digital-constitutional-personhood/model-bill-2026/",
    label: "Model Bill 2026: Digital Constitutional Personhood",
    keywords: ["bill", "law", "legal", "constitution", "constitutional", "dpdp", "sovereignty", "rights", "parliament", "policy"],
  },
  {
    url: "/news/the-silent-citizen-price-tag-patronage/#source-index",
    label: "2016–2026 India Data Breach Chronology (49 Sources)",
    keywords: ["breach", "leak", "data", "cyber", "aadhaar", "icmr", "cowin", "patronage", "pegasus", "loan", "cert", "meity"],
  },
];

function escHtml(str) {
  return String(str || "")
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;");
}

function decodeHtml(str) {
  return String(str || "")
    .replace(/&amp;/g, "&")
    .replace(/&lt;/g, "<")
    .replace(/&gt;/g, ">")
    .replace(/&quot;/g, '"')
    .replace(/&#39;/g, "'");
}

function tokenize(text) {
  return new Set(
    String(text || "")
      .toLowerCase()
      .replace(/[^a-z0-9\s]+/g, " ")
      .split(/\s+/)
      .filter((w) => w.length > 3 && !STOPWORDS.has(w))
  );
}

function overlap(a, b) {
  let hits = 0;
  for (const tok of a) if (b.has(tok)) hits++;
  return hits;
}

if (!fs.existsSync(newsDir)) {
  console.log("No dist/news directory; skipping internal link graph build.");
  process.exit(0);
}

const entries = [];
for (const d of fs.readdirSync(newsDir, { withFileTypes: true }).sort((a, b) => a.name.localeCompare(b.name))) {
  if (!d.isDirectory()) continue;
  const htmlPath = path.join(newsDir, d.name, "index.html");
  if (!fs.existsSync(htmlPath)) continue;
  const html = fs.readFileSync(htmlPath, "utf8");
  if (/<meta[^>]*name=["']robots["'][^>]*noindex/i.test(html)) continue;
  if (html.includes('data-related-links="true"')) continue;

  const h1Match = html.match(/<h1[^>]*>([\s\S]*?)<\/h1>/i);
  const titleMatch = html.match(/<title[^>]*>([\s\S]*?)<\/title>/i);
  const descMatch = html.match(/<meta\s+name=["']description["']\s+content=["']([^"']*)["']/i);
  const rawTitle = decodeHtml((h1Match?.[1] || titleMatch?.[1] || d.name).replace(/<[^>]+>/g, "").replace(/\s+/g, " ").trim());
  const desc = decodeHtml(descMatch?.[1] || "");
  entries.push({
    slug: d.name,
    url: `/news/${d.name}/`,
    htmlPath,
    html,
    title: rawTitle,
    tokens: tokenize(`${d.name.replace(/-/g, " ")} ${rawTitle} ${desc}`),
  });
}

// Compute inbound-balanced related links (top semantic overlap + deterministic ring guarantee)
const inboundCount = new Map(entries.map((e) => [e.slug, 0]));
const selections = new Map();

for (let i = 0; i < entries.length; i++) {
  const cur = entries[i];
  const scored = entries
    .filter((other) => other.slug !== cur.slug)
    .map((other) => ({
      other,
      score: overlap(cur.tokens, other.tokens),
      inbound: inboundCount.get(other.slug) || 0,
    }))
    .sort((a, b) => b.score - a.score || a.inbound - b.inbound || a.other.slug.localeCompare(b.other.slug));

  const picked = [];
  const used = new Set();

  // Always include 2 deterministic ring neighbors to guarantee >=2 inbound links per article
  for (const offset of [1, 2]) {
    const nb = entries[(i + offset) % entries.length];
    if (nb.slug !== cur.slug && !used.has(nb.slug)) {
      picked.push(nb);
      used.add(nb.slug);
    }
  }
  // Add up to 2 strongest topical matches not yet picked
  for (const s of scored) {
    if (picked.length >= 4) break;
    if (!used.has(s.other.slug)) {
      picked.push(s.other);
      used.add(s.other.slug);
    }
  }

  for (const p of picked) {
    inboundCount.set(p.slug, (inboundCount.get(p.slug) || 0) + 1);
  }
  selections.set(cur.slug, picked);
}

let updated = 0;
for (const cur of entries) {
  const picked = selections.get(cur.slug) || [];
  const pillarHits = PILLARS
    .map((pl) => ({ pl, score: overlap(cur.tokens, new Set(pl.keywords)) }))
    .sort((a, b) => b.score - a.score)
    .slice(0, 2)
    .map((x) => x.pl);

  const listItems = picked
    .map((p) => `          <li><a href="${escHtml(p.url)}">${escHtml(p.title)}</a></li>`)
    .join("\n");
  const pillarItems = pillarHits
    .map((pl) => `          <li><a href="${escHtml(pl.url)}">${escHtml(pl.label)}</a></li>`)
    .join("\n");

  const block = `
      <aside class="related-research-links" data-related-links="true" aria-label="Related dispatches and research hubs" style="margin-top:32px;padding:20px 22px;border:1px solid #d7dfe8;border-radius:10px;background:#f8fafc;">
        <h2 style="font-size:1.05rem;margin:0 0 10px;color:#121821;">Related Dispatches &amp; Research Hubs</h2>
        <ul style="margin:0 0 10px;padding-left:20px;line-height:1.65;">
${listItems}
        </ul>
        <p style="font-size:0.85rem;font-weight:700;text-transform:uppercase;letter-spacing:0.04em;color:#4a5568;margin:12px 0 6px;">Core Frameworks &amp; Reference Hubs</p>
        <ul style="margin:0;padding-left:20px;line-height:1.65;">
${pillarItems}
        </ul>
      </aside>`;

  let nextHtml = cur.html;
  if (/<\/article>/i.test(nextHtml)) {
    const idx = nextHtml.lastIndexOf("</article>");
    nextHtml = nextHtml.slice(0, idx) + block + "\n    " + nextHtml.slice(idx);
  } else if (/<\/main>/i.test(nextHtml)) {
    const idx = nextHtml.lastIndexOf("</main>");
    nextHtml = nextHtml.slice(0, idx) + block + "\n  " + nextHtml.slice(idx);
  } else {
    continue;
  }

  fs.writeFileSync(cur.htmlPath, nextHtml, "utf8");
  updated++;
}

const minInbound = Math.min(...inboundCount.values());
console.log(`Built contextual internal links across ${updated} /news/ dispatches (min sibling inbound links: ${minInbound}).`);
