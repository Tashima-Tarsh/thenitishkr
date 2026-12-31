import { SOURCE_PDF, serveSourcePdf } from "../lib/source-pdf.mjs";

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
  "/record/medium-india-s-unfinished-cyber-governance-investigation",
  "/record/medium-india-followed-the-money-he-followed-the-data",
  "/record/medium-supreme-court-seeks-examination-of-pil-on-india-s-digital-security-risks-additional-techni",
  "/security.txt",
  "/hi/future-lab",
  "/media/social-visibility",
  "/media",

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
  ["/research/gis-capacity-government-sector", "/bibliography/"],
  ["/research/physics-era-structure-interface", "/bibliography/"],
  ["/books.html/era-of-stupidity-citizen-not-found.html", "/books/"],
  ["/record/sitemap.xml", "/sitemap.xml"],
  ["/record/feed.xml", "/feed.xml"],
  ["/books/feed.xml", "/feed.xml"],
  ["/hi/supreme-court", "/intelligence/meity-digital-governance/"],
  ["/hi/about", "/about/"],
  ["/hi/governance-record/cmgrams", "/intelligence/cpgrams-closure-without-relief/"],
  ["/hi/research", "/research-datasets/"],

  ["/connect.html", "/about/#contact"],
  ["/connect", "/contact/"],
  ["/record.html", "/intelligence/"],
  ["/record", "/intelligence/"],
  ["/record/", "/intelligence/"],
  ["/record/intelligence", "/intelligence/"],
  ["/record/disha", "/disha/"],
  ["/record/public-records.html", "/research-datasets/"],
  ["/record/pmo-cpgrams", "/intelligence/pmo-grievance/"],
  ["/record/pmo-cpgrams.html", "/intelligence/pmo-grievance/"],
  ["/record/wp-crl-163-2026", "/intelligence/meity-digital-governance/"],
  ["/record/supreme-court", "/intelligence/meity-digital-governance/"],
  ["/chronicle.html", "/intelligence/"],
  ["/chronicle", "/intelligence/"],
  ["/what-is-disha.html", "/disha/"],
  ["/disha-intelligence-architecture", "/disha/"],
  ["/authors/", "/authors/nitish-kumar/"],
  ["/authors", "/authors/nitish-kumar/"],
  ["/what-is-cyber-evidence", "/digital-arrest-data-harm/evidence-checklist/"],
  ["/what-is-cyber-evidence.html", "/digital-arrest-data-harm/evidence-checklist/"],
  ["/cyber-evidence-record", "/digital-arrest-data-harm/evidence-checklist/"],
  ["/what-is-sleeping-guardians", "/books/"],
  ["/what-is-sleeping-guardians.html", "/books/"],
  ["/era-of-stupidity-citizen-not-found", "/books/"],
  ["/citizen-not-found", "/intelligence/citizen-not-found/"],
  ["/article-12-infected", "/article-12/"],
  ["/supreme-court-meity-dpdp-act", "/intelligence/meity-digital-governance/"],
  ["/wp-crl-163-2026", "/intelligence/meity-digital-governance/"],
  ["/digital-arrest-data-recovery-india", "/digital-arrest-data-harm/data-recovery/"],
  ["/nitish-kumar-thenitishkr-not-bihar-politician", "/about/"],
  ["/intelligence-ndma-disaster-governance", "/intelligence/ndma-disaster-governance/"],
  ["/intelligence-niti-aayog-certification-funds", "/intelligence/niti-aayog-certification-funds/"],
  ["/intelligence-odf-false-justification", "/intelligence/odf-false-justification/"],
  ["/intelligence-cpgrams-closure-without-relief", "/intelligence/cpgrams-closure-without-relief/"],
  ["/intelligence-letters-emails", "/intelligence/letters-emails/"],
  ["/intelligence-district-jamui-bihar", "/intelligence/district-jamui-bihar/"],
  ["/crime-annexures", "/intelligence/documents/"],
  ["/intelligence/documents/intelligence-report-visual/disha", "/disha/"],
  ["/intelligence/documents/intelligence-report-visual/article-12", "/article-12/"],
  ["/intelligence/documents/intelligence-report-visual/intelligence", "/intelligence/"],
  ["/intelligence-sir-constitutional-scam/article-12", "/article-12/"],
  ["/intelligence-sir-constitutional-scam/digital-constitutional-personhood", "/digital-constitutional-personhood/"],
]);

const PREFIX_REDIRECTS = [
  ["/books.html/", "/books/"],
];

function responseHeaders(extra = {}) {
  return {
    "x-robots-tag": "noindex, nofollow",
    ...extra,
  };
}

export async function onRequest(context) {
  const url = new URL(context.request.url);
  const path = url.pathname;

  const redirectTarget = REDIRECTS.get(path) || PREFIX_REDIRECTS.find(([prefix]) => path.startsWith(prefix))?.[1];

  if (url.hostname === "www.thenitishkr.in") {
    const dest = new URL(redirectTarget || "https://thenitishkr.in", "https://thenitishkr.in");
    if (!redirectTarget) {
      dest.pathname = path;
      dest.search = url.search;
    }
    if (
      !redirectTarget &&
      !dest.pathname.endsWith("/") &&
      !/\.[a-z0-9]{1,8}$/i.test(dest.pathname) &&
      !dest.pathname.startsWith("/api/") &&
      !dest.pathname.startsWith("/newsroom-admin")
    ) {
      dest.pathname += "/";
    }
    return new Response(null, {
      status: 301,
      headers: {
        Location: dest.toString(),
        "Strict-Transport-Security": "max-age=31536000; includeSubDomains",
      },
    });
  }

  // Serve only the explicitly published primary-source PDF. No retired routes are reopened.
  if (path === SOURCE_PDF.route) {
    return serveSourcePdf(context.request, request => context.env.ASSETS.fetch(request));
  }

  let decodedPath;
  try { decodedPath = decodeURIComponent(path).toLowerCase(); }
  catch { return new Response("Bad request", {status: 400}); }
  if (/^\/(?:newsroom-admin|api\/newsroom)(?:\/|$)/.test(decodedPath.replace(/\/+/g, "/"))) {
    return new Response("Editorial interface permanently retired. Articles remain available at /news/.", {
      status: 410, headers: responseHeaders({ "content-type": "text/plain; charset=UTF-8", "cache-control": "no-store" }),
    });
  }

  if (GONE_PATHS.has(path) || decodedPath.startsWith("/assets/records/") || (!redirectTarget && (decodedPath.startsWith("/hi/") || decodedPath.startsWith("/record/medium-") || decodedPath.startsWith("/research/")))) {
    return new Response(GONE_HTML, {
      status: 410,
      headers: responseHeaders({
        "content-type": "text/html; charset=UTF-8",
        "cache-control": "no-store",
      }),
    });
  }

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

