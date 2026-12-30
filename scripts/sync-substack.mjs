import { fileURLToPath } from "node:url";
import fs from "node:fs";
import path from "node:path";

const SUBSTACK_FEED = process.env.SUBSTACK_FEED_URL || "https://thenitishkr.substack.com/feed";
const SITE_ORIGIN = "https://thenitishkr.in";
const targetRoot = path.resolve(process.argv[2] || "dist");
const newsRoot = path.join(targetRoot, "news");

const recordsDir = fileURLToPath(new URL("./substack-records/", import.meta.url));
const editorial = {
  "the-silent-citizen-price-tag-patronage": {
    title: "India Data Leaks, Loan Apps, Pegasus, BJP Rule (2016–26)",
    description: "49 India data breaches (2016–2026): Aadhaar, CoWIN, ICMR, Chinese loan apps, Pegasus & digital arrest scams — primary sources and analysis by Nitish Kumar.",
    keywords: "India data breach chronology, Aadhaar data leak, CoWIN data leak, ICMR breach, Chinese loan apps India, Pegasus surveillance, digital arrest scam, CERT-In, DPDP Act, MeitY, political patronage, Nitish Kumar thenitishkr",
    coverSize: [1344, 721],
    coverAlt: "Editorial illustration referencing patronage, political accountability, and citizen data exposure in India",
    questions: [
      ["What does the 2016–2026 chronology cover?", "The article lists 49 entries across banking, telecom, healthcare, government, advertising technology, insurance and digital infrastructure in India."],
      ["How can readers check the chronology?", "The numbered links at the end of the article lead to the reports cited for individual entries. The political analysis is Nitish Kumar’s interpretation."]
    ]
  },
  "who-is-pappu-a-question-still-finding": {
    description: "An essay by Nitish Kumar (thenitishkr) examining political polarisation, public accountability, digital sovereignty and citizen dignity in India (2016–2026)."
  }
};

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
    .replace(/&#(\d+);/g, (_, n) => { const c = Number(n); return Number.isFinite(c) && c > 0 ? String.fromCodePoint(c) : ""; })
    .replace(/&#x([0-9a-f]+);/gi, (_, h) => { const c = parseInt(h, 16); return Number.isFinite(c) && c > 0 ? String.fromCodePoint(c) : ""; })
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

function upgradeSubstackImageUrl(url) {
  const s = String(url || "").trim();
  if (!s) return s;
  if (s.includes("substackcdn.com/image/fetch/") && !s.includes("/fetch/$s_")) {
    return s.replace(/\/image\/fetch\/[^/]+\//, "/image/fetch/w_1456,c_limit,f_auto,q_auto:best/");
  }
  return s;
}

function sanitizeSubstackBody(rawHtml, title) {
  let html = String(rawHtml || "")
    .replace(/<script[\s\S]*?<\/script>/gi, "")
    .replace(/<style[\s\S]*?<\/style>/gi, "")
    .replace(/<iframe[\s\S]*?<\/iframe>/gi, "")
    .replace(/<div[^>]*class=["'][^"']*subscription-widget[^"']*["'][^>]*>[\s\S]*?<\/div>\s*<\/div>/gi, "")
    .replace(/<form[\s\S]*?<\/form>/gi, "")
    .replace(/\son[a-z]+\s*=\s*["'][^"']*["']/gi, "");

  // Strip Substack editor data-attrs JSON bloat and fix truncated ORCID link text
  html = html.replace(/\sdata-attrs=["'][^"']*["']/gi, "").replace(/0009-0004-6840-446(?!3)/g, "0009-0004-6840-4463").replace(/\s*\+91-9082843142/g, "");
  // Ensure every <img> is high-res, crisp, and has width/height/alt/decoding
  html = html.replace(/<img\b([^>]*)>/gi, (full, attrs) => {
    let next = attrs.replace(/\ssrc=(["'])([^"']+)\1/i, (m, q, u) => ` src=${q}${upgradeSubstackImageUrl(u)}${q}`);
    if (!/\balt\s*=/i.test(next)) next += ` alt="${escHtml(title)}"`;
    if (!/\bloading\s*=/i.test(next)) next += ` loading="lazy"`;
    if (!/\bdecoding\s*=/i.test(next)) next += ` decoding="async"`;
    if (!/\swidth=["']\d+["']/i.test(next)) {
      next = next.replace(/\swidth=(["'])[^"']*\1/gi, "");
      next += ` width="1200"`;
    }
    if (!/\sheight=["']\d+["']/i.test(next)) {
      next = next.replace(/\sheight=(["'])[^"']*\1/gi, "");
      next += ` height="675"`;
    }
    if (!/\bstyle\s*=/i.test(next)) next += ` style="max-width:100%;height:auto;border-radius:10px;display:block;"`;
    return `<img${next}>`;
  });

  return html.replace(/<(\/?)h1\b/gi, "<$1h2").trim();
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

  const questions = editorial[slug]?.questions;
  if (questions) {
    schema["@graph"].find(node => node["@type"] === "FAQPage").mainEntity =
      questions.map(([name, text]) => ({ "@type": "Question", name, acceptedAnswer: { "@type": "Answer", text } }));
    schema["@graph"].find(node => node["@type"] === "NewsArticle").speakable.cssSelector = ["h1", ".dispatch-summary"];
  }
  return `<!doctype html>
<html lang="en-IN">
<head>
  <meta charset="utf-8">
  <meta name="viewport" content="width=device-width, initial-scale=1">
  <meta name="substack-sync" content="true">
  <link rel="icon" href="/favicon.ico?v=tnk-20261227" sizes="any">
  <link rel="icon" href="/assets/brand/favicon-64.png?v=tnk-20261227" type="image/png" sizes="64x64">
  <link rel="apple-touch-icon" href="/apple-touch-icon.png?v=tnk-20261227" sizes="180x180">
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
${editorial[slug]?.coverSize ? `  <meta property="og:image:width" content="${editorial[slug].coverSize[0]}">\r\n  <meta property="og:image:height" content="${editorial[slug].coverSize[1]}">\r\n  <meta property="og:image:alt" content="${escHtml(editorial[slug].coverAlt || title)}">\r\n` : ""}
  <meta property="article:author" content="https://thenitishkr.in/about/">
  <meta property="article:published_time" content="${escHtml(pubIso)}">
  <meta property="article:modified_time" content="${escHtml(pubIso)}">
  <meta name="twitter:card" content="summary_large_image">
  <meta name="twitter:site" content="@thenitishkr">
  <meta name="twitter:creator" content="@thenitishkr">
  <meta name="twitter:title" content="${escHtml(seoTitle)}">
  <meta name="twitter:description" content="${escHtml(description)}">
  <meta name="twitter:image" content="${escHtml(coverImg)}">
${editorial[slug]?.coverAlt ? `  <meta name="twitter:image:alt" content="${escHtml(editorial[slug].coverAlt)}">\r\n` : ""}
  <link rel="stylesheet" href="/styles/site.css?v=20260614nda">
  <link rel="stylesheet" href="/styles/editorial.css?v=20260614nda">
  <link rel="stylesheet" href="/styles/chrome.css?v=20261224-eseye">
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
    .substack-body.lead { max-width: none; overflow-wrap: anywhere; }
    .substack-body figure { margin: 24px 0; }
    .substack-body figcaption { color: #455265; font: 14px/1.55 system-ui,sans-serif; }
    .substack-body a, .substack-source-box a { text-decoration: underline; text-underline-offset: 3px; }
    .dispatch-summary { color: #334155; font-size: 19px; line-height: 1.55; }
    .substack-source-box details { margin-bottom: 16px; }
    .substack-source-box summary { cursor: pointer; font-weight: 700; }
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
  <div class="utility-bar" aria-label="Utility links">
    <div class="utility-bar__wrap">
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
      </div>
      ${!questions && !/^\s*(?:<p>\s*)?<img\b/i.test(bodyHtml) && coverImg ? `<figure style="margin:0 0 24px;"><img src="${escHtml(coverImg)}" alt="${escHtml(title)}" width="1408" height="768" fetchpriority="high" loading="eager" style="width:100%;height:auto;border-radius:10px;display:block;"></figure>` : ""}
      ${questions ? `<p class="dispatch-summary">${escHtml(description)}</p>` : ""}
      <div class="substack-body lead">
        ${bodyHtml}
      </div>
      ${questions ? `<section class="substack-source-box" aria-label="About the investigation">
        ${questions.map(([q,a]) => `<details><summary>${escHtml(q)}</summary><p>${escHtml(a)}</p></details>`).join("")}
        <a href="${escHtml(sourceUrl)}">Read the original on Substack</a>
      </section>` : ""}
    </article>
  </main>
  <footer class="site-footer">
    <div class="footer-wrap">
      <div class="footer-grid">
        <div>
          <div class="footer-brand">
            <img src="/assets/brand/thenitishkr-logo.png" alt="Nitish Kumar thenitishkr logo" width="48" height="48">
            <div>
              <strong>THENITISHKR</strong>
              <span>Research &middot; Evidence &middot; Intelligence</span>
            </div>
          </div>
          <p class="footer-desc">Independent public-interest research archive documenting digital governance, citizen data harm, and constitutional accountability in India.</p>
        </div>

        <div class="footer-col">
          <h3>Archive</h3>
          <ul>
            <li><a href="/intelligence/">Case Files</a></li>
            <li><a href="/disha/">DISHA 6.6</a></li>
            <li><a href="/article-12/">Article 12</a></li>
            <li><a href="/digital-constitutional-personhood/">Digital Personhood</a></li>
            <li><a href="/digital-arrest-data-harm/">Digital Arrest &amp; Data Harm</a></li>
            <li><a href="/research-datasets/">Source Register</a></li>
          </ul>
        </div>

        <div class="footer-col">
          <h3>Standards &amp; Reading</h3>
          <ul>
            <li><a href="/news/">News &amp; Analysis</a></li>
            <li><a href="/books/">Books</a></li>
            <li><a href="/statement/">Full Statement</a></li>
            <li><a href="/about/">About &amp; Credentials</a></li>
            <li><a href="/editorial-standards/">Editorial Standards</a></li>
            <li><a href="/contact/">Contact</a></li>
          </ul>
        </div>

        <div class="footer-col">
          <h3>Official Profiles</h3>
          <ul>
            <li><a href="https://medium.com/@thenitishkr" rel="me noopener noreferrer" target="_blank">Medium</a></li>
            <li><a href="https://www.amazon.com/author/nikukr" rel="me noopener noreferrer" target="_blank">Amazon Author</a></li>
            <li><a href="https://www.credly.com/users/nitish-kumar.57fd1000/badges" rel="me noopener noreferrer" target="_blank">Credly</a></li>
            <li><a href="https://www.instagram.com/thenitishkr" rel="me noopener noreferrer" target="_blank">Instagram</a></li>
            <li><a href="https://www.facebook.com/thenitishkr" rel="me noopener noreferrer" target="_blank">Facebook</a></li>
            <li><a href="https://www.reddit.com/user/Ok-File-6559/" rel="me noopener noreferrer" target="_blank">Reddit</a></li>
            <li><a href="https://www.quora.com/profile/Nitish-Kumar-11545" rel="me noopener noreferrer" target="_blank">Quora</a></li>
            <li><a href="https://wa.me/919142197135" rel="noopener noreferrer" target="_blank">WhatsApp Business</a></li>
          </ul>
        </div>
      </div>

      <div class="footer-bottom">
        <div class="footer-legal">
          <a href="/privacy-policy/">Privacy Policy</a>
          <a href="/terms/">Terms</a>
          <a href="/sitemap/">Research Index</a>
          <a href="/feed.xml">RSS Feed</a>
          <a data-share-x href="https://x.com/intent/tweet?url=https://thenitishkr.in/" target="_blank" rel="noopener noreferrer">Share on X</a>
          <a data-share-linkedin href="https://www.linkedin.com/sharing/share-offsite/?url=https://thenitishkr.in/" target="_blank" rel="noopener noreferrer">Share on LinkedIn</a>
          <button type="button" data-copy-link>Copy link</button>
          <span>&copy; 2026 Nitish Kumar (thenitishkr)</span>
        </div>

        <div class="footer-social" aria-label="Primary official profiles">
          <a href="https://x.com/thenitishkr" rel="me noopener noreferrer" target="_blank" aria-label="X" title="X">
            <svg viewBox="0 0 24 24" aria-hidden="true"><path d="M14.234 10.162 22.977 0h-2.072l-7.591 8.824L7.251 0H.258l9.168 13.343L.258 24H2.33l8.016-9.318L16.749 24h6.993zm-2.837 3.299-.929-1.329L3.076 1.56h3.182l5.965 8.532.929 1.329 7.754 11.09h-3.182z"/></svg>
          </a>
          <a href="https://www.linkedin.com/in/thenitishkr" rel="me noopener noreferrer" target="_blank" aria-label="LinkedIn" title="LinkedIn">
            <svg viewBox="0 0 24 24" aria-hidden="true"><path d="M20.447 20.452h-3.554v-5.569c0-1.328-.027-3.037-1.852-3.037-1.853 0-2.136 1.445-2.136 2.939v5.667H9.351V9h3.414v1.561h.046c.477-.9 1.637-1.85 3.37-1.85 3.601 0 4.267 2.37 4.267 5.455v6.286zM5.337 7.433c-1.144 0-2.063-.926-2.063-2.065 0-1.138.92-2.063 2.063-2.063 1.14 0 2.064.925 2.064 2.063 0 1.139-.925 2.065-2.064 2.065zm1.782 13.019H3.555V9h3.564v11.452zM22.225 0H1.771C.792 0 0 .774 0 1.729v20.542C0 23.227.792 24 1.771 24h20.451C23.2 24 24 23.227 24 22.271V1.729C24 .774 23.2 0 22.222 0h.003z"/></svg>
          </a>
          <a href="https://thenitishkr.substack.com" rel="me noopener noreferrer" target="_blank" aria-label="Substack" title="Substack">
            <svg viewBox="0 0 24 24" aria-hidden="true"><path d="M22.539 8.242H1.46V5.406h21.08v2.836zM1.46 10.812V24L12 18.11 22.54 24V10.812H1.46zM22.54 0H1.46v2.836h21.08V0z"/></svg>
          </a>
          <a href="https://github.com/Tashima-Tarsh" rel="me noopener noreferrer" target="_blank" aria-label="GitHub" title="GitHub">
            <svg viewBox="0 0 24 24" aria-hidden="true"><path d="M12 .297c-6.63 0-12 5.373-12 12 0 5.303 3.438 9.8 8.205 11.385.6.113.82-.258.82-.577 0-.285-.01-1.04-.015-2.04-3.338.724-4.042-1.61-4.042-1.61C4.422 18.07 3.633 17.7 3.633 17.7c-1.087-.744.084-.729.084-.729 1.205.084 1.838 1.236 1.838 1.236 1.07 1.835 2.809 1.305 3.495.998.108-.776.417-1.305.76-1.605-2.665-.3-5.466-1.332-5.466-5.93 0-1.31.465-2.38 1.235-3.22-.135-.303-.54-1.523.105-3.176 0 0 1.005-.322 3.3 1.23.96-.267 1.98-.399 3-.405 1.02.006 2.04.138 3 .405 2.28-1.552 3.285-1.23 3.285-1.23.645 1.653.24 2.873.12 3.176.765.84 1.23 1.91 1.23 3.22 0 4.61-2.805 5.625-5.475 5.92.42.36.81 1.096.81 2.22 0 1.606-.015 2.896-.015 3.286 0 .315.21.69.825.57C20.565 22.092 24 17.592 24 12.297c0-6.627-5.373-12-12-12"/></svg>
          </a>
          <a href="https://orcid.org/0009-0004-6840-4463" rel="me noopener noreferrer" target="_blank" aria-label="ORCID" title="ORCID">
            <svg viewBox="0 0 24 24" aria-hidden="true"><path d="M12 0C5.372 0 0 5.372 0 12s5.372 12 12 12 12-5.372 12-12S18.628 0 12 0zM7.369 4.378c.525 0 .947.431.947.947s-.422.947-.947.947a.95.95 0 0 1-.947-.947c0-.525.422-.947.947-.947zm-.722 3.038h1.444v10.041H6.647V7.416zm3.562 0h3.9c3.712 0 5.344 2.653 5.344 5.025 0 2.578-2.016 5.025-5.325 5.025h-3.919V7.416zm1.444 1.303v7.444h2.297c3.272 0 4.022-2.484 4.022-3.722 0-2.016-1.284-3.722-4.097-3.722h-2.222z"/></svg>
          </a>
          <a href="https://www.wikidata.org/wiki/Q140001166" rel="me noopener noreferrer" target="_blank" aria-label="Wikidata" title="Wikidata">
            <svg viewBox="0 0 24 24" aria-hidden="true"><path d="M0 4.583h1.028v14.834H0V4.583zm1.984 0H5.06v14.834H1.984V4.583zm4.032 0h3.075v14.834H6.016V4.583zm4.03 0h1.029v14.834h-1.028V4.583zm1.985 0h1.028v14.834h-1.028V4.583zm1.984 0h3.076v14.834h-3.076V4.583zm4.031 0h1.029v14.834h-1.029V4.583zm1.984 0h1.029v14.834H20.03V4.583zm1.985 0h1.985v14.834h-1.985V4.583z"/></svg>
          </a>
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

  // The live version wins. Keep reviewed entries available during feed outages
  // and after they roll out of the provider's recent-items window.
  if (fs.existsSync(recordsDir)) {
    for (const name of fs.readdirSync(recordsDir).filter(name => name.endsWith(".xml"))) {
      xml += "\n" + fs.readFileSync(path.join(recordsDir, name), "utf8");
    }
  }
  const seen = new Set();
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
    if (!slug || seen.has(slug)) continue;
    seen.add(slug);

    const rawPub = extractTag(block, "pubDate");
    const dt = rawPub ? new Date(rawPub) : new Date();
    const pubIso = Number.isNaN(dt.getTime()) ? new Date().toISOString() : dt.toISOString();
    const pubHuman = Number.isNaN(dt.getTime())
      ? "2026"
      : dt.toLocaleDateString("en-IN", { day: "numeric", month: "long", year: "numeric" });

    const rawDesc = stripTags(extractTag(block, "description"));
    const rawContent = extractTag(block, "content:encoded") || extractTag(block, "description");
    let bodyHtml = sanitizeSubstackBody(rawContent, title);
    if (editorial[slug]) {
      // Use the original signed image URLs, without the Substack zoom controls.
      bodyHtml = bodyHtml.replace(/<div class="captioned-image-container">[\s\S]*?<\/figure><\/div>/g, figure => {
        const img = figure.match(/<img\b[^>]*>/i)?.[0];
        const caption = figure.match(/<figcaption[^>]*>[\s\S]*?<\/figcaption>/i)?.[0] || "";
        if (!img) return figure;
        return "<figure>" + img.replace('loading="lazy"', figure.includes('fetchpriority="high"') ? 'loading="eager"' : 'loading="lazy"') + caption + "</figure>";
      });
    }
    const plainBody = stripTags(bodyHtml);
    const description = editorial[slug]?.description || clampText((rawDesc || plainBody || `${title} — analysis by Nitish Kumar (thenitishkr).`).replace(/["<>]/g, ""), 145);
    const seoTitle = editorial[slug]?.title || buildTitle(title);

    const enc = upgradeSubstackImageUrl(
      block.match(/<enclosure[^>]+url=["']([^"']+)["']/i)?.[1]
      || block.match(/<media:(?:content|thumbnail)[^>]+url=["']([^"']+)["']/i)?.[1]
      || rawContent.match(/<img[^>]+src=["']([^"']+)["']/i)?.[1]
      || `${SITE_ORIGIN}/assets/images/og/index.png`
    );

    const keywords = editorial[slug]?.keywords || `thenitishkr, Nitish Kumar thenitishkr, DISHA 6.6, ${title.toLowerCase().replace(/[^a-z0-9\s]+/g, " ").split(/\s+/).filter(w => w.length > 3).slice(0, 8).join(", ")}, India digital governance, Article 12`;

    const destDir = path.join(newsRoot, slug);
    const destFile = path.join(destDir, "index.html");

    let isCurated = false;
    if (fs.existsSync(destFile)) {
      const existing = fs.readFileSync(destFile, "utf8");
      if (!existing.includes('data-substack-sync="true"')) {
        isCurated = true;
        skippedExisting++;
      }
    }

    if (!isCurated) {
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
      synced++;
    }

    const cardImg = slug === "indias-hidden-puppet-cpgrams-cyber-warning"
      ? "https://thenitishkr.in/assets/images/news/indias-hidden-puppet-cover.jpg?v=20261227"
      : enc;
    syncedCards.push({ slug, title, pubHuman, pubIso, description, coverImg: cardImg });
  }


  syncedCards.sort((a, b) => Date.parse(b.pubIso) - Date.parse(a.pubIso));
  const newsIndexFile = path.join(newsRoot, "index.html");
  if (syncedCards.length && fs.existsSync(newsIndexFile)) {
    let idxHtml = fs.readFileSync(newsIndexFile, "utf8");
    const cardsHtml = syncedCards.map((c, idx) =>
      `        <article class="news-record-card news-record-card--lead reveal">
          <a class="news-record-image" href="/news/${escHtml(c.slug)}/"><img src="${escHtml(c.coverImg)}" alt="${escHtml(c.title)}" width="1408" height="768" loading="${idx === 0 ? "eager" : "lazy"}" decoding="async"${idx === 0 ? ' fetchpriority="high"' : ""}></a>
          <div class="news-record-body"><div class="news-record-meta"><span>Dispatch</span><time datetime="${escHtml(c.pubIso)}">${escHtml(c.pubHuman)}</time></div><h2><a href="/news/${escHtml(c.slug)}/">${escHtml(c.title)}</a></h2><p>${escHtml(c.description)}</p><a class="record-link" href="/news/${escHtml(c.slug)}/">Read the dispatch</a></div>
        </article>`
    ).join("\n");
    const sectionHtml = `<!-- SUBSTACK_ARCHIVE_INDEX_START -->\n${cardsHtml}\n        <!-- SUBSTACK_ARCHIVE_INDEX_END -->`;
    if (idxHtml.includes("<!-- SUBSTACK_ARCHIVE_INDEX_START -->")) {
      idxHtml = idxHtml.replace(/<!-- SUBSTACK_ARCHIVE_INDEX_START -->[\s\S]*?<!-- SUBSTACK_ARCHIVE_INDEX_END -->/, sectionHtml);
    }
    if (idxHtml.includes("<!-- NEWSROOM_BRIEFING_START -->") && syncedCards.length >= 2) {
      const briefHtml = `<!-- NEWSROOM_BRIEFING_START -->
        <a href="/news/${escHtml(syncedCards[0].slug)}/"><span>Latest investigation &middot; ${escHtml(syncedCards[0].pubHuman)}</span><strong>${escHtml(syncedCards[0].title)}</strong></a>
        <a href="/news/${escHtml(syncedCards[1].slug)}/"><span>Latest dispatch &middot; ${escHtml(syncedCards[1].pubHuman)}</span><strong>${escHtml(syncedCards[1].title)}</strong></a>
        <!-- NEWSROOM_BRIEFING_END -->`;
      idxHtml = idxHtml.replace(/<!-- NEWSROOM_BRIEFING_START -->[\s\S]*?<!-- NEWSROOM_BRIEFING_END -->/, briefHtml);
    }
    if (idxHtml.includes("<!-- LEAD_CTA_START -->")) {
      idxHtml = idxHtml.replace(
        /<!-- LEAD_CTA_START -->[\s\S]*?<!-- LEAD_CTA_END -->/,
        `<!-- LEAD_CTA_START --><a class="button" href="/news/${escHtml(syncedCards[0].slug)}/">Open lead investigation</a><!-- LEAD_CTA_END -->`
      );
    }
    fs.writeFileSync(newsIndexFile, idxHtml, "utf8");
    console.log(`Linked ${syncedCards.length} internal /news/ dispatches (newest first) in ${newsIndexFile}`);
  }

  console.log(`Synced ${synced} Substack article(s) into ${newsRoot} (preserved ${skippedExisting} curated page(s)).`);
}

await run();
