import { onRequest as newsroomPage } from '../scripts/newsroom-page.mjs';

const GONE_HTML = `<!doctype html>
<html lang="en-IN">
<head>
  <meta charset="utf-8">
  <meta name="viewport" content="width=device-width, initial-scale=1">
  <meta name="robots" content="noindex, nofollow">
  <title>Record Permanently Removed | thenitishkr</title>
  <meta name="description" content="This record has been permanently removed from the thenitishkr public-interest archive.">
  <link rel="stylesheet" href="/styles/site.css">
  <link rel="stylesheet" href="/styles/editorial.css">
</head>
<body>
  <main class="section not-found-page">
    <p class="eyebrow">Archive notice</p>
    <h1>Record permanently removed.</h1>
    <p class="lead">This file has been permanently retired from the public archive. It is no longer available and will not be restored.</p>
    <div class="hero-actions"><a class="button" href="/">Home</a><a class="button secondary" href="/intelligence/">Intelligence Archive</a></div>
  </main>
</body>
</html>`;

const GONE_PATHS = new Set([
  "/EVIDENCE-INVENTORY.md",
  "/media/",
  "/media/index.html",
  "/media.html",
  "/disha/release-notes/",
  "/disha/release-notes/index.html",
  "/assets/records/intelligence/mity2.pdf",
  "/assets/records/intelligence/pil-annexure-book-evidence-traced-final.pdf",
  "/assets/records/intelligence/master-forensic-jamtara-digital-arrest-record-2012-2026.pdf",
  "/assets/records/intelligence/wrt-crl-pil-1632026-2.pdf",
]);

const REDIRECTS = new Map([
  ["/connect.html", "/about/#contact"],
  ["/record.html", "/intelligence/"],
  ["/chronicle.html", "/intelligence/"],
]);

function responseHeaders(extra = {}) {
  return {
    "x-robots-tag": "noindex, nofollow",
    ...extra,
  };
}

export async function onRequest(context) {
  const url = new URL(context.request.url);
  const path = url.pathname;

  if (url.hostname === "www.thenitishkr.in") {
    url.hostname = "thenitishkr.in";
    url.protocol = "https:";
    return Response.redirect(url.toString(), 301);
  }

  let decodedPath;
  try { decodedPath = decodeURIComponent(path).toLowerCase(); }
  catch { return new Response("Bad request", {status: 400}); }
  if (/^\/newsroom-admin(?:\/|$)/.test(decodedPath.replace(/\/+/g, "/"))) return newsroomPage(context);

  if (GONE_PATHS.has(path)) {
    return new Response(GONE_HTML, {
      status: 410,
      headers: responseHeaders({
        "content-type": "text/html; charset=UTF-8",
        "cache-control": "no-store",
      }),
    });
  }

  const redirectTarget = REDIRECTS.get(path);
  if (redirectTarget) {
    return Response.redirect(new URL(redirectTarget, url.origin).toString(), 301);
  }

  // A static build can outlive the 48-hour publication window.
  if (path === "/news-sitemap.xml" && context.request.method === "GET") {
    const response = await context.next();
    if (!response.ok) return response;
    const now = Date.now();
    const xml = (await response.text()).replace(/<url>\s*([\s\S]*?)<\/url>/g, (entry) => {
      const published = entry.match(/<news:publication_date>([^<]+)<\/news:publication_date>/)?.[1];
      const time = Date.parse(published);
      return Number.isFinite(time) && time <= now && time >= now - 48 * 60 * 60 * 1000 ? entry : "";
    });
    const headers = new Headers(response.headers);
    for (const name of ["content-length", "content-encoding", "etag", "last-modified"]) headers.delete(name);
    headers.set("cache-control", "no-store");
    return new Response(xml, { status: response.status, headers });
  }

  return context.next();
}

