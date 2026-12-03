import fs from "node:fs/promises";
import path from "node:path";
import http from "node:http";
import { once } from "node:events";

const site = "https://thenitishkr.in";
const live = process.argv.includes("--live");
const root = path.resolve("dist");
const limit = 500;
const errors = [], warnings = [], records = [];
const attr = (tag, key) => tag.match(new RegExp("\\b" + key + "\\s*=\\s*([\"'])(.*?)\\1", "i"))?.[2] || "";
const tags = (html, name) => [...html.matchAll(new RegExp("<" + name + "\\b[^>]*>", "gi"))].map(m => m[0]);
const clean = value => value.replace(/<[^>]+>/g, " ").replace(/&amp;/g, "&").replace(/\s+/g, " ").trim();
const textOf = (h, tag) => clean(h.match(new RegExp("<"+tag+"\\b[^>]*>([\\s\\S]*?)<\\/"+tag+">","i"))?.[1] || "");
function route(value, base = site) {
  try {
    const u = new URL(value.replace(/&amp;/g, "&"), base);
    if (u.origin !== site) return null;
    u.search = ""; u.hash = "";
    return u.href;
  } catch { return null; }
}
function pageUrl(value, base) {
  const u = route(value, base);
  if (!u) return null;
  const p = new URL(u).pathname;
  return p.endsWith("/") || /\.html$/i.test(p) ? u : null;
}
const server = live ? null : http.createServer(async (req, res) => {
  try {
    let p = decodeURIComponent(new URL(req.url, "http://localhost").pathname);
    const file = path.resolve(root, "." + p + (p.endsWith("/") ? "index.html" : ""));
    if (!file.startsWith(root + path.sep)) { res.writeHead(403).end(); return; }
    const data = await fs.readFile(file);
    res.setHeader("content-type", p.endsWith("/") || p.endsWith(".html") ? "text/html; charset=utf-8" : p.endsWith(".pdf") ? "application/pdf" : "text/plain; charset=utf-8");
    res.end(data);
  } catch { res.writeHead(404).end(); }
});
let origin = site;
if (server) { server.listen(0, "127.0.0.1"); await once(server, "listening"); origin = "http://127.0.0.1:" + server.address().port; }
const request = async (url, method = "GET") => fetch(origin + new URL(url).pathname, { method, redirect: "manual", signal: AbortSignal.timeout(15000), headers: {"user-agent":"thenitishkr-release-audit/1.0"} });
const read = async name => { const res = await request(site + "/" + name); if (!res.ok) throw new Error(name + " HTTP " + res.status); return res.text(); };
try {
  const robots = await read("robots.txt");
  // Current policy allows all crawlers. Stop conservatively if it gains restrictions.
  if (/^\s*Disallow:\s*[^#\s]/im.test(robots)) throw new Error("Nonempty robots Disallow: review rules before crawling");
  const sitemap = await read("sitemap.xml");
  const urls = [...sitemap.matchAll(/<loc>([^<]+)<\/loc>/g)].map(m=>m[1].trim());
  const expected = new Set(urls);
  if (!urls.length || expected.size !== urls.length || urls.length > limit) throw new Error("Invalid or oversized sitemap");
  const queue = [site + "/", ...urls];
  const seen = new Set();
  while (queue.length) {
    const url = queue.shift();
    if (seen.has(url)) continue;
    if (seen.size >= limit) throw new Error("Crawl exceeded " + limit + " URL bound");
    seen.add(url);
    if (!route(url) || route(url) !== url) { errors.push("Noncanonical host/path " + url); continue; }
    try {
      const pdf = new URL(url).pathname.endsWith(".pdf");
      const response = await request(url, pdf ? "HEAD" : "GET");
      const record = { url, status: response.status, inSitemap: expected.has(url) };
      records.push(record);
      if (!response.ok) {
        (expected.has(url) ? errors : warnings).push("HTTP " + response.status + " " + url);
        continue;
      }
      if (pdf) continue;
      const h = await response.text();
      const metas = tags(h, "meta"), links = tags(h, "link");
      const meta = key => attr(metas.find(t => [attr(t,"name"),attr(t,"property")].includes(key)) || "", "content");
      record.canonical = attr(links.find(t => attr(t,"rel") === "canonical") || "", "href");
      record.noindex = /\bnoindex\b/i.test(meta("robots") + " " + (response.headers.get("x-robots-tag") || ""));
      record.title = textOf(h,"title");
      record.description = meta("description");
      record.h1 = textOf(h,"h1");
      record.lang = attr(tags(h,"html")[0] || "", "lang");
      record.ogImage = meta("og:image");
      record.cluster = new URL(url).pathname.split("/").filter(Boolean)[0] || "home";
      record.headings = [...h.matchAll(/<h[2-3]\b[^>]*>([\s\S]*?)<\/h[2-3]>/gi)].map(m=>clean(m[1])).slice(0,30);
      const nodes = [];
      for (const m of h.matchAll(/<script\b[^>]*type=["']application\/ld\+json["'][^>]*>([\s\S]*?)<\/script>/gi)) {
        try { const parsed = JSON.parse(m[1]); nodes.push(...(parsed["@graph"] || (Array.isArray(parsed) ? parsed : [parsed]))); }
        catch { if (expected.has(url)) errors.push("Invalid JSON-LD " + url); }
      }
      record.schemaTypes = [...new Set(nodes.flatMap(n=>n["@type"] || []))];
      record.entityIds = [...new Set(nodes.map(n=>n["@id"]).filter(Boolean))];
      record.articles = nodes.filter(n => [].concat(n["@type"] || []).some(t=>/NewsArticle$/.test(t))).map(n=>({headline:n.headline || null, published:n.datePublished || null, author:!!n.author,publisher:!!n.publisher,image:!!n.image}));
      record.alternates = links.filter(t=>attr(t,"rel")==="alternate" && attr(t,"hreflang")).map(t=>({lang:attr(t,"hreflang"),url:attr(t,"href")}));
      const anchors = tags(h,"a").map(t=>attr(t,"href")).filter(Boolean);
      record.internalLinks = [...new Set(anchors.map(a=>pageUrl(a,url)).filter(Boolean))];
      record.externalSourceLinks = [...new Set(anchors.filter(a=>/^https?:\/\//i.test(a)&&!route(a,url)))].length;
      record.pdfLinks = [...new Set(anchors.filter(a=>/\.pdf(?:[?#]|$)/i.test(a)))].length;
      if (expected.has(url)) {
        if (record.canonical !== url || record.noindex || !record.title || !record.description || !record.h1 || !record.lang) errors.push("Indexability/metadata mismatch " + url);
        if (!record.schemaTypes.length) warnings.push("Missing structured data " + url);
        if (!record.ogImage) warnings.push("Missing share image " + url);
        for (const a of record.articles) if (!a.published || !a.author || !a.publisher || !a.image) warnings.push("Incomplete NewsArticle metadata " + url);
      }
      for (const target of record.internalLinks) if (!seen.has(target)) queue.push(target);
    } catch (err) { (expected.has(url) ? errors : warnings).push(url + ": " + err.message); }
  }
  const byUrl = new Map(records.map(r=>[r.url,r]));
  const inbound = new Map();
  for (const r of records) for (const target of r.internalLinks || []) inbound.set(target, (inbound.get(target)||0)+1);
  const clusters = {};
  for (const r of records.filter(r=>r.inSitemap&&r.status===200&&r.title)) {
    r.inboundLinks = inbound.get(r.url)||0;
    (clusters[r.cluster] ||= []).push(r.url);
    if (r.url !== site+"/" && !r.inboundLinks) warnings.push("No discovered incoming HTML link " + r.url);
    for (const alt of r.alternates || []) {
      const peer = byUrl.get(alt.url);
      if (!peer || peer.noindex || !(peer.alternates || []).some(a=>a.url===r.url)) errors.push("Nonreciprocal hreflang " + r.url + " -> " + alt.url);
    }
  }
  const duplicate = key => Object.entries(records.filter(r=>r.inSitemap&&r[key]).reduce((acc,r)=>{(acc[r[key]]||=[]).push(r.url);return acc},{})).filter(([,v])=>v.length>1);
  const guides = {};
  for (const name of ["llms.txt","ai.txt","api.txt","api/publications.json","api/news.json"]) {
    const content = await read(name);
    if (name.endsWith(".json")) JSON.parse(content);
    guides[name] = { fetched:true, canonicalReferences:[...new Set((content.match(/https:\/\/thenitishkr\.in\/[^\s"<>),]+/g)||[]))].length };
  }
  const report = { mode:live?"production":"isolated-release-http", canonicalCount:urls.length, fetched:records.length, successful:records.filter(r=>r.status===200).length, canonicalSuccess:records.filter(r=>r.inSitemap&&r.status===200).length, errors,warnings,duplicateTitles:duplicate("title"),duplicateDescriptions:duplicate("description"),clusters,guides,records,limitations:["HTML source only; no JavaScript rendering or search-engine index data.","No external source requests, backlink estimates or ranking claims.","Only the existing allow-all robots policy is supported; nonempty restrictions stop the audit."]};
  await fs.mkdir("audit/generated",{recursive:true});
  await fs.writeFile("audit/generated/" + (live?"live":"release") + "-seo.json",JSON.stringify(report,null,2)+"\n");
  console.log("SEO crawl:",JSON.stringify({mode:report.mode,canonicalCount:report.canonicalCount,canonicalSuccess:report.canonicalSuccess,fetched:report.fetched,errors:errors.length,warnings:warnings.length,clusters:Object.keys(clusters).length}));
  for (const warning of warnings) console.warn("SEO warning:", warning);
  if(errors.length){console.error(errors.join("\n"));process.exitCode=1;}
} finally { if(server) {server.close(); await once(server,"close");} }
