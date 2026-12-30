// Persistent mirror of the publication's public RSS items. No network dependency
// in release builds; only the refresh command calls the official feed.
import fs from "node:fs";
import path from "node:path";
import { createHash } from "node:crypto";
import { execFileSync } from "node:child_process";
import { fileURLToPath } from "node:url";

export const FEED_URL = "https://thenitishkr.substack.com/feed";
const HOST = "thenitishkr.substack.com";
const LIMIT = 8 * 1024 * 1024;

function tag(block, name) {
  const m = block.match(new RegExp(`<${name}(?:\\s[^>]*)?>\\s*(?:<!\\[CDATA\\[([\\s\\S]*?)\\]\\]>|([\\s\\S]*?))\\s*</${name}>`, "i"));
  return (m?.[1] ?? m?.[2] ?? "").trim();
}

function items(xml) {
  // Ignore literal item-like strings inside CDATA and comments.
  const tokens = /<!\[CDATA\[[\s\S]*?\]\]>|<!--[\s\S]*?-->|<\/?item\b[^>]*>/gi;
  let start = -1;
  const out = [];
  for (const m of xml.matchAll(tokens)) {
    if (m[0].startsWith("<!")) continue;
    if (/^<\/item\s*>$/i.test(m[0])) {
      if (start < 0) throw new Error("Unexpected RSS item close");
      out.push(xml.slice(start, m.index + m[0].length));
      start = -1;
    } else {
      if (start >= 0 || /\/>$/.test(m[0])) throw new Error("Invalid nested or empty RSS item");
      start = m.index;
    }
  }
  if (start >= 0) throw new Error("Incomplete RSS item");
  return out;
}

function record(block, now, archived = false) {
  const title = tag(block, "title");
  const link = tag(block, "link");
  let u;
  try { u = new URL(link); } catch { throw new Error("Invalid RSS article URL"); }
  const match = u.pathname.match(/^\/p\/([a-z0-9]+(?:-[a-z0-9]+)*)\/?$/);
  if (u.protocol !== "https:" || u.hostname !== HOST || u.port || u.username || u.password || !match || match[1].length > 80)
    throw new Error("RSS item is not an approved publication article");
  const published = Date.parse(tag(block, "pubDate"));
  if (!Number.isFinite(published) || published > now) throw new Error("Missing, invalid or future RSS publication date");
  const body = tag(block, "content:encoded"), description = tag(block, "description");
  if (!title || !body) throw new Error("Incomplete RSS editorial content");
  const slug = match[1];
  const media = [...block.matchAll(/<(?:enclosure|media:content|media:thumbnail)\b[^>]*>/gi)].map(m=>m[0]);
  const fingerprint = createHash("sha256").update(JSON.stringify([title,link,new Date(published).toISOString(),description,body,media])).digest("hex");
  const pubIso = new Date(published).toISOString();
  const observed = archived ? block.match(/^<item\s+data-tnk-modified="([^"]+)"/)?.[1] : undefined;
  const modified = observed ? Date.parse(observed) : published;
  if (!Number.isFinite(modified) || modified < published || modified > now) throw new Error("Invalid archived modification date");
  return {slug, block, link, pubIso, modifiedIso:new Date(modified).toISOString(), body, title, description, fingerprint};
}

export function parseFeed(xml, {now=Date.now()}={}) {
  if (typeof xml !== "string" || Buffer.byteLength(xml) > LIMIT) throw new Error("RSS input exceeds safe size limit");
  if (!/^\s*(?:<\?xml[^>]*\?>\s*)?<rss\b[^>]*>\s*<channel\b[^>]*>/i.test(xml) || !/<\/channel>\s*<\/rss>\s*$/i.test(xml))
    throw new Error("Invalid or incomplete RSS XML document");
  if (/<!DOCTYPE|<!ENTITY/i.test(xml)) throw new Error("RSS DTD/entity declarations are not permitted");
  const out = items(xml).map(block=>record(block,now));
  const fields = JSON.parse(execFileSync("python3", [fileURLToPath(new URL("./substack-content.py", import.meta.url)), "xml"], {input:xml, encoding:"utf8", maxBuffer:LIMIT*2, stdio:["pipe","pipe","pipe"]}));
  if (fields.length !== out.length || fields.some(([title,link,date,body],i)=>link!==out[i].link || Date.parse(date)!==Date.parse(out[i].pubIso) || body!==out[i].body || !title)) throw new Error("RSS fields do not match validated XML");
  if (!out.length) throw new Error("RSS feed returned no article items");
  if (new Set(out.map(r=>r.slug)).size !== out.length) throw new Error("Duplicate RSS article slug");
  return out;
}

function readRecords(root, name, now) {
  const dir = path.join(root,name);
  if (!fs.existsSync(dir)) return [];
  return fs.readdirSync(dir,{withFileTypes:true}).filter(x=>x.isFile()&&x.name.endsWith(".xml"))
    .sort((a,b)=>a.name.localeCompare(b.name)).map(entry=>{
      const xml=fs.readFileSync(path.join(dir,entry.name),"utf8");
      const blocks=items(xml);
      if (blocks.length!==1 || xml.trim()!==blocks[0].trim()) throw new Error("Invalid archived RSS record: "+entry.name);
      const r=record(blocks[0],now,name==="substack-archive");
      if (entry.name!==r.slug+".xml") throw new Error("Archived RSS slug mismatch: "+entry.name);
      return r;
    });
}

export function readArchive(root,{now=Date.now()}={}) {
  const baseline = parseFeed(fs.readFileSync(path.join(root,"substack-feed-cache.xml"),"utf8"),{now});
  const archived = readRecords(root,"substack-archive",now);
  const reviewed = readRecords(root,"substack-records",now);
  const merged=new Map();
  for(const r of baseline) merged.set(r.slug,{...r,source:"baseline"});
  for(const r of archived) merged.set(r.slug,{...r,source:"archive"});
  for(const r of reviewed) merged.set(r.slug,{...r,source:"reviewed"});
  return [...merged.values()];
}

export function refreshArchive(root,xml,{now=Date.now()}={}) {
  const incoming = parseFeed(xml,{now});
  const existing = new Map(readArchive(root,{now}).map(r=>[r.slug,r]));
  const changed=[], protectedSlugs=[], writes=[];
  // Validate the whole batch before writing even one file.
  for (const r of incoming) {
    const old=existing.get(r.slug);
    if (old?.fingerprint===r.fingerprint) continue;
    if (old?.source==="reviewed") { protectedSlugs.push(r.slug); continue; }
    if (old?.body && !r.body) throw new Error("Refusing to replace full article with an RSS excerpt: "+r.slug);
    if (old && old.pubIso!==r.pubIso) throw new Error("Refusing to change original publication date: "+r.slug);
    writes.push({...r, modifiedIso:old ? new Date(now).toISOString() : r.pubIso});
  }
  const dir=path.join(root,"substack-archive");
  for (const r of writes) {
    fs.mkdirSync(dir,{recursive:true});
    const file=path.join(dir,r.slug+".xml"), temp=file+".tmp";
    fs.writeFileSync(temp,r.block.replace(/^<item\b[^>]*>/, `<item data-tnk-modified="${r.modifiedIso}">`)+"\n","utf8");
    fs.renameSync(temp,file);
    changed.push(r.slug);
  }
  return {changed,protected:protectedSlugs,received:incoming.length,retained:readArchive(root,{now}).length};
}

export async function fetchSubstackFeed({fetchImpl=fetch}={}) {
  const response=await fetchImpl(FEED_URL,{
    headers:{"User-Agent":"thenitishkr-feed-sync/1.0 (+https://thenitishkr.in/)","Accept":"application/rss+xml, application/xml, text/xml;q=0.9"},
    redirect:"manual",signal:AbortSignal.timeout(15000)
  });
  if (!response.ok) throw new Error("Substack RSS HTTP "+response.status);
  if (!/(?:rss|xml)/i.test(response.headers.get("content-type")||"")) throw new Error("Expected an RSS/XML response");
  if (Number(response.headers.get("content-length")||0)>LIMIT) throw new Error("RSS input exceeds safe size limit");
  const reader=response.body?.getReader();
  if (!reader) throw new Error("Empty RSS response");
  const chunks=[];
  let size=0;
  try {
    for (;;) {
      const {done,value}=await reader.read();
      if(done) break;
      size+=value.byteLength;
      if(size>LIMIT){await reader.cancel();throw new Error("RSS input exceeds safe size limit");}
      chunks.push(value);
    }
  } finally {reader.releaseLock();}
  return Buffer.concat(chunks).toString("utf8");
}
