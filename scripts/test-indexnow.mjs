import { execFileSync } from "node:child_process";
import { tmpdir } from "node:os";
import path from "node:path";
import { fileURLToPath } from "node:url";
import test from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
import { changedUrls, sitemapUrls } from "./indexnow-changes.mjs";
const site="https://thenitishkr.in";
test("only changed, newly indexable and removed sitemap URLs are selected",()=>{
  const old=["/","/old/","/unchanged/","/updated/","/assets/docs/a.pdf"].map(x=>site+x);
  const next=["/","/new/","/unchanged/","/updated/","/assets/docs/a.pdf"].map(x=>site+x);
  const files=["updated/index.html","assets/docs/a.pdf","scripts/ignored.mjs","private/index.html","sitemap.xml"];
  assert.deepEqual(changedUrls(old,next,files),["/assets/docs/a.pdf","/new/","/old/","/updated/"].map(x=>site+x));
  assert.deepEqual(changedUrls(next,next,["README.md"]),[]);
  assert.deepEqual(sitemapUrls("<urlset><url><loc>"+site+"/</loc></url></urlset>"),[site+"/"]);
});
test("root verification file matches the configured key",()=>{
  const payload=JSON.parse(fs.readFileSync(".build/indexnow-payload.json","utf8"));
  assert.equal(payload.keyLocation,"https://"+payload.host+"/"+payload.key+".txt");
  assert.equal(fs.readFileSync("dist/"+payload.key+".txt","utf8").trim(),payload.key);
});

test("scheduled IndexNow runs submit additions only, even without a push SHA", t => {
  const cwd = fs.mkdtempSync(path.join(tmpdir(), "scheduled-indexnow-"));
  t.after(() => fs.rmSync(cwd, { recursive: true, force: true }));
  const build = path.join(cwd, ".build");
  fs.mkdirSync(build);
  fs.writeFileSync(path.join(build, "indexnow-payload.json"), JSON.stringify({ urlList: [site+"/", site+"/new/"] }));
  function preview(xml) {
    fs.writeFileSync(path.join(build, "pre-deploy-sitemap.xml"), xml);
    return execFileSync(process.execPath, [fileURLToPath(new URL("./submit-indexnow.mjs", import.meta.url)), "--dry-run"], {
      cwd, encoding: "utf8", env: { ...process.env, INDEXNOW_BASE_SHA: "" }
    });
  }
  const root = "<url><loc>"+site+"/</loc></url>";
  assert.equal(preview("<urlset>"+root+"</urlset>").trim().split("\n").slice(-2).join("\n"), "IndexNow changed URL preview (1):\n"+site+"/new/");
  assert.match(preview("<urlset>"+root+"<url><loc>"+site+"/new/</loc></url></urlset>"), /no new URLs/);
  assert.match(preview("<html>Gateway error</html>"), /No full-site resubmission/);
});

test("archived article revisions map to existing canonical news URLs", async () => {
  const {archiveChangedFiles}=await import("./indexnow-changes.mjs");
  const result=archiveChangedFiles(["scripts/substack-archive/new-post.xml","scripts/substack-records/reviewed-post.xml","scripts/substack-archive/../unexpected.xml","scripts/other.mjs"]);
  assert.deepEqual(result,["news/new-post/index.html","news/reviewed-post/index.html"]);
  assert.deepEqual(changedUrls([site+"/news/new-post/"],[site+"/news/new-post/"],result),[site+"/news/new-post/"]);
});

test("fallback sitemap detects a revised article even without the previous Git SHA", async () => {
  const {sitemapRevisedArticles}=await import("./indexnow-changes.mjs");
  const row=(slug,date)=>`<url><loc>${site}/news/${slug}/</loc><lastmod>${date}</lastmod></url>`;
  assert.deepEqual(sitemapRevisedArticles(row("same","2026-12-29T00:00:00.000Z")+row("updated","2026-12-29T00:00:00.000Z"),row("same","2026-12-29T00:00:00.000Z")+row("updated","2026-12-30T11:00:00.000Z")),[site+"/news/updated/"]);
});
