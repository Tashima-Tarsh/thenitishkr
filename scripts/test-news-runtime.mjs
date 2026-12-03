import test from "node:test";
import assert from "node:assert/strict";
import { readFile } from "node:fs/promises";
const source = await readFile(new URL("../functions/[[path]].js", import.meta.url), "utf8");
const { onRequest } = await import("data:text/javascript;base64," + Buffer.from(source).toString("base64"));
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
