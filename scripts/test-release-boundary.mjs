import test from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
import path from "node:path";

function files(root, prefix = "") {
  return fs.readdirSync(path.join(root, prefix), { withFileTypes: true }).flatMap(entry => {
    const name = path.join(prefix, entry.name);
    return entry.isDirectory() ? files(root, name) : [name];
  });
}
test("release preserves every public source route and asset", () => {
  const source = files("site");
  for (const name of source) {
    assert.ok(fs.existsSync(path.join("dist", name)), "Missing public source file: " + name);
    if (!name.endsWith(".html") && !["robots.txt", path.join("api", "publications.json")].includes(name)) {
      assert.deepEqual(fs.readFileSync(path.join("dist", name)), fs.readFileSync(path.join("site", name)), "Unexpected asset change: " + name);
    }
  }
  const distNonSynced = files("dist").filter(name => name.endsWith(".html") && !fs.readFileSync(path.join("dist", name), "utf8").includes("substack-sync")).length;
  const siteNonSynced = source.filter(name => name.endsWith(".html") && !fs.readFileSync(path.join("site", name), "utf8").includes("substack-sync")).length;
  assert.equal(distNonSynced, siteNonSynced);
});
test("generated artifacts exist only in the build output", () => {
  for (const name of ["sitemap.xml", "news-sitemap.xml", "image-sitemap.xml", "feed.xml", "api/news.json"]) {
    assert.ok(fs.existsSync(path.join("dist", name)), "Missing generated file: " + name);
    assert.ok(!fs.existsSync(path.join("site", name)), "Generated file in source: " + name);
  }
  assert.ok(fs.existsSync(".build/indexnow-payload.json"));
  for (const name of [".github", ".build", "scripts", "audit", "docs", "functions", "indexnow-payload.json", "package.json"]) {
    assert.ok(!fs.existsSync(path.join("dist", name)), "Private or build-only file in release: " + name);
  }
});

test("release includes canonical distribution links and reader attribution", () => {
  const list = JSON.parse(fs.readFileSync("dist/api/distribution.json"));
  const news = JSON.parse(fs.readFileSync("dist/api/news.json")).items;
  assert.equal(list.length,news.length);
  assert.ok(fs.readFileSync("dist/index.html","utf8").includes('class="reader-lead"'));
  assert.equal(fs.readFileSync("dist/atom.xml","utf8").split("<entry>").length-1,list.length);
  for (const {canonical,drafts} of list) {
    const page = fs.readFileSync(path.join("dist",new URL(canonical).pathname,"index.html"),"utf8");
    for (const token of ['data-subscribe="intro"', 'data-subscribe="end"', 'data-reader-copy=', '/assets/js/readers.js']) assert.ok(page.includes(token),canonical+" "+token);
    for(const [network,{url}] of Object.entries(drafts)) {
      assert.equal(url.split("?")[0],canonical);
      assert.equal(new URL(url).searchParams.get("utm_source"),network);
    }
  }
  const records=JSON.parse(fs.readFileSync("dist/api/chronology.json"));
  assert.equal(records.length,49);
  assert.equal(records.flatMap(r=>r.sources).length,54);
  for(const r of records) assert.ok(r.sources.every(link=>link.startsWith("https://")));
  for(const page of files("dist").filter(n=>n.endsWith(".html")&&!n.startsWith("newsroom-admin"))) {
    const html=fs.readFileSync(path.join("dist",page),"utf8");
    if(/<meta[^>]*noindex/i.test(html)) continue;
    if(html.includes("G-YJ314E1YHG")) assert.ok(html.includes("googletagmanager.com/gtag/js"),"GA4 loader missing on "+page);
    assert.ok(!/0009-0004-6840-446(?!3)/.test(html),"Truncated ORCID on "+page);
    assert.ok(!html.includes("9082843142"),"Exposed personal phone on "+page);
    assert.ok(html.includes("/assets/js/ai-referral.js"),"ai-referral.js missing on "+page);
  }
  const featureHtml=fs.readFileSync("dist/news/the-silent-citizen-price-tag-patronage/index.html","utf8");
  assert.ok(featureHtml.includes('"license":"https://thenitishkr.in/terms/"'),"Dataset license missing");
  assert.ok(featureHtml.includes('"temporalCoverage":"2016-03/2026-12"'),"Dataset temporalCoverage missing");
  assert.ok(featureHtml.includes('property="og:image:width" content="1344"'),"Feature og:image:width missing");
  for(const hub of ["intelligence/meity-digital-governance/index.html","disha/index.html","digital-arrest-data-harm/index.html","books/index.html"]) {
    const h=fs.readFileSync(path.join("dist",hub),"utf8");
    assert.ok(h.includes("/news/the-silent-citizen-price-tag-patronage/#source-index"),"Chronology link missing on "+hub);
    assert.ok(h.includes("data-subscribe="),"Subscribe CTA missing on "+hub);
  }
});

test("visibility release includes llms-full.txt and contextual internal links on /news/ dispatches", () => {
  const llmsFull = fs.readFileSync("dist/llms-full.txt", "utf8");
  assert.ok(llmsFull.includes("Complete Approved Publications Index"), "llms-full.txt index missing");
  const modelBillHub = fs.readFileSync("dist/article-12/index.html", "utf8");
  assert.ok(modelBillHub.includes("/digital-constitutional-personhood/model-bill-2026/"), "Model Bill link missing on Article 12 hub");
  const sampleNews = fs.readFileSync("dist/news/cyber-pandemic-has-it-entered-india/index.html", "utf8");
  assert.ok(sampleNews.includes('data-related-links="true"'), "Related links missing on /news/ dispatch");
});

test("release uses the native newsroom without a separate CMS application", () => {
  assert.ok(!fs.existsSync("cms"), "Obsolete CMS application must be absent");
  assert.ok(!fs.existsSync("scripts/sync-payload-articles.mjs"), "Obsolete external importer must be absent");
  const release = fs.readFileSync("scripts/prepare-release.mjs", "utf8");
  const compose = fs.readFileSync("aws-stack/docker-compose.yml", "utf8");
  const proxy = fs.readFileSync("aws-stack/Caddyfile", "utf8");
  assert.doesNotMatch(release, /sync-payload-articles|PAYLOAD_CMS_URL|cms\.thenitishkr\.in/);
  assert.doesNotMatch(compose, /payload-cms|PAYLOAD_SECRET|\.\.\/cms/);
  assert.doesNotMatch(proxy, /payload-cms/);
  for (const file of ["functions/api/newsroom.js", "site/newsroom-admin/index.html", "scripts/newsroom.mjs", "migrations/0001_initial.sql", "scripts/sync-substack.mjs"]) {
    assert.ok(fs.existsSync(file), "Native publishing dependency missing: " + file);
  }
});
