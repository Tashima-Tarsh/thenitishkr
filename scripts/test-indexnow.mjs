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
