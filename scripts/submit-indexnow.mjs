import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { execFileSync } from "node:child_process";
import { changedUrls, sitemapUrls, archiveChangedFiles, sitemapRevisedArticles } from "./indexnow-changes.mjs";

const payload = JSON.parse(fs.readFileSync(".build/indexnow-payload.json", "utf8"));
const base = process.env.INDEXNOW_BASE_SHA || "";
const dryRun = process.argv.includes("--dry-run");
const preDeploySitemapPath = ".build/pre-deploy-sitemap.xml";

if (!base || /^0+$/.test(base)) {
  if (fs.existsSync(preDeploySitemapPath)) {
    const previousXml = fs.readFileSync(preDeploySitemapPath, "utf8");
    const prevUrls = new Set(sitemapUrls(previousXml));
    if (!prevUrls.has("https://thenitishkr.in/")) {
      console.log("IndexNow skipped: invalid pre-deploy sitemap. No full-site resubmission.");
      process.exit(0);
    }
    const added = payload.urlList.filter((u) => !prevUrls.has(u));
    const revised = fs.existsSync("dist/sitemap.xml") ? sitemapRevisedArticles(previousXml, fs.readFileSync("dist/sitemap.xml","utf8")) : [];
    const changed = [...new Set([...added,...revised])];
    if (!changed.length) {
      console.log("IndexNow: no new URLs compared to pre-deploy live sitemap.");
      process.exit(0);
    }
    payload.urlList = changed;
    console.log("IndexNow: detected " + added.length + " new and " + revised.length + " revised URL(s) vs pre-deploy live sitemap.");
  } else {
    console.log("IndexNow skipped: no previous release commit or pre-deploy sitemap was supplied. No full-site resubmission.");
    process.exit(0);
  }
} else {
  if (!/^[0-9a-f]{40}$/i.test(base)) throw new Error("Invalid IndexNow comparison commit");
  const git = (args) => execFileSync("git", args, { encoding: "utf8" });
  function previousSitemap() {
    if (!dryRun && fs.existsSync(preDeploySitemapPath)) {
      const live = fs.readFileSync(preDeploySitemapPath,"utf8");
      if (sitemapUrls(live).includes("https://thenitishkr.in/")) return live;
    }
    try {
      return git(["show", base + ":sitemap.xml"]);
    } catch {}
    const temp = fs.mkdtempSync(path.join(os.tmpdir(), "thenitishkr-baseline-"));
    const checkout = path.join(temp, "checkout");
    try {
      git(["worktree", "add", "--detach", checkout, base]);
      execFileSync(process.execPath, ["scripts/prepare-release.mjs"], { cwd: checkout, stdio: "inherit" });
      return fs.readFileSync(path.join(checkout, "dist/sitemap.xml"), "utf8");
    } finally {
      try {
        git(["worktree", "remove", "--force", checkout]);
      } finally {
        fs.rmSync(temp, { recursive: true, force: true });
      }
    }
  }
  function sourceBlobs(ref) {
    const list = git(["ls-tree", "-rz", ref]).split("\0").filter(Boolean);
    const entries = list.map((row) => {
      const tab = row.indexOf("\t");
      return [row.slice(tab + 1), row.slice(0, tab).split(" ")[2]];
    });
    const nested = entries.some(([name]) => name === "site/index.html");
    return new Map(
      entries
        .filter(([name]) => (nested ? name.startsWith("site/") : !/^(audit|docs|scripts|functions|\.github)\//.test(name)))
        .map(([name, sha]) => [nested ? name.slice(5) : name, sha]),
    );
  }
  const previous = sitemapUrls(previousSitemap());
  const oldBlobs = sourceBlobs(base),
    newBlobs = sourceBlobs("HEAD");
  const files = [...new Set([...oldBlobs.keys(), ...newBlobs.keys()])].filter((name) => oldBlobs.get(name) !== newBlobs.get(name));
  const archiveChanges = archiveChangedFiles(git(["diff","--name-only",base,"HEAD","--","scripts/substack-archive","scripts/substack-records"]).trim().split("\n"));
  files.push(...archiveChanges);
  if (archiveChanges.length) files.push("news/index.html","index.html");
  // Build-time templates change canonical HTML even when site/ files stay unchanged.
  const generated = git(["diff", "--name-only", base, "HEAD", "--", "scripts/reader-release.mjs", "scripts/chronology.tsv"]);
  if (generated.trim()) {
    files.push("index.html", "news/index.html", "privacy-policy/index.html");
    for (const {url} of JSON.parse(fs.readFileSync("dist/api/news.json","utf8")).items)
      files.push(new URL(url).pathname.slice(1) + "index.html");
  }
  payload.urlList = changedUrls(previous, payload.urlList, files);
}

if (dryRun) {
  console.log("IndexNow changed URL preview (" + payload.urlList.length + "):\n" + payload.urlList.join("\n"));
  process.exit(0);
}
const proof = await fetch(payload.keyLocation, { redirect: "error", signal: AbortSignal.timeout(15000) });
if (!proof.ok || (await proof.text()).trim() !== payload.key) throw new Error("Live IndexNow key verification failed");
if (!payload.urlList.length) {
  console.log("IndexNow: live key verified; no changed page URLs to submit.");
  process.exit(0);
}
for (let i = 0; i < payload.urlList.length; i += 10000) {
  const response = await fetch("https://api.indexnow.org/indexnow", {
    method: "POST",
    headers: { "content-type": "application/json; charset=utf-8" },
    body: JSON.stringify({ ...payload, urlList: payload.urlList.slice(i, i + 10000) }),
    signal: AbortSignal.timeout(30000),
  });
  if (![200, 202].includes(response.status)) throw new Error("IndexNow HTTP " + response.status + ": " + (await response.text()));
  console.log("IndexNow notification HTTP " + response.status + "; acceptance does not guarantee indexing.");
}
console.log("IndexNow notified " + payload.urlList.length + " changed URLs.");
