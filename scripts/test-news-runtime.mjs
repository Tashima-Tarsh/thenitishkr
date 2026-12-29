import test from "node:test";
import assert from "node:assert/strict";
import { onRequest } from "../functions/[[path]].js";
test("news sitemap expires old and future entries without redeployment", async () => {
  const now = Date.now();
  const entry = (name, date) => `<url><loc>https://thenitishkr.in/news/${name}/</loc><news:news><news:publication_date>${new Date(date).toISOString()}</news:publication_date></news:news></url>`;
  const xml = `<urlset>${entry("recent", now - 3600000)}${entry("old", now - 49 * 3600000)}${entry("future", now + 3600000)}</urlset>`;
  const response = await onRequest({ request: new Request("https://thenitishkr.in/news-sitemap.xml"), next: async () => new Response(xml, { headers: { "content-type": "application/xml", "etag": "old" } }) });
  const body = await response.text();
  assert.match(body, /news\/recent\//);
  assert.doesNotMatch(body, /news\/(old|future)\//);
  assert.equal(response.headers.get("cache-control"), "no-store");
  assert.equal(response.headers.get("etag"), null);
});

test("legacy 404 URLs 301-redirect and retired /assets/records/ return 410 Gone", async () => {
  for (const [legacy, expected] of [
    ["/what-is-disha.html", "/disha/"],
    ["/authors/", "/authors/nitish-kumar/"],
    ["/record/medium-test-post", "/news/"],
    ["/research/gis-capacity-government-sector", "/research-datasets/"],
    ["/intelligence/documents/intelligence-report-visual/disha", "/disha/"],
  ]) {
    const res = await onRequest({ request: new Request("https://thenitishkr.in" + legacy), next: async () => new Response("miss", { status: 404 }) });
    assert.equal(res.status, 301, legacy);
    assert.equal(new URL(res.headers.get("location")).pathname, expected, legacy);
  }
  const gone = await onRequest({ request: new Request("https://thenitishkr.in/assets/records/intelligence/old.pdf"), next: async () => new Response("miss", { status: 404 }) });
  assert.equal(gone.status, 410);
});
