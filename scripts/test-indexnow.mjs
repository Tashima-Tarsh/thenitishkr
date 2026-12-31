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

test("fallback sitemap detects a revised article even without the previous Git SHA", async () => {
  const {sitemapRevisedArticles}=await import("./indexnow-changes.mjs");
  const row=(slug,date)=>`<url><loc>${site}/news/${slug}/</loc><lastmod>${date}</lastmod></url>`;
  assert.deepEqual(sitemapRevisedArticles(row("same","2026-12-29T00:00:00.000Z")+row("updated","2026-12-29T00:00:00.000Z"),row("same","2026-12-29T00:00:00.000Z")+row("updated","2026-12-30T11:00:00.000Z")),[site+"/news/updated/"]);
});

test("failed deployment recovery notifies removed URLs from the last verified release, not the currently live sitemap", t => {
  const cwd = fs.mkdtempSync(path.join(tmpdir(), "recovery-indexnow-"));
  t.after(() => fs.rmSync(cwd, { recursive: true, force: true }));
  const git = (...args) => execFileSync("git", args, { cwd, encoding: "utf8" }).trim();
  git("init", "-q");
  git("config", "user.email", "test@example.invalid");
  git("config", "user.name", "Test");
  function sitemap(urls) {
    return "<urlset>" + urls.map(u => "<url><loc>" + u + "</loc></url>").join("") + "</urlset>";
  }
  fs.writeFileSync(path.join(cwd, "sitemap.xml"), sitemap([site+"/",site+"/retired/"]));
  git("add", ".");
  git("commit", "-qm", "verified baseline");
  const verified = git("rev-parse", "HEAD");
  // The retired URL has already vanished from the temporarily deployed sitemap.
  // No page source changes are needed to retire a URL.
  fs.writeFileSync(path.join(cwd, "sitemap.xml"), sitemap([site+"/"]));
  git("commit", "-qam", "retire URL");
  fs.mkdirSync(path.join(cwd, ".build"));
  fs.writeFileSync(path.join(cwd,".build/pre-deploy-sitemap.xml"),sitemap([site+"/"]));
  fs.writeFileSync(path.join(cwd,".build/indexnow-payload.json"), JSON.stringify({
    key:"test-key", keyLocation:site+"/test-key.txt", host:"thenitishkr.in", urlList:[site+"/"]
  }));
  // Stub only network boundaries; exercise the real submit script and Git baseline lookup.
  const preload = path.join(cwd,"mock-network.mjs");
  fs.writeFileSync(preload, `import fs from "node:fs";
    globalThis.fetch = async (url, options) => {
      if (url.endsWith("/test-key.txt")) return new Response("test-key");
      if (url === "https://api.indexnow.org/indexnow") {
        fs.writeFileSync("notified.json", options.body);
        return new Response("", {status:200});
      }
      throw new Error("Unexpected network access " + url);
    };`);
  execFileSync(process.execPath, ["--import", preload, fileURLToPath(new URL("./submit-indexnow.mjs", import.meta.url))],
    {cwd, encoding:"utf8", env:{...process.env,INDEXNOW_BASE_SHA:verified}});
  assert.ok(fs.existsSync(path.join(cwd,"notified.json")), "recovery must notify the deletion");
  assert.deepEqual(JSON.parse(fs.readFileSync(path.join(cwd,"notified.json"))).urlList,[site+"/retired/"]);
});

test("schema-only changes to generated non-news pages are notified without resubmitting identical pages",t=>{
 const cwd=fs.mkdtempSync(path.join(tmpdir(),"generated-indexnow-"));
 t.after(()=>fs.rmSync(cwd,{recursive:true,force:true}));
 const git=(...args)=>execFileSync("git",args,{cwd,encoding:"utf8"}).trim();
 git("init","-q");git("config","user.email","test@example.invalid");git("config","user.name","Test");
 fs.mkdirSync(path.join(cwd,"scripts"));
 fs.writeFileSync(path.join(cwd,"scripts/apply-schema-harness.mjs"),"v1");
 const urls=[site+"/",site+"/intelligence/meity/"];
 fs.writeFileSync(path.join(cwd,"scripts/prepare-release.mjs"),`import fs from 'node:fs';
 fs.mkdirSync('dist/intelligence/meity',{recursive:true});fs.writeFileSync('dist/index.html','unchanged');
 fs.writeFileSync('dist/intelligence/meity/index.html',fs.readFileSync('scripts/apply-schema-harness.mjs'));
 fs.writeFileSync('dist/sitemap.xml',${JSON.stringify("<urlset>"+urls.map(u=>"<url><loc>"+u+"</loc></url>").join("")+"</urlset>")});`);
 git("add",".");git("commit","-qm","verified schema");const base=git("rev-parse","HEAD");
 fs.writeFileSync(path.join(cwd,"scripts/apply-schema-harness.mjs"),"v2");git("commit","-qam","revised schema");
 execFileSync(process.execPath,["scripts/prepare-release.mjs"],{cwd});
 fs.mkdirSync(path.join(cwd,".build"));fs.writeFileSync(path.join(cwd,".build/indexnow-payload.json"),JSON.stringify({urlList:urls}));
 const out=execFileSync(process.execPath,[fileURLToPath(new URL("./submit-indexnow.mjs",import.meta.url)),"--dry-run"],{cwd,encoding:"utf8",env:{...process.env,INDEXNOW_BASE_SHA:base}});
 assert.match(out,/IndexNow changed URL preview \(1\):/);assert.ok(out.trim().endsWith(site+"/intelligence/meity/"));
});
