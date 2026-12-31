#!/usr/bin/env node
/* Static publishing engine for thenitishkr.in: sitemap, RSS feed, news sitemap, and IndexNow payloads. */
const fs = require("fs");
const path = require("path");
const { execFileSync } = require("child_process");
const { isRecentPublication } = require("./publication-dates.cjs");
const { updateNewsroom, updateCoverage } = require("./newsroom-index.cjs");
const SITE = "https://thenitishkr.in";
const INDEXNOW_KEY = "e927842198f34a79921fdd3bf7239093";
function releaseTime() {
  try {
    const message = execFileSync("git", ["log", "-1", "--format=%B"], {
      encoding: "utf8",
      stdio: ["ignore", "pipe", "ignore"]
    });
    const marker = message.match(/\[release-time:([^\]]+)\]/i)?.[1];
    if (marker && !Number.isNaN(Date.parse(marker))) return new Date(marker);
  } catch {}
  return new Date();
}
const buildTime = releaseTime();
const discoveryTime = new Date();
const now = buildTime.toISOString();
function read(file) { return fs.readFileSync(file, "utf8"); }
function escapeXml(value) { return String(value || "").replace(/[<>&"']/g, c => ({"<":"&lt;",">":"&gt;","&":"&amp;","\"":"&quot;","'":"&apos;"}[c])); }
function canonicalFor(file) {
  if (file === "index.html") return `${SITE}/`;
  if (file.endsWith("/index.html")) return `${SITE}/${file.replace(/\/index\.html$/, "")}/`;
  return `${SITE}/${file.replace(/\.html$/, "")}`;
}
// Decode HTML input once before serializing it as JSON or escaping it for XML.
function fromHtml(value) {
  const named = { amp: "&", quot: '"', apos: "'", lt: "<", gt: ">", nbsp: " ", ndash: "–", mdash: "—", rsquo: "’" };
  return value.replace(/&(\w+|#\d+|#x[\da-f]+);/gi, (raw, key) => {
    if (!key.startsWith("#")) return Object.hasOwn(named, key) ? named[key] : raw;
    const cp = /^#x/i.test(key) ? parseInt(key.slice(2), 16) : Number(key.slice(1));
    return Number.isInteger(cp) && cp >= 32 && cp <= 0x10ffff &&
      !(cp >= 0xd800 && cp <= 0xdfff) && cp !== 0xfffe && cp !== 0xffff
      ? String.fromCodePoint(cp) : raw;
  });
}
function titleOf(html, fallback) {
  const og = metaContent(html, "property", "og:title");
  const title = html.match(/<title>([^<]+)<\/title>/i);
  return og || (title && fromHtml(title[1]).replace(/\s*\|\s*thenitishkr.*$/i, "")) || fallback;
}
function descriptionOf(html) {
  return metaContent(html, "name", "description");
}
function metaContent(html, attr, value) {
  const tag = html.match(new RegExp(`<meta\\s+[^>]*\\b${attr}=["']${value}["'][^>]*>`, "i"))?.[0] || "";
  return fromHtml(tag.match(/\bcontent=(["'])(.*?)\1/i)?.[2] || "");
}
function findHtmlPages(dir = ".") {
  return fs.readdirSync(dir, { withFileTypes: true }).flatMap(entry => {
    if (entry.name.startsWith(".") || ["node_modules", "assets", "audit", "dist", "preview-news-desk", "scripts"].includes(entry.name)) return [];
    const next = path.join(dir, entry.name);
    if (entry.isDirectory()) return findHtmlPages(next);
    if (!entry.isFile() || !entry.name.endsWith(".html")) return [];
    return [next.replace(/\\/g, "/").replace(/^\.\//, "")];
  });
}
function datePublishedOf(html) {
  return html.match(/"datePublished"\s*:\s*"([^"]+)"/i)?.[1] || "";
}
function dateModifiedOf(html) {
  return html.match(/"dateModified"\s*:\s*"([^"]+)"/i)?.[1]
    || html.match(/<meta\s+property=["']article:modified_time["']\s+content=["']([^"']+)["']/i)?.[1]
    || "";
}
function newsHeadlineOf(html, fallback) {
  const heading = html.match(/<h1\b[^>]*>([\s\S]*?)<\/h1>/i)?.[1] || "";
  return fromHtml(heading.replace(/<[^>]+>/g, " ")).replace(/\s+/g, " ").trim()
    || html.match(/"headline"\s*:\s*"([^"]+)"/i)?.[1]
    || fallback;
}
const headers = fs.existsSync("_headers") ? read("_headers") : "";
const noindexRoutes = headers
  .split(/\r?\n(?=\/)/)
  .filter(block => /X-Robots-Tag:\s*noindex/i.test(block))
  .map(block => block.trim().split(/\r?\n/, 1)[0]);
function isIndexable(file, html) {
  if (/<meta\s+name=["']robots["']\s+content=["'][^"']*noindex/i.test(html)) return false;
  if (file === "index.html") return true;
  const route = `/${file.replace(/\/index\.html$/, "")}/*`;
  return !noindexRoutes.includes(route);
}
function modifiedFor(file) {
  try {
    return execFileSync("git", ["log", "-1", "--follow", "--diff-filter=AM", "--format=%cI", "--", path.join("site", file)], {
      cwd: path.resolve(__dirname, ".."),
      encoding: "utf8",
      stdio: ["ignore", "pipe", "ignore"]
    }).trim() || fs.statSync(file).mtime.toISOString();
  } catch {
    return fs.statSync(file).mtime.toISOString();
  }
}
const pages = findHtmlPages().map(file => {
  const html = read(file);
  const modified = modifiedFor(file);
  const observed = dateModifiedOf(html);
  const archiveDate = html.includes('name="article-source-sha256"') && Number.isFinite(Date.parse(observed)) ? new Date(observed).toISOString() : null;
  return {
    file,
    url: canonicalFor(file),
    title: titleOf(html, file.replace(/\.html$/, "")),
    newsTitle: newsHeadlineOf(html, titleOf(html, file.replace(/\.html$/, ""))),
    description: descriptionOf(html),
    published: datePublishedOf(html),
    language: html.match(/<html\b[^>]*\blang=["']([a-z]{2,3})(?:-[^"']+)?["']/i)?.[1] || "en",
    placeholder: /<h1\b[^>]*>\s*Coming Soon\s*<\/h1>/i.test(html),
    image: metaContent(html, "property", "og:image"),
    imageAlt: metaContent(html, "property", "og:image:alt"),
    imageDimensions: (() => {
      const image = metaContent(html, "property", "og:image");
      const imagePath = image && new URL(image, SITE).pathname;
      const matching = [...html.matchAll(/<img\b[^>]*>/gi)].map(m => m[0]).find(tag => {
        const src = fromHtml(tag.match(/\bsrc=(["'])(.*?)\1/i)?.[2] || "");
        try { return src && new URL(src, SITE).pathname === imagePath; } catch { return false; }
      });
      const width = metaContent(html, "property", "og:image:width") || matching?.match(/\bwidth=["'](\d+)["']/i)?.[1];
      const height = metaContent(html, "property", "og:image:height") || matching?.match(/\bheight=["'](\d+)["']/i)?.[1];
      return /^\d{1,5}$/.test(width) && /^\d{1,5}$/.test(height) && +width > 0 && +height > 0 ? ` width="${width}" height="${height}"` : "";
    })(),
    modifiedArticle: dateModifiedOf(html),
    indexable: isIndexable(file, html),
    modified,
    modifiedDate: archiveDate || modified.slice(0, 10),
    newsEligible: (() => {
      const pathName = file.replace(/\\/g, "/").replace(/(?:index)?\.html$/, "").replace(/\/$/, "");
      return pathName.startsWith("news/") && /"@type"\s*:\s*(?:"(?:Analysis|Opinion)?NewsArticle"|\[[^\]]*"(?:Analysis|Opinion)?NewsArticle")/i.test(html);
    })()
  };
}).sort((a,b) => a.url.localeCompare(b.url));
const indexedDocs = [
  "assets/docs/cert-in-reply-to-shri-nitish-kumar-2026-07-06.pdf",
  "assets/docs/cert-in-letter-to-meity-regarding-shri-nitish-kumar.pdf",
  "assets/docs/letter-reply-2026.pdf",
].filter(file => fs.existsSync(file)).map(file => ({
  file,
  url: `${SITE}/${file.replace(/\\/g, "/").split("/").map((part) => encodeURIComponent(part)).join("/")}`,
  modifiedDate: modifiedFor(file).slice(0, 10),
}));
const docs = fs.existsSync("assets/docs") ? fs.readdirSync("assets/docs").filter(f => /\.pdf$/i.test(f)) : [];
const sitemapUrls = [
  ...pages.filter(p => p.indexable).map(p => `  <url><loc>${escapeXml(p.url)}</loc><lastmod>${p.modifiedDate}</lastmod><changefreq>weekly</changefreq><priority>${p.file === "index.html" ? "1.0" : "0.8"}</priority></url>`),
  ...indexedDocs.map(doc => `  <url><loc>${escapeXml(doc.url)}</loc><lastmod>${doc.modifiedDate}</lastmod><changefreq>monthly</changefreq><priority>0.7</priority></url>`),
];
fs.writeFileSync("sitemap.xml", `<?xml version="1.0" encoding="UTF-8"?>\n<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">\n${sitemapUrls.join("\n")}\n</urlset>\n`);
function absoluteImageUrl(src) {
  const clean = src.split(/[?#]/, 1)[0];
  if (!clean || clean.startsWith("data:")) return "";
  if (/^https?:\/\//i.test(clean)) return clean;
  if (clean.startsWith("/")) return `${SITE}${clean}`;
  return "";
}

function buildImageSitemap(pages) {
  const imagePages = pages.map((page) => {
    const file = page.file;
    if (!fs.existsSync(file)) return null;
    const html = read(file);
    const images = [...html.matchAll(/<img\b[^>]*\bsrc=["']([^"']+)["'][^>]*>/gi)]
      .map((match) => ({
        loc: absoluteImageUrl(match[1]),
      }))
      .filter((image) => image.loc && !image.loc.includes("/assets/icons/"))
      .filter((image, index, list) => list.findIndex((item) => item.loc === image.loc) === index);
    if (!images.length) return null;
    return { ...page, images };
  }).filter(Boolean);

  const file = "image-sitemap.xml";
  if (!imagePages.length) {
    if (fs.existsSync(file)) fs.unlinkSync(file);
    return false;
  }

  const entries = imagePages.map((page) => `  <url>
    <loc>${escapeXml(page.url)}</loc>
${page.images.map((image) => `    <image:image>
      <image:loc>${escapeXml(image.loc)}</image:loc>
    </image:image>`).join("\n")}
  </url>`).join("\n");

  const xml = `<?xml version="1.0" encoding="UTF-8"?>\n<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9"\n        xmlns:image="http://www.google.com/schemas/sitemap-image/1.1">\n${entries}\n</urlset>\n`;
  fs.writeFileSync(file, xml);
  return true;
}


buildImageSitemap(pages.filter(p => p.indexable));
const contentPath = p => p.url.replace(`${SITE}/`, "").replace(/\/$/, "");
const feedPages = pages
  .filter(p => {
    if (!p.indexable || p.placeholder || !p.published || !Number.isFinite(Date.parse(p.published)) || Date.parse(p.published) > discoveryTime.getTime()) return false;
    const slug = contentPath(p);
    if (["article-12", "digital-constitutional-personhood", "disha"].includes(slug)) return true;
    if (slug.startsWith("intelligence/") || slug.startsWith("news/")) {
      return slug !== "intelligence" && slug !== "news";
    }
    return false;
  })
  .sort((a, b) => new Date(b.published || b.modified) - new Date(a.published || a.modified));
const allNewsPages = pages
  .filter(p => p.indexable && !p.placeholder && p.newsEligible && Number.isFinite(Date.parse(p.published)) && Date.parse(p.published) <= discoveryTime.getTime())
  .sort((a, b) => new Date(b.published) - new Date(a.published));
// New static articles are discoverable on the public news hub without any write API.
const newsHubFile = "news/index.html";
if (fs.existsSync(newsHubFile)) {
  const records = JSON.parse(read("api/media-coverage.json"));
  const hub = updateCoverage(updateNewsroom(read(newsHubFile), allNewsPages, escapeXml, SITE), records, escapeXml);
  fs.writeFileSync(newsHubFile, hub);
}
const freshNewsPages = allNewsPages
  .filter(p => isRecentPublication(p.published, discoveryTime.getTime()))
  .slice(0, 1000);
const newsPages = freshNewsPages;
fs.writeFileSync("news-sitemap.xml", `<?xml version="1.0" encoding="UTF-8"?>\n<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9" xmlns:news="http://www.google.com/schemas/sitemap-news/0.9">\n${newsPages.map(p => `  <url><loc>${escapeXml(p.url)}</loc><news:news><news:publication><news:name>thenitishkr</news:name><news:language>${escapeXml(p.language)}</news:language></news:publication><news:publication_date>${escapeXml(p.published)}</news:publication_date><news:title>${escapeXml(p.newsTitle || p.title)}</news:title></news:news></url>`).join("\n")}\n</urlset>\n`);
if (fs.existsSync("robots.txt")) {
  let robots = read("robots.txt")
    .replace(/(?:\r?\n)?Sitemap: https:\/\/thenitishkr\.in\/news-sitemap\.xml\s*/g, "\n")
    .trimEnd();
  const crawlerBlocks = [
    ["Perplexity-User", "PerplexityBot"],
    ["Applebot-Extended", "Applebot"],
  ];
  for (const [agent, afterAgent] of crawlerBlocks) {
    if (new RegExp(`User-agent:\\s*${agent}\\b`, "i").test(robots)) continue;
    const block = `\n\nUser-agent: ${agent}\nAllow: /`;
    const after = new RegExp(`(User-agent:\\s*${afterAgent}\\s*\\r?\\nAllow:\\s*/)(?![\\s\\S]*User-agent:\\s*${agent}\\b)`, "i");
    robots = after.test(robots) ? robots.replace(after, `$1${block}`) : `${robots}${block}`;
  }
  fs.writeFileSync(
    "robots.txt",
    newsPages.length ? `${robots}\nSitemap: https://thenitishkr.in/news-sitemap.xml\n` : `${robots}\n`
  );
}
fs.mkdirSync("api", { recursive: true });
fs.writeFileSync("api/news.json", JSON.stringify({
  updated: discoveryTime.toISOString(),
  items: allNewsPages.map(p => ({ title: p.newsTitle || p.title, url: p.url, pubDate: p.published, category: "News", description: p.description, image: p.image }))
}, null, 2) + "\n");
// Preserve the curated research records and synchronize only its news entries.
const publicationFile = "api/publications.json";
const publications = JSON.parse(read(publicationFile));
const curated = publications.publications.filter(p => p.type !== "news-article");
const existingNews = new Map(publications.publications.filter(p => p.type === "news-article").map(p => [p.canonical_url, p]));
for (const p of allNewsPages) {
  const existing = existingNews.get(p.url) || {};
  curated.push({
    ...existing,
    id: existing.id || contentPath(p).split("/").pop(),
    title: p.newsTitle || p.title,
    canonical_url: p.url,
    type: "news-article",
    section: existing.section || "News",
    date_published: p.published.slice(0, 10),
    date_modified: (p.modifiedArticle || p.published).slice(0, 10),
    summary: p.description,
  });
}
publications.publications = curated;
publications.count = curated.length;
publications.generated = discoveryTime.toISOString().slice(0, 10);
fs.writeFileSync(publicationFile, JSON.stringify(publications, null, 2) + "\n");
const feedItems = feedPages.slice(0, 40).map(p => `<item><title>${escapeXml(p.title)}</title><link>${escapeXml(p.url)}</link><guid isPermaLink="true">${escapeXml(p.url)}</guid><pubDate>${new Date(p.published).toUTCString()}</pubDate><description>${escapeXml(p.description || "Public-interest article and evidence record from thenitishkr.in")}</description></item>`).join("\n");
const feedLastBuild = feedPages.length
  ? new Date(Math.max(...feedPages.map(p => new Date(p.modified).getTime())))
  : buildTime;
const feed = `<?xml version="1.0" encoding="UTF-8"?>\n<rss version="2.0"><channel><title>Nitish Kumar (@thenitishkr), DISHA Intelligence 6.6 and evidence records</title><link>${SITE}/</link><description>Public-interest research by Nitish Kumar (@thenitishkr) on DISHA Intelligence 6.6, DISHA Advanced Intelligence Architecture, India-origin intelligence architecture, cyber defence, and evidence intelligence.</description><lastBuildDate>${feedLastBuild.toUTCString()}</lastBuildDate>${feedItems}</channel></rss>\n`;
fs.writeFileSync("feed.xml", feed);
fs.writeFileSync(path.resolve(__dirname, "../.build/indexnow-payload.json"), JSON.stringify({ host: "thenitishkr.in", key: INDEXNOW_KEY, keyLocation: `${SITE}/${INDEXNOW_KEY}.txt`, urlList: [...pages.filter(p => p.indexable).map(p => p.url), ...indexedDocs.map(doc => doc.url)].slice(0, 1000) }, null, 2));
console.log(`Built ${pages.length} page URLs, ${indexedDocs.length} indexed document URLs, ${docs.length - indexedDocs.length} document files excluded from sitemap, feeds${newsPages.length ? ", news sitemap" : ""}, and IndexNow payload at ${now}.`);
