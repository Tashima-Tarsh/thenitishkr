import fs from "node:fs";
import { execFileSync } from "node:child_process";
import { changedUrls, sitemapUrls } from "./indexnow-changes.mjs";

const payload = JSON.parse(fs.readFileSync("scripts/indexnow-payload.json", "utf8"));
const base = process.env.INDEXNOW_BASE_SHA || "";
const dryRun = process.argv.includes("--dry-run");
if (!base || /^0+$/.test(base)) {
  console.log("IndexNow skipped: no previous release commit was supplied. No full-site resubmission.");
  process.exit(0);
}
if (!/^[0-9a-f]{40}$/i.test(base)) throw new Error("Invalid IndexNow comparison commit");
const git = args => execFileSync("git", args, {encoding:"utf8"});
const previous = sitemapUrls(git(["show",base+":sitemap.xml"]));
const files = git(["diff","--name-only","--no-renames","-z",base,"HEAD"]).split("\0").filter(Boolean);
payload.urlList = changedUrls(previous,payload.urlList,files);
if (dryRun) {
  console.log("IndexNow changed URL preview ("+payload.urlList.length+"):\n"+payload.urlList.join("\n"));
  process.exit(0);
}
const proof = await fetch(payload.keyLocation,{redirect:"error",signal:AbortSignal.timeout(15000)});
if (!proof.ok || (await proof.text()).trim() !== payload.key) throw new Error("Live IndexNow key verification failed");
if (!payload.urlList.length) {
  console.log("IndexNow: live key verified; no changed page URLs to submit.");
  process.exit(0);
}
for (let i=0;i<payload.urlList.length;i+=10000) {
  const response = await fetch("https://api.indexnow.org/indexnow", {
    method:"POST",
    headers:{"content-type":"application/json; charset=utf-8"},
    body:JSON.stringify({...payload,urlList:payload.urlList.slice(i,i+10000)}),
    signal:AbortSignal.timeout(30000),
  });
  if (![200,202].includes(response.status)) throw new Error("IndexNow HTTP "+response.status+": "+await response.text());
  console.log("IndexNow notification HTTP "+response.status+"; acceptance does not guarantee indexing.");
}
console.log("IndexNow notified "+payload.urlList.length+" changed URLs.");
