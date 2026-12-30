import test from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
import path from "node:path";
import os from "node:os";
import { parseFeed, readArchive, refreshArchive, fetchSubstackFeed } from "./substack-archive.mjs";

const now = Date.parse("2026-12-30T12:00:00Z");
const item = (slug, body = "Original content", date = "Mon, 28 Dec 2026 12:00:00 GMT", host = "thenitishkr.substack.com") =>
  `<item><title><![CDATA[${slug}]]></title><link>https://${host}/p/${slug}</link><pubDate>${date}</pubDate><description><![CDATA[summary]]></description><content:encoded><![CDATA[<p>${body}</p>]]></content:encoded></item>`;
const feed = (...items) => `<?xml version="1.0"?><rss version="2.0" xmlns:content="http://purl.org/rss/1.0/modules/content/"><channel><title>Test archive</title>${items.join("")}</channel></rss>`;
function root(t) {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), "substack-archive-test-"));
  t.after(() => fs.rmSync(dir, {recursive:true,force:true}));
  fs.writeFileSync(path.join(dir, "substack-feed-cache.xml"), feed(item("old-post"),item("updated-post")));
  fs.mkdirSync(path.join(dir,"substack-records"));
  fs.writeFileSync(path.join(dir,"substack-records","reviewed-post.xml"),item("reviewed-post","Editorial review"));
  return dir;
}

test("new RSS window never removes prior articles and records revisions durably", t => {
  const dir = root(t);
  const rss = feed(item("new-post"),item("updated-post","Revised content"),item("reviewed-post","Unreviewed replacement"));
  const result = refreshArchive(dir,rss,{now});
  assert.deepEqual(result.changed, ["new-post","updated-post"]);
  assert.deepEqual(result.protected, ["reviewed-post"]);
  const records = readArchive(dir,{now});
  assert.deepEqual(records.map(r=>r.slug).sort(),["new-post","old-post","reviewed-post","updated-post"]);
  assert.match(records.find(r=>r.slug==="updated-post").block,/Revised content/);
  assert.match(records.find(r=>r.slug==="reviewed-post").block,/Editorial review/);
  assert.deepEqual(refreshArchive(dir,rss,{now}).changed,[]);
});

test("challenge pages, empty, malformed, unrelated, duplicate and future items fail before mutation", t => {
  const dir = root(t);
  const badFeeds = [
    "<html><title>Access denied</title></html>",feed(),feed(item("new-post")).replace("</rss>",""),
    feed(item("foreign","x",undefined,"example.com")),feed(item("duplicate"),item("duplicate")),
    feed(item("future","x","Fri, 01 Jan 2027 12:00:00 GMT")),
    feed(item("invalid","x","not-a-date")),
    feed(item("new-post")).replace("</item>","")
  ];
  for (const xml of badFeeds) assert.throws(()=>refreshArchive(dir,xml,{now}));
  assert.equal(fs.existsSync(path.join(dir,"substack-archive")),false);
  assert.equal(readArchive(dir,{now}).length,3);
});

test("CDATA content with item-like tags does not split records", () => {
  const records = parseFeed(feed(item("one","literal &lt;/item&gt; and <item> nested HTML </item>")),{now});
  assert.equal(records.length,1);
  assert.equal(records[0].slug,"one");
});

test("403 is explicit and never falls through to an external proxy", async () => {
  const urls=[];
  await assert.rejects(fetchSubstackFeed({fetchImpl: async url => {
    urls.push(url); return new Response("Access denied",{status:403});
  }}),/HTTP 403/);
  assert.deepEqual(urls,["https://thenitishkr.substack.com/feed"]);
});

test("HTTP 200 with HTML or cross-origin redirect is not accepted", async () => {
  await assert.rejects(fetchSubstackFeed({fetchImpl:async()=>new Response("<html>blocked</html>",{status:200,headers:{"content-type":"text/html"}})}),/RSS|XML/);
  await assert.rejects(fetchSubstackFeed({fetchImpl:async()=>new Response("",{status:302,headers:{location:"https://example.com/"}})}),/HTTP 302/);
});

test("a new article is rendered on an independent native URL and retained on the next release", async t => {
  const dir=root(t);
  const {renderArchive}=await import("./sync-substack.mjs");
  const body='<p>Original <strong>analysis</strong>.</p><table><tr><td>Record</td></tr></table><figure><img src="https://example.com/photo.jpg" alt="Evidence"><figcaption>Evidence caption</figcaption></figure><script>not-public</script><a href="javascript:alert(1)" onclick="bad()">label</a><img src="https://example.com/photo.jpg" onerror=bad()><div class="subscription-widget"><p>Subscribe widget</p></div>';
  refreshArchive(dir,feed(item("new-post",body)),{now});
  const out=path.join(dir,"output");
  renderArchive(out,dir,{now});
  const file=path.join(out,"news/new-post/index.html");
  const html=fs.readFileSync(file,"utf8");
  assert.match(html,/<link rel="canonical" href="https:\/\/thenitishkr\.in\/news\/new-post\/">/);
  assert.match(html,/<strong>analysis<\/strong>/);
  assert.match(html,/<td>Record<\/td>/);
  assert.match(html,/<figcaption>Evidence caption<\/figcaption>/);
  assert.doesNotMatch(html,/not-public|javascript:alert|onclick="bad|onerror=bad|Subscribe widget/);
  refreshArchive(dir,feed(item("new-post","Corrected article"),item("another-post")),{now:now+1000});
  refreshArchive(dir,feed(item("another-post")),{now:now+2000});
  fs.rmSync(out,{recursive:true,force:true});
  renderArchive(out,dir,{now:now+2000});
  const updated=fs.readFileSync(file,"utf8");
  assert.match(updated,/Corrected article/);
  assert.match(updated,/"datePublished":"2026-12-28T12:00:00.000Z"/);
  assert.match(updated,/"dateModified":"2026-12-30T12:00:01.000Z"/);
});

test("malformed nested XML and missing complete body fail before archive mutation", t => {
  const dir=root(t);
  assert.throws(()=>refreshArchive(dir,feed(item("new-post")).replace("</title>","</broken-title>"),{now}));
  assert.throws(()=>refreshArchive(dir,feed(item("new-post")).replace(/<content:encoded>[\s\S]*?<\/content:encoded>/,""),{now}));
  assert.equal(fs.existsSync(path.join(dir,"substack-archive")),false);
});
