const test = require("node:test");
const assert = require("node:assert/strict");
const { isRecentPublication } = require("./publication-dates.cjs");
const now = Date.parse("2026-12-03T12:00:00Z");
test("only real publication dates in the past 48 hours qualify", () => {
  for (const date of ["2026-12-01T12:00:00Z", "2026-12-03T12:00:00Z", "2026-12-03T17:00:00+05:30"]) assert.equal(isRecentPublication(date, now), true, date);
  for (const date of ["2026-12-01T11:59:59Z", "2026-12-03T12:00:01Z", "invalid", "", undefined]) assert.equal(isRecentPublication(date, now), false, String(date));
});

test("discovery encodes HTML text once and reads multiline news headings", t => {
  const fs = require("node:fs");
  const path = require("node:path");
  const { execFileSync } = require("node:child_process");
  const root = fs.mkdtempSync(path.join(require("node:os").tmpdir(), "discovery-"));
  t.after(() => fs.rmSync(root, { recursive: true, force: true }));
  for (const dir of ["scripts", ".build", "api", "news/sample"]) {
    fs.mkdirSync(path.join(root, dir), { recursive: true });
  }
  for (const file of ["generate-discovery.cjs", "publication-dates.cjs", "newsroom-index.cjs"]) {
    fs.copyFileSync(path.join(__dirname, file), path.join(root, "scripts", file));
  }
  fs.writeFileSync(path.join(root, "api/publications.json"), '{"publications":[]}');
  fs.writeFileSync(path.join(root, "news/sample/index.html"), `<html lang="en">
    <meta property="og:title" content="Law &amp; policy">
    <meta name="description" content="India&#39;s records &amp; replies">
    <h1>Records &amp;
      <em>replies</em> &#x2014; India</h1>
    <script type="application/ld+json">{"@type":"NewsArticle","datePublished":"${new Date().toISOString()}"}</script></html>`);
  execFileSync(process.execPath, ["scripts/generate-discovery.cjs"], { cwd: root });
  const read = file => fs.readFileSync(path.join(root, file), "utf8");
  assert.match(read("feed.xml"), /<title>Law &amp; policy<\/title>/);
  assert.match(read("news-sitemap.xml"), /<news:title>Records &amp; replies — India<\/news:title>/);
  const [item] = JSON.parse(read("api/news.json")).items;
  assert.equal(item.title, "Records & replies — India");
  assert.equal(item.description, "India's records & replies");
});
