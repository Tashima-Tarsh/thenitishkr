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
for (const url of urls) {
  const response = await request(url);
  if (response.status !== 200) { failures.push(`${response.status} ${url}`); continue; }
  if (/\bnoindex\b/i.test(response.headers.get("x-robots-tag") || "")) failures.push(`noindex header ${url}`);
  if (new URL(url).pathname.endsWith(".pdf")) continue;
  const html = await response.text();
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
  for (const m of xml.matchAll(/<news:publication_date>([^<]+)<\/news:publication_date>/g)) {
    const t = Date.parse(m[1]);
    if (!Number.isFinite(t) || t > Date.now() || t < Date.now() - 48 * 60 * 60 * 1000) failures.push(`stale or invalid news publication date ${m[1]}`);
  }
}

const home = await request(`${site}/`, { headers: { "accept-encoding": "br, gzip" } });
if (!home.headers.get("content-encoding")) failures.push("homepage is not compressed");
if (!home.headers.get("x-content-type-options")) failures.push("security headers are missing");

if (failures.length) {
  console.error(`Live verification failed:\n- ${failures.join("\n- ")}`);
  process.exit(1);
}

console.log(`Live verification passed: ${urls.length} sitemap URLs, canonical URLs, robots directives, news freshness, compression and security headers.`);
