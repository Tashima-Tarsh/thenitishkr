import fs from "node:fs";
import path from "node:path";
import { correctSourceLinks, verifyPublishedCorrections } from "./source-link-corrections.mjs";

const root = path.resolve("site");
const contentRoots = ["article-12", "digital-constitutional-personhood", "intelligence", "news"];
const ignoredHosts = /(?:thenitishkr\.in|substack\.com|medium\.com|linkedin\.com|facebook\.com|instagram\.com|twitter\.com|x\.com|reddit\.com|quora\.com|amazon\.|github\.com|orcid\.org|wikidata\.org)$/i;
const dynamicGovernmentHosts = new Set(["cybercrime.gov.in", "www.cybercrime.gov.in", "i4c.mha.gov.in", "pib.gov.in", "www.indiacode.nic.in", "www.sci.gov.in"]);

function walk(directory) {
  return fs.readdirSync(directory, { withFileTypes: true }).flatMap((entry) => {
    const absolute = path.join(directory, entry.name);
    if (entry.isDirectory()) return walk(absolute);
    return entry.isFile() && entry.name === "index.html" ? [absolute] : [];
  });
}
function routeFor(file) {
  return `/${path.relative(root, path.dirname(file)).replaceAll("\\", "/")}/`;
}

const references = new Map();
for (const contentRoot of contentRoots) {
  const directory = path.join(root, contentRoot);
  if (!fs.existsSync(directory)) continue;
  for (const file of walk(directory)) {
    const route = routeFor(file);
    // Check the same citation href the release emits, without altering protected files.
    const html = correctSourceLinks(route, fs.readFileSync(file, "utf8"));
    if (/name=["']robots["'][^>]+content=["'][^"']*noindex/i.test(html)) continue;
    for (const match of html.matchAll(/<a\b[^>]*href=["'](https?:\/\/[^"']+)/gi)) {
      const url = new URL(match[1].replaceAll("&amp;", "&"));
      if (ignoredHosts.test(url.hostname)) continue;
      if (!references.has(url.href)) references.set(url.href, new Set());
      references.get(url.href).add(route);
    }
  }
}
const unique = [...references].map(([url,routes])=>({url,routes:[...routes].sort()}));

async function probe(reference) {
  try {
    const response = await fetch(reference.url, {
      method: "GET",
      redirect: "follow",
      signal: AbortSignal.timeout(15000),
      headers: { "user-agent": "Mozilla/5.0 thenitishkr-source-audit/1.0" },
    });
    // Only headers are needed. Do not download entire evidence PDFs.
    await response.body?.cancel().catch(()=>{});
    return { status: response.status, finalUrl: response.url };
  } catch (error) {
    return { status: 0, error: error.cause?.code || error.name };
  }
}

async function check(reference) {
  const first = await probe(reference);
  // One bounded retry of transient network/server failures. Never retry access
  // restrictions, rate limits, or 404/410 to bypass a publisher's policy.
  if (first.status===0 || [500,502,503,504].includes(first.status)) {
    await new Promise(resolve=>setTimeout(resolve,1000));
    return { ...reference, ...await probe(reference), firstStatus:first.status, attempts:2 };
  }
  return { ...reference, ...first, attempts:1 };
}

const results = [];
for (let index = 0; index < unique.length; index += 12) {
  results.push(...await Promise.all(unique.slice(index, index + 12).map(check)));
}
function classify({status,url}) {
  if (status >= 200 && status < 400) return "NORMAL";
  if ([404,410].includes(status) && !dynamicGovernmentHosts.has(new URL(url).hostname)) return "BROKEN";
  return "UNVERIFIED";
}
const checked = results.map(item=>({...item,classification:classify(item)}));
const normal = checked.filter(item=>item.classification==="NORMAL");
const unverified = checked.filter(item=>item.classification==="UNVERIFIED");
const broken = checked.filter(item=>item.classification==="BROKEN");
console.log(`Checked ${checked.length} unique external source links.`);
console.log(`${normal.length} responded normally; ${unverified.length} unverified; ${broken.length} confirmed broken.`);
for (const item of [...broken,...unverified]) {
  const detail = item.error ? ` (${item.error})` : "";
  const redirected = item.finalUrl && item.finalUrl!==item.url ? ` -> ${item.finalUrl}` : "";
  console.log(`${item.classification} ${item.status || "NETWORK"}${detail} ${item.url}${redirected} <- ${item.routes.join(", ")} [attempts:${item.attempts}]`);
}
if (broken.length) process.exitCode=1;
else console.log("No confirmed 404 or 410 source links found.");
if (process.argv.includes("--verify-published")) await verifyPublishedCorrections();
