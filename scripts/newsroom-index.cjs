// Treat a card's headline link as its identity, not any incidental link on the hub.
const cardPattern = /<article\s+class="news-record-card(?:\s[^"]*)?"[^>]*>[\s\S]*?<\/article>/g;
const linkOf = card => card.match(/<h2\b[^>]*>\s*<a\b[^>]*href="([^"]+)"/i)?.[1];
const dateFormat = new Intl.DateTimeFormat("en-GB", {
  timeZone: "Asia/Kolkata", day: "numeric", month: "long", year: "numeric"
});

function updateNewsroom(hub, pages, escape, site) {
  const marker = "<!-- newsroom-native-articles -->";
  const grid = hub.match(/(<div class="news-record-grid">)([\s\S]*?)(<\/div>\s*<\/section>)/);
  if (!grid || !grid[2].includes(marker)) throw new Error("Missing news card grid");
  const existing = new Map();
  for (const [card] of grid[2].matchAll(cardPattern)) {
    const url = linkOf(card);
    if (!url || existing.has(url)) throw new Error("Missing or duplicate news card headline link: " + url);
    existing.set(url, card);
  }
  function newCard(p) {
    const url = escape(new URL(p.url).pathname);
    const title = escape(p.newsTitle || p.title);
    const image = p.image && new URL(p.image, site);
    // Use the article's own cover; never substitute a general-purpose image.
    const picture = image && image.origin === site
      ? `<a class="news-record-image" href="${url}"><img src="${escape(image.pathname + image.search)}" alt="${escape(p.imageAlt || p.newsTitle)}"${p.imageDimensions || ""} loading="lazy" decoding="async"></a>`
      : "";
    return `<article class="news-record-card">${picture}<div class="news-record-body"><div class="news-record-meta"><span>Dispatch</span><time datetime="${escape(p.published)}">${escape(dateFormat.format(new Date(p.published)))}</time></div><h2><a href="${url}">${title}</a></h2><p>${escape(p.description)}</p><a class="record-link" href="${url}">Read the article</a></div></article>`;
  }
  const articleId = url => "article-" + new URL(url, site).pathname.split("/").filter(Boolean).pop();
  const months = new Map();
  const monthFormat = new Intl.DateTimeFormat("en-GB", { timeZone: "Asia/Kolkata", month: "long", year: "numeric" });
  for (const p of pages) {
    const month = monthFormat.format(new Date(p.published));
    if (!months.has(month)) months.set(month, { count: 0, id: articleId(p.url) });
    months.get(month).count++;
  }
  const archiveNav = `<nav class="news-archive-nav" aria-label="Browse published news archive"><p>${pages.length} published articles · newest first</p><ul class="news-archive-months">${[...months].map(([month, group]) => `<li><a href="#${escape(group.id)}">${escape(month)} (${group.count})</a></li>`).join("")}</ul><details><summary>All ${pages.length} article titles</summary><ol>${pages.map(p => `<li><a href="${escape(new URL(p.url).pathname)}">${escape(p.newsTitle || p.title)}</a></li>`).join("")}</ol></details></nav>`;
  const cards = pages.map(p => {
    const url = new URL(p.url).pathname;
    const card = existing.get(url) || newCard(p);
    existing.delete(url);
    return card.replace(/(<article\s+class="[^"]+")/, (_, start) => start + ` id="${escape(articleId(p.url))}"`);
  }).concat([...existing.values()]).map((card, index) => {
    const lead = index === 0 && pages.length > 0;
    return card.replace(/(<article\s+class=")([^"]+)"/, (_, start, classes) =>
      start + classes.split(/\s+/).filter(c => c !== "news-record-card--lead").concat(lead ? ["news-record-card--lead"] : []).join(" ") + '"')
      .replace(/<img\b[^>]*>/gi, img => img.replace(/\s+(?:loading|fetchpriority)\s*=\s*(?:"[^"]*"|'[^']*')/gi, "")
        .replace(/^<img/i, `<img loading="${lead ? "eager" : "lazy"}"${lead ? ' fetchpriority="high"' : ""}`));
  });
  hub = hub.replace(grid[0], archiveNav + "\n      " + grid[1] + "\n        " + marker + "\n        " + cards.join("\n        ") + "\n      " + grid[3]);
  function replaceMarked(name, html) {
    const pattern = new RegExp(`(<!-- ${name}_START -->)[\\s\\S]*?(<!-- ${name}_END -->)`);
    if (!pattern.test(hub)) throw new Error("Missing marker: " + name);
    hub = hub.replace(pattern, (_, start, end) => start + "\n        " + html + "\n        " + end);
  }
  hub = hub.replace('href="#current-records">Read the latest investigation</a>', 'href="#current-records">Browse all published articles</a>')
    .replace('<p class="eyebrow">Latest published records</p>', '<p class="eyebrow">Published news archive</p>');
  const latest = pages[0];
  if (latest) {
    replaceMarked("NEWSROOM_BRIEFING", pages.slice(0, 2).map((p, i) =>
      `<a href="${escape(new URL(p.url).pathname)}"><span>${i ? "Previous report" : "Latest investigation"} &middot; ${escape(dateFormat.format(new Date(p.published)))}</span><strong>${escape(p.newsTitle || p.title)}</strong></a>`).join("\n        "));
    replaceMarked("LEAD_CTA", `<a class="button" href="${escape(new URL(latest.url).pathname)}">Open lead investigation</a>`);
  }
  return hub;
}

// Published previews are kept as hyperlinks to their original publisher/CDN.
// Do not copy unrelated promo art or invent a substitute cover.
function publisherImage(record) {
  if (record.outlet === "Free Press Journal / Magzter") return "";
  try {
    const url = new URL(String(record.remote_image || "").replace(/&amp;/g, "&"));
    if (url.protocol !== "https:" || url.username || url.password || url.origin === "https://thenitishkr.in") return "";
    return url.href;
  } catch { return ""; }
}
function coverageImage(record, escape) {
  const image = publisherImage(record);
  if (!image) return "";
  return `<a class="publisher-preview" href="${escape(record.url)}" target="_blank" rel="noopener noreferrer"><img src="${escape(image)}" alt="${escape(record.outlet + (record.outlet === "PTI" ? " publisher logo" : " publisher article preview"))}" width="640" height="360" loading="lazy" decoding="async" referrerpolicy="no-referrer"></a>`;
}
function updateCoverage(hub, records, escape) {
  const byUrl = new Map(records.map(r => [r.url, r]));
  const seen = new Set();
  hub = hub.replace(/<article class="media-card reveal">[\s\S]*?<\/article>/g, card => {
    const url = card.match(/<h3><a href="([^"]+)"/)?.[1];
    const record = byUrl.get(url);
    if (!record) throw new Error("No publisher metadata for coverage card: " + url);
    seen.add(url);
    const imageLink = /<!-- publisher-preview -->/;
    if (!imageLink.test(card)) throw new Error("Missing media thumbnail slot: " + url);
    return card.replace(imageLink, () => coverageImage(record, escape));
  });
  // Make the remaining reports accessible in HTML even without JavaScript.
  const others = records.filter(r => !seen.has(r.url)).map(r => {
    const url = escape(r.url);
    const archive = r.archive_url && r.archive_url !== r.url ? `<a href="${escape(r.archive_url)}" target="_blank" rel="noopener noreferrer">Archive</a>` : "";
    const when = /^\d{4}-\d{2}-\d{2}$/.test(r.published_date) ? `<div class="media-meta-row"><span class="media-pub-date"><time datetime="${escape(r.published_date)}">${escape(dateFormat.format(new Date(r.published_date + "T00:00:00Z")))}</time></span></div>` : "";
    return `<article class="media-card reveal">${coverageImage(r, escape)}<div class="media-body"><span class="media-outlet">${escape(r.outlet)} | ${escape(r.source_type || "Coverage")}</span>${when}<h3><a href="${url}" target="_blank" rel="noopener noreferrer">${escape(r.headline)}</a></h3><p>${escape(r.summary)}</p><p class="media-verified">Link last verified: ${escape(r.last_verified)}</p><div class="media-actions"><a href="${url}" target="_blank" rel="noopener noreferrer">Source</a>${archive}</div></div></article>`;
  });
  const grid = /(<div class="media-coverage-grid"[^>]*>|<div class="media-coverage-grid [^"]*"[^>]*>)([\s\S]*?)(<\/div>\s*<\/section>)/;
  if (!grid.test(hub)) throw new Error("Missing press coverage grid");
  return hub.replace(grid, (_, start, body, end) => start + body + "\n" + others.join("\n") + "\n" + end);
}
module.exports = { updateNewsroom, updateCoverage, publisherImage };
