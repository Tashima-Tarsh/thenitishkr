import fs from "node:fs";
import path from "node:path";

const siteRoot = path.resolve("site");
const CHROME_HREF = "/styles/chrome.css?v=20261224-eseye";

const NAV_ITEMS = [
  { href: "/intelligence/", label: "Investigations", match: /^\/intelligence(\/|$)|^\/research-datasets(\/|$)|^\/digital-arrest-data-harm(\/|$)/ },
  { href: "/disha/", label: "DISHA 6.6", match: /^\/disha(\/|$)/ },
  { href: "/article-12/", label: "Article 12", match: /^\/article-12(\/|$)|^\/digital-constitutional-personhood(\/|$)/ },
  { href: "/news/", label: "News", match: /^\/news(\/|$)/ },
  { href: "/about/", label: "About", match: /^\/about(\/|$)|^\/authors(\/|$)|^\/books(\/|$)|^\/statement(\/|$)|^\/contact(\/|$)/ },
];

function buildHeader(urlPath) {
  const navLinks = NAV_ITEMS.map((item) => {
    const active = item.match.test(urlPath) ? ' aria-current="page"' : "";
    return `<a href="${item.href}"${active}>${item.label}</a>`;
  }).join("");

  return `<div class="utility-bar" aria-label="Utility links">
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
      <div class="nav-links" data-nav-links>${navLinks}</div>
      <a class="nav-cta" href="/intelligence/">Open Archive <span aria-hidden="true">&rsaquo;</span></a>
    </nav>
  </header>`;
}

const UNIFIED_FOOTER = `<footer class="site-footer">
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
  </footer>`;

function walk(dir) {
  return fs.readdirSync(dir, { withFileTypes: true }).flatMap((entry) => {
    const abs = path.join(dir, entry.name);
    if (entry.isDirectory()) {
      if (entry.name === "newsroom-admin" || entry.name === "assets") return [];
      return walk(abs);
    }
    return entry.isFile() && entry.name.endsWith(".html") ? [abs] : [];
  });
}

let updated = 0;
for (const file of walk(siteRoot)) {
  const rel = path.relative(siteRoot, file).replaceAll("\\", "/");
  if (rel === "index.html") continue;

  let html = fs.readFileSync(file, "utf8");
  if (!/<header\s+class="site-header"[\s\S]*?<\/header>/i.test(html)) continue;
  if (!/<footer\s+class="site-footer"[\s\S]*?<\/footer>/i.test(html)) continue;

  const urlPath = rel.endsWith("/index.html") ? `/${rel.slice(0, -10)}` : `/${rel}`;

  // Remove any previously injected utility-bar before replacing header
  html = html.replace(/<div\s+class="utility-bar"[^>]*>[\s\S]*?<\/div>\s*<\/div>\s*/i, "");
  html = html.replace(/<header\s+class="site-header"[\s\S]*?<\/header>/i, buildHeader(urlPath));
  html = html.replace(/<footer\s+class="site-footer"[\s\S]*?<\/footer>/i, UNIFIED_FOOTER);

  // Update theme-color
  html = html.replace(
    /<meta\s+name="theme-color"\s+content="[^"]*"/i,
    '<meta name="theme-color" content="#181544"',
  );

  // Inject chrome.css cleanly as the final stylesheet before </head>
  html = html.replace(/\s*<link\s+rel="stylesheet"\s+href="\/styles\/chrome\.css[^"]*">/gi, "");
  html = html.replace(
    /<\/head>/i,
    `  <link rel="stylesheet" href="${CHROME_HREF}">\n</head>`,
  );

  fs.writeFileSync(file, html, "utf8");
  updated += 1;
}

console.log(`Unified header, footer, and chrome.css across ${updated} pages.`);
