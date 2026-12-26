import fs from "node:fs";
import path from "node:path";

const SUBSTACK_FEED = process.env.SUBSTACK_FEED_URL || "https://thenitishkr.substack.com/feed";
const SITE_ORIGIN = "https://thenitishkr.in";
const targetRoot = path.resolve(process.argv[2] || "dist");
const newsRoot = path.join(targetRoot, "news");

function escHtml(str) {
  return String(str || "")
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;");
}

function stripTags(html) {
  return String(html || "")
    .replace(/<script[\s\S]*?<\/script>/gi, " ")
    .replace(/<style[\s\S]*?<\/style>/gi, " ")
    .replace(/<[^>]+>/g, " ")
    .replace(/&nbsp;/gi, " ")
    .replace(/&amp;/gi, "&")
    .replace(/&lt;/gi, "<")
    .replace(/&gt;/gi, ">")
    .replace(/&quot;/gi, '"')
    .replace(/&#39;/gi, "'")
    .replace(/\s+/g, " ")
    .trim();
}

function clampText(text, maxLen) {
  const clean = String(text || "").replace(/\s+/g, " ").trim();
  if (clean.length <= maxLen) return clean;
  const cut = clean.slice(0, maxLen - 1);
  const lastSpace = cut.lastIndexOf(" ");
  return (lastSpace > Math.floor(maxLen * 0.5) ? cut.slice(0, lastSpace) : cut).trim() + "…";
}

function buildTitle(rawTitle) {
  const clean = String(rawTitle || "").replace(/\s+/g, " ").trim();
  if (!clean) return "Dispatches | thenitishkr";
  if (/thenitishkr/i.test(clean) && clean.length <= 60) return clean;
  if ((clean + " | thenitishkr").length <= 60) return `${clean} | thenitishkr`;
  return clampText(clean, 60);
}

function extractTag(block, tag) {
  const m = block.match(
    new RegExp(`<${tag}[^>]*><!\\[CDATA\\[([\\s\\S]*?)\\]\\]><\\/${tag}>|<${tag}[^>]*>([\\s\\S]*?)<\\/${tag}>`, "i")
  );
  return m ? (m[1] ?? m[2] ?? "").trim() : "";
}

function sanitizeSubstackBody(rawHtml, title) {
  let html = String(rawHtml || "")
    .replace(/<script[\s\S]*?<\/script>/gi, "")
    .replace(/<style[\s\S]*?<\/style>/gi, "")
    .replace(/<iframe[\s\S]*?<\/iframe>/gi, "")
    .replace(/<div[^>]*class=["'][^"']*subscription-widget[^"']*["'][^>]*>[\s\S]*?<\/div>\s*<\/div>/gi, "")
    .replace(/<form[\s\S]*?<\/form>/gi, "")
    .replace(/\son[a-z]+\s*=\s*["'][^"']*["']/gi, "");

  // Strip Substack editor data-attrs JSON bloat
  html = html.replace(/\sdata-attrs=["'][^"']*["']/gi, "");
  // Ensure every <img> has an alt attribute and async lazy loading
  html = html.replace(/<img\b([^>]*)>/gi, (full, attrs) => {
    let next = attrs;
    if (!/\balt\s*=/i.test(next)) {
      next += ` alt="${escHtml(title)}"`;
    }
    if (!/\bloading\s*=/i.test(next)) {
      next += ` loading="lazy"`;
    }
    if (!/\bdecoding\s*=/i.test(next)) {
      next += ` decoding="async"`;
    }
    if (!/\swidth=["']\d+["']/i.test(next)) {
      next += ` width="1200"`;
    }
    if (!/\sheight=["']\d+["']/i.test(next)) {
      next += ` height="675"`;
    }
    if (!/\bwidth\s*=/i.test(next)) {
      next += ` width="1200"`;
    }
    if (!/\bheight\s*=/i.test(next)) {
      next += ` height="675"`;
    }
    return `<img${next}>`;
  });

  return html.trim();
}

function slugFromLink(link, title) {
  try {
    const u = new URL(link);
    const parts = u.pathname.split("/").filter(Boolean);
    const idx = parts.indexOf("p");
    const raw = idx >= 0 && parts[idx + 1] ? parts[idx + 1] : parts[parts.length - 1] || title;
    return raw.toLowerCase().replace(/[^a-z0-9-]+/g, "-").replace(/^-+|-+$/g, "").slice(0, 80);
  } catch {
    return String(title || "article").toLowerCase().replace(/[^a-z0-9-]+/g, "-").replace(/^-+|-+$/g, "").slice(0, 80);
  }
}

function renderArticlePage({ slug, title, seoTitle, description, keywords, pubIso, pubHuman, sourceUrl, coverImg, bodyHtml }) {
  const canonical = `${SITE_ORIGIN}/news/${slug}/`;
  const schema = {
    "@context": "https://schema.org",
    "@graph": [
      {
        "@type": "Person",
        "@id": `${SITE_ORIGIN}/about/#person`,
        name: "Nitish Kumar",
        alternateName: ["thenitishkr", "Nitish Kumar (thenitishkr)"],
        url: `${SITE_ORIGIN}/about/`,
        disambiguatingDescription: "Nitish Kumar (thenitishkr), independent public-interest researcher, author, National Cyber Security Scholar, and inventor of DISHA Intelligence 6.6; distinct from Nitish Kumar the Bihar politician.",
        sameAs: [
          "https://www.wikidata.org/wiki/Q140001166",
          "https://orcid.org/0009-0004-6840-4463",
          "https://www.linkedin.com/in/thenitishkr",
          "https://thenitishkr.substack.com/",
          "https://medium.com/@thenitishkr",
          "https://www.amazon.com/author/nikukr"
        ]
      },
      {
        "@type": "Organization",
        "@id": `${SITE_ORIGIN}/#organization`,
        name: "thenitishkr Public Interest Research Archive",
        url: `${SITE_ORIGIN}/`,
        founder: { "@id": `${SITE_ORIGIN}/about/#person` },
        publishingPrinciples: `${SITE_ORIGIN}/editorial-standards/`,
        logo: {
          "@type": "ImageObject",
          url: `${SITE_ORIGIN}/assets/brand/thenitishkr-logo.png`,
          width: 512,
          height: 512
        }
      },
      {
        "@type": "NewsArticle",
        "@id": `${canonical}#article`,
        headline: title,
        description,
        url: canonical,
        mainEntityOfPage: canonical,
        isBasedOn: sourceUrl,
        datePublished: pubIso,
        dateModified: pubIso,
        inLanguage: "en-IN",
        isAccessibleForFree: true,
        articleSection: "Dispatches & Analysis",
        author: { "@id": `${SITE_ORIGIN}/about/#person` },
        publisher: { "@id": `${SITE_ORIGIN}/#organization` },
        image: [coverImg],
        keywords,
        speakable: {
          "@type": "SpeakableSpecification",
          cssSelector: ["h1", ".lead"]
        }
      },
      {
        "@type": "BreadcrumbList",
        "@id": `${canonical}#breadcrumb`,
        itemListElement: [
          { "@type": "ListItem", position: 1, name: "Home", item: `${SITE_ORIGIN}/` },
          { "@type": "ListItem", position: 2, name: "News", item: `${SITE_ORIGIN}/news/` },
          { "@type": "ListItem", position: 3, name: title, item: canonical }
        ]
      },
      {
        "@type": "FAQPage",
        mainEntity: [
          {
            "@type": "Question",
            name: `What does "${title}" examine?`,
            acceptedAnswer: {
              "@type": "Answer",
              text: description
            }
          },
          {
            "@type": "Question",
            name: "Who authored this dispatch?",
            acceptedAnswer: {
              "@type": "Answer",
              text: "Nitish Kumar (thenitishkr), independent public-interest researcher, National Cyber Security Scholar, and inventor of DISHA Intelligence 6.6."
            }
          }
        ]
      }
    ]
  };

  return `<!doctype html>
<html lang="en-IN">
<head>
  <meta charset="utf-8">
  <meta name="viewport" content="width=device-width, initial-scale=1">
  <meta name="substack-sync" content="true">
  <link rel="icon" href="/favicon.ico?v=tnk-20260610" sizes="any">
  <link rel="icon" href="/assets/brand/favicon-64.png?v=tnk-20260610" type="image/png" sizes="64x64">
  <link rel="apple-touch-icon" href="/apple-touch-icon.png?v=tnk-20260610" sizes="180x180">
  <title>${escHtml(seoTitle)}</title>
  <meta name="description" content="${escHtml(description)}">
  <meta name="keywords" content="${escHtml(keywords)}">
  <meta name="robots" content="index, follow, max-snippet:-1, max-image-preview:large, max-video-preview:-1">
  <link rel="canonical" href="${escHtml(canonical)}">
  <link rel="alternate" type="application/rss+xml" title="thenitishkr research and evidence feed" href="https://thenitishkr.in/feed.xml">
  <meta property="og:type" content="article">
  <meta property="og:site_name" content="thenitishkr">
  <meta property="og:url" content="${escHtml(canonical)}">
  <meta property="og:title" content="${escHtml(seoTitle)}">
  <meta property="og:description" content="${escHtml(description)}">
  <meta property="og:image" content="${escHtml(coverImg)}">
  <meta property="article:author" content="https://thenitishkr.in/about/">
  <meta property="article:published_time" content="${escHtml(pubIso)}">
  <meta property="article:modified_time" content="${escHtml(pubIso)}">
  <meta name="twitter:card" content="summary_large_image">
  <meta name="twitter:site" content="@thenitishkr">
  <meta name="twitter:creator" content="@thenitishkr">
  <meta name="twitter:title" content="${escHtml(seoTitle)}">
  <meta name="twitter:description" content="${escHtml(description)}">
  <meta name="twitter:image" content="${escHtml(coverImg)}">
  <link rel="stylesheet" href="/styles/site.css?v=20260614nda">
  <link rel="stylesheet" href="/styles/editorial.css?v=20260614nda">
  <style>
    .substack-article { max-width: 820px; margin: 0 auto; padding: 36px 20px 64px; }
    .substack-article h1 { font-size: clamp(32px, 5vw, 54px); line-height: 1.06; color: #121821; margin: 12px 0 16px; }
    .substack-meta { display: flex; flex-wrap: wrap; gap: 10px 18px; font-size: 13px; color: #5a6577; font-weight: 600; margin-bottom: 24px; padding-bottom: 18px; border-bottom: 1px solid #dedede; }
    .substack-body { font-family: Georgia, "Times New Roman", serif; font-size: 18.5px; line-height: 1.8; color: #191919; }
    .substack-body p { margin: 0 0 18px; }
    .substack-body h2, .substack-body h3 { color: #121821; margin: 32px 0 14px; line-height: 1.2; }
    .substack-body img { max-width: 100%; height: auto; border-radius: 8px; margin: 18px 0; }
    .substack-body blockquote { margin: 22px 0; padding: 14px 18px; border-left: 4px solid #ce1c59; background: #f8f9fb; }
    .substack-source-box { margin-top: 36px; padding: 18px 20px; border: 1px solid #dedede; border-left: 4px solid #121821; background: #f8f9fb; border-radius: 6px; font-size: 14px; }
  </style>
  <script type="application/ld+json">${JSON.stringify(schema)}</script>
  <script>
    window.dataLayer = window.dataLayer || [];
    function gtag(){dataLayer.push(arguments);}
    gtag('consent', 'default', { ad_storage: 'denied', ad_user_data: 'denied', ad_personalization: 'denied', analytics_storage: 'granted' });
    gtag('set', 'ads_data_redaction', true);
    gtag('js', new Date());
    gtag('config', 'G-YJ314E1YHG', { allow_google_signals: false, allow_ad_personalization_signals: false });
    (function(){
      const load = () => {
        if (document.querySelector('script[data-analytics-loader="ga4"]')) return;
        const st = document.createElement('script');
        st.async = true;
        st.src = 'https://www.googletagmanager.com/gtag/js?id=G-YJ314E1YHG';
        st.setAttribute('data-analytics-loader', 'ga4');
        document.head.appendChild(st);
      };
      if ('requestIdleCallback' in window) requestIdleCallback(load, { timeout: 2500 });
      else window.addEventListener('load', () => setTimeout(load, 800), { once: true });
    })();
  </script>
</head>
<body data-substack-sync="true">
  <a href="#main-content" class="skip-link">Skip to main content</a>
  <div class="utility-bar">
    <div class="utility-bar__inner">
      <a href="/editorial-standards/">Editorial Standards</a>
      <a href="/research-datasets/">Source Register</a>
      <a href="/contact/">Contact</a>
      <span class="utility-bar__sep" aria-hidden="true"></span>
      <a href="/sitemap/">Research Index</a>
      <a href="/feed.xml">RSS</a>
    </div>
  </div>
  <header class="site-header">
    <nav class="nav" aria-label="Primary navigation">
      <a class="brand" href="/">
        <img class="brand__mark" src="/assets/brand/thenitishkr-logo.png" alt="Nitish Kumar thenitishkr logo" width="40" height="40">
        <span class="brand__text">
          <strong>THENITISHKR</strong>
          <span>Research &middot; Evidence &middot; Intelligence</span>
        </span>
      </a>
      <button class="menu-button" type="button" aria-label="Open menu" aria-expanded="false" data-menu-toggle><span></span><span></span><span></span></button>
      <div class="nav-links" data-nav-links><a href="/intelligence/">Investigations</a><a href="/disha/">DISHA 6.6</a><a href="/article-12/">Article 12</a><a href="/news/" aria-current="page">News</a><a href="/about/">About</a></div>
      <a class="nav-cta" href="/intelligence/">Open Archive <span aria-hidden="true">&rsaquo;</span></a>
    </nav>
  </header>
  <nav aria-label="Breadcrumb" class="breadcrumb-nav">
    <div class="breadcrumb"><a href="/">Home</a><span class="breadcrumb-sep" aria-hidden="true">&#8250;</span><a href="/news/">News</a><span class="breadcrumb-sep" aria-hidden="true">&#8250;</span><span aria-current="page">${escHtml(clampText(title, 48))}</span></div>
  </nav>
  <main id="main-content">
    <article class="substack-article">
      <p class="eyebrow">Dispatch &middot; thenitishkr</p>
      <h1>${escHtml(title)}</h1>
      <div class="substack-meta">
        <span>By <a href="/about/">Nitish Kumar (thenitishkr)</a></span>
        <time datetime="${escHtml(pubIso)}">${escHtml(pubHuman)}</time>
        <a href="${escHtml(sourceUrl)}" target="_blank" rel="noopener noreferrer">Original on Substack &nearr;</a>
      </div>
      <div class="substack-body lead">
        ${bodyHtml}
      </div>
      <aside class="substack-source-box">
        <strong>Syndicated Archive Record:</strong> Published by <a href="/about/">Nitish Kumar (thenitishkr)</a> and mirrored to the canonical <a href="/news/">thenitishkr.in News Archive</a> for permanent citation and search indexing. <a href="${escHtml(sourceUrl)}" target="_blank" rel="noopener noreferrer">Read original Substack edition &nearr;</a>.
      </aside>
    </article>
  </main>
  <footer class="site-footer">
    <div class="footer-wrap">
      <div class="footer-bottom">
        <p>&copy; 2026 Nitish Kumar (thenitishkr). Independent public-interest research archive.</p>
        <div class="footer-legal">
          <a href="/privacy-policy/">Privacy Policy</a>
          <a href="/terms/">Terms</a>
          <a href="/sitemap/">Research Index</a>
          <a href="/feed.xml">RSS Feed</a>
        </div>
      </div>
    </div>
  </footer>
  <script src="/assets/js/site.js?v=20260613" defer></script>
</body>
</html>`;
}

async function run() {
  let xml = "";
  const headers = {
    "User-Agent": "Mozilla/5.0 (X11; Linux x86_64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/131.0.0.0 Safari/537.36",
    "Accept": "application/rss+xml, application/xml, text/xml;q=0.9, */*;q=0.8",
    "Accept-Language": "en-US,en;q=0.9",
  };
  try {
    const res = await fetch(SUBSTACK_FEED, { headers, signal: AbortSignal.timeout(15000) });
    if (!res.ok) throw new Error(`HTTP ${res.status}`);
    xml = await res.text();
  } catch (err) {
    try {
      const { execFileSync } = await import("node:child_process");
      xml = execFileSync("curl", ["-fsSL", "--max-time", "15", "-A", headers["User-Agent"], "-H", "Accept: application/rss+xml,application/xml,text/xml", SUBSTACK_FEED], { encoding: "utf8" });
    } catch {
      try {
        const proxyRes = await fetch(`https://api.allorigins.win/raw?url=${encodeURIComponent(SUBSTACK_FEED)}`, { signal: AbortSignal.timeout(15000) });
        if (!proxyRes.ok) throw new Error(`Proxy HTTP ${proxyRes.status}`);
        xml = await proxyRes.text();
      } catch {
        const cachePath = path.join(path.dirname(new URL(import.meta.url).pathname.replace(/^\/([A-Za-z]:)/, "$1")), "substack-feed-cache.xml");
        if (fs.existsSync(cachePath)) {
          xml = fs.readFileSync(cachePath, "utf8");
          console.log("Using cached Substack feed fallback (" + cachePath + ")");
        } else {
          console.warn(`Substack sync skipped (feed unreachable): ${err.message}`);
          return;
        }
      }
    }
  }

  const itemMatches = [...xml.matchAll(/<item>([\s\S]*?)<\/item>/gi)];
  let synced = 0;
  let skippedExisting = 0;
  const syncedCards = [];

  for (const m of itemMatches) {
    const block = m[1];
    const title = stripTags(extractTag(block, "title"));
    const link = extractTag(block, "link").trim();
    if (!title || !link) continue;

    const slug = slugFromLink(link, title);
    if (!slug) continue;

    const destDir = path.join(newsRoot, slug);
    const destFile = path.join(destDir, "index.html");

    if (fs.existsSync(destFile)) {
      const existing = fs.readFileSync(destFile, "utf8");
      if (!existing.includes('data-substack-sync="true"')) {
        skippedExisting++;
        continue;
      }
    }

    const rawPub = extractTag(block, "pubDate");
    const dt = rawPub ? new Date(rawPub) : new Date();
    const pubIso = Number.isNaN(dt.getTime()) ? new Date().toISOString() : dt.toISOString();
    const pubHuman = Number.isNaN(dt.getTime())
      ? "2026"
      : dt.toLocaleDateString("en-IN", { day: "numeric", month: "long", year: "numeric" });

    const rawDesc = stripTags(extractTag(block, "description"));
    const rawContent = extractTag(block, "content:encoded") || extractTag(block, "description");
    const bodyHtml = sanitizeSubstackBody(rawContent, title);
    const plainBody = stripTags(bodyHtml);
    const description = clampText((rawDesc || plainBody || `${title} — analysis by Nitish Kumar (thenitishkr).`).replace(/["<>]/g, ""), 145);
    const seoTitle = buildTitle(title);

    const enc = block.match(/<enclosure[^>]+url=["']([^"']+)["']/i)?.[1]
      || block.match(/<media:(?:content|thumbnail)[^>]+url=["']([^"']+)["']/i)?.[1]
      || rawContent.match(/<img[^>]+src=["']([^"']+)["']/i)?.[1]
      || `${SITE_ORIGIN}/assets/images/og/index.png`;

    const keywords = `thenitishkr, Nitish Kumar thenitishkr, DISHA 6.6, ${title.toLowerCase().replace(/[^a-z0-9\s]+/g, " ").split(/\s+/).filter(w => w.length > 3).slice(0, 8).join(", ")}, India digital governance, Article 12`;

    fs.mkdirSync(destDir, { recursive: true });
    fs.writeFileSync(
      destFile,
      renderArticlePage({
        slug,
        title,
        seoTitle,
        description,
        keywords,
        pubIso,
        pubHuman,
        sourceUrl: link,
        coverImg: enc,
        bodyHtml: bodyHtml || `<p>${escHtml(description)}</p>`,
      }),
      "utf8"
    );
    syncedCards.push({ slug, title, pubHuman, pubIso, description });
    synced++;
  }


  const newsIndexFile = path.join(newsRoot, "index.html");
  if (syncedCards.length && fs.existsSync(newsIndexFile)) {
    let idxHtml = fs.readFileSync(newsIndexFile, "utf8");
    const cardsHtml = syncedCards.map(c =>
      `        <article class="publication-card reveal"><div class="publication-body"><span class="publication-meta">Dispatch &middot; <time datetime="${escHtml(c.pubIso)}">${escHtml(c.pubHuman)}</time></span><h3><a href="/news/${escHtml(c.slug)}/">${escHtml(c.title)}</a></h3><p>${escHtml(c.description)}</p></div></article>`
    ).join("\n");
    const sectionHtml = `<!-- SUBSTACK_ARCHIVE_INDEX_START -->
    <section class="section" id="dispatches-archive" aria-labelledby="dispatches-archive-title">
      <div class="section-head reveal">
        <div><p class="eyebrow">Indexed Archive Dispatches</p><h2 id="dispatches-archive-title">Full Dispatches Hosted on thenitishkr.in</h2></div>
      </div>
      <div class="publication-grid">
${cardsHtml}
      </div>
    </section>
    <!-- SUBSTACK_ARCHIVE_INDEX_END -->`;
    if (idxHtml.includes("<!-- SUBSTACK_ARCHIVE_INDEX_START -->")) {
      idxHtml = idxHtml.replace(/<!-- SUBSTACK_ARCHIVE_INDEX_START -->[\s\S]*?<!-- SUBSTACK_ARCHIVE_INDEX_END -->/, sectionHtml);
    } else if (idxHtml.includes("<!-- SUBSTACK_ARCHIVE_INDEX -->")) {
      idxHtml = idxHtml.replace("<!-- SUBSTACK_ARCHIVE_INDEX -->", sectionHtml);
    }
    fs.writeFileSync(newsIndexFile, idxHtml, "utf8");
    console.log(`Linked ${syncedCards.length} internal /news/ dispatches in ${newsIndexFile}`);
  }

  console.log(`Synced ${synced} Substack article(s) into ${newsRoot} (preserved ${skippedExisting} curated page(s)).`);
}

await run();
