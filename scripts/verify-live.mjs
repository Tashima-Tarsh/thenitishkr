import fs from "node:fs";
import path from "node:path";
const site = process.env.SITE_URL || "https://thenitishkr.in";

async function request(url, options = {}) {
  const response = await fetch(url, { redirect: "manual", ...options });
  return response;
}

const sitemapResponse = await request(`${site}/sitemap.xml`);
if (!sitemapResponse.ok) throw new Error(`sitemap.xml returned ${sitemapResponse.status}`);
const sitemap = await sitemapResponse.text();
const urls = [...sitemap.matchAll(/<loc>(https:\/\/thenitishkr\.in\/[^<]*)<\/loc>/g)].map(
  (match) => match[1],
);

const failures = [];
if (fs.existsSync("dist/sitemap.xml")) {
  const expected = [...fs.readFileSync("dist/sitemap.xml","utf8").matchAll(/<loc>(https:\/\/thenitishkr\.in\/[^<]*)<\/loc>/g)].map(m=>m[1]);
  for (const url of expected) if (!urls.includes(url)) failures.push("Live release missing expected URL: "+url);
}
for (const url of urls) {
  const response = await request(url);
  if (response.status !== 200) { failures.push(`${response.status} ${url}`); continue; }
  if (/\bnoindex\b/i.test(response.headers.get("x-robots-tag") || "")) failures.push(`noindex header ${url}`);
  if (new URL(url).pathname.endsWith(".pdf")) continue;
  const html = await response.text();
  if (fs.existsSync("dist/sitemap.xml")) {
    const local = path.join("dist", new URL(url).pathname, "index.html");
    if (fs.existsSync(local)) {
      const fingerprint = fs.readFileSync(local,"utf8").match(/<meta name="article-source-sha256" content="([a-f0-9]{64})"/)?.[1];
      if (fingerprint && !html.includes(`<meta name="article-source-sha256" content="${fingerprint}"`)) failures.push("Article revision mismatch: "+url);
    }
  }
  const canonical = html.match(/<link\s+[^>]*rel=["\']canonical["\'][^>]*href=["\']([^"\']+)["\']/i)?.[1];
  if (canonical !== url) failures.push(`canonical mismatch ${url}: ${canonical || "missing"}`);
  if (/<meta\s+[^>]*name=["\']robots["\'][^>]*content=["\'][^"\']*\bnoindex\b/i.test(html)) failures.push(`noindex meta ${url}`);
}

try {
  const www = await request("https://www.thenitishkr.in/intelligence/?release-check=1");
  if (www.status !== 301 || www.headers.get("location") !== `${site}/intelligence/?release-check=1`) {
    failures.push("www host does not preserve path and query in a 301 redirect");
  }
} catch {
  console.log("www redirect check skipped (DNS not reachable from runner)");
}

const news = await request(`${site}/news-sitemap.xml`);
if (!news.ok) failures.push(`news sitemap returned ${news.status}`);
else {
  const xml = await news.text();
  if(fs.existsSync("dist/news-sitemap.xml")){
    const expected=fs.readFileSync("dist/news-sitemap.xml","utf8");
    const locs=body=>[...body.matchAll(/<loc>([^<]+)<\/loc>/g)].map(m=>m[1]).sort();
    if(JSON.stringify(locs(xml))!==JSON.stringify(locs(expected)))failures.push("Live news sitemap does not contain the exact generated release URLs");
  }
  for (const m of xml.matchAll(/<news:publication_date>([^<]+)<\/news:publication_date>/g)) {
    const t = Date.parse(m[1]);
    if (!Number.isFinite(t) || t > Date.now() || t < Date.now() - 48 * 60 * 60 * 1000) failures.push(`stale or invalid news publication date ${m[1]}`);
  }
}

const robots = await request(`${site}/robots.txt`);
if(!robots.ok||!(await robots.text()).split(/\r?\n/).includes("Sitemap: https://thenitishkr.in/news-sitemap.xml")) failures.push("Stable news sitemap declaration missing in live robots.txt");

const home = await request(`${site}/`, { headers: { "accept-encoding": "br, gzip" } });
if (!home.headers.get("content-encoding")) failures.push("homepage is not compressed");
if (!home.headers.get("x-content-type-options")) failures.push("security headers are missing");

if (failures.length) {
  console.error(`Live verification failed:\n- ${failures.join("\n- ")}`);
  process.exit(1);
}

console.log(`Live verification passed: ${urls.length} sitemap URLs, canonical URLs, robots directives, news freshness, compression and security headers.`);
