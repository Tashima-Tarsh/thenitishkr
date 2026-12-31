import fs from "node:fs";
import path from "node:path";

const root = process.cwd();
const site = "https://thenitishkr.in";
const ignoredDirs = new Set([".git", ".github", "audit", "dist", "node_modules", "scripts"]);

const person = {
  "@type": "Person",
  "@id": `${site}/about/#person`,
  name: "Nitish Kumar",
  alternateName: ["thenitishkr", "Nitish Kumar (thenitishkr)"],
  url: `${site}/about/`,
  image: `${site}/assets/images/about-portrait.jpg`,
  jobTitle: [
    "Independent Public-Interest Researcher",
    "Author",
    "National Cyber Security Scholar",
    "Inventor of DISHA Intelligence 6.6",
  ],
  nationality: { "@type": "Country", name: "India" },
  identifier: [
    {
      "@type": "PropertyValue",
      propertyID: "ORCID",
      value: "0009-0004-6840-4463",
      url: "https://orcid.org/0009-0004-6840-4463",
    },
    {
      "@type": "PropertyValue",
      propertyID: "Wikidata",
      value: "Q140001166",
      url: "https://www.wikidata.org/wiki/Q140001166",
    },
  ],
  sameAs: [
    "https://orcid.org/0009-0004-6840-4463",
    "https://www.wikidata.org/wiki/Q140001166",
    "https://x.com/thenitishkr",
    "https://www.linkedin.com/in/thenitishkr",
    "https://in.linkedin.com/in/thenitishkr",

    "https://medium.com/@thenitishkr",
    "https://github.com/Tashima-Tarsh",
    "https://www.instagram.com/thenitishkr",
    "https://www.facebook.com/thenitishkr",
    "https://www.reddit.com/user/Ok-File-6559/",
    "https://www.quora.com/profile/Nitish-Kumar-11545",
    "https://www.amazon.com/author/nikukr",
  ],
  disambiguatingDescription:
    "Nitish Kumar (thenitishkr), independent public-interest researcher, author, National Cyber Security Scholar, and inventor of DISHA Intelligence 6.6; distinct from Nitish Kumar the Bihar politician.",
  knowsAbout: [
    "DISHA Intelligence 6.6",
    "DISHA Intelligence Architecture",
    "Article 12 constitutional accountability",
    "Digital Constitutional Personhood",
    "Digital governance",
    "Citizen-data harm",
    "Public records",
    "Evidence intelligence",
    "Cyber defence",
  ],
};

const website = {
  "@type": "WebSite",
  "@id": `${site}/#website`,
  name: "thenitishkr",
  alternateName: ["Nitish Kumar", "thenitishkr.in", "DISHA Intelligence 6.6"],
  url: `${site}/`,
  inLanguage: "en-IN",
  publisher: { "@id": `${site}/about/#person` },
};

function walk(dir) {
  return fs.readdirSync(dir, { withFileTypes: true }).flatMap((entry) => {
    if (entry.name.startsWith(".") || ignoredDirs.has(entry.name)) return [];
    const absolute = path.join(dir, entry.name);
    if (entry.isDirectory()) return walk(absolute);
    return entry.isFile() && entry.name === "index.html" ? [absolute] : [];
  });
}

function rel(file) {
  return path.relative(root, file).replaceAll("\\", "/");
}

function canonicalFor(file) {
  const relative = rel(file);
  return relative === "index.html"
    ? `${site}/`
    : `${site}/${relative.replace(/\/index\.html$/, "")}/`;
}

function text(value) {
  return String(value || "").replace(/<[^>]+>/g, " ").replace(/\s+/g, " ").trim();
}

function match(html, pattern) {
  return html.match(pattern)?.[1]?.trim() || "";
}

function titleFor(html, file) {
  return text(
    metaContent(html, "property", "og:title") ||
      match(html, /<title>([\s\S]*?)<\/title>/i) ||
      path.basename(path.dirname(file)),
  );
}

function descriptionFor(html) {
  return text(metaContent(html, "name", "description"));
}

function metaContent(html, attr, value) {
  const tag = html.match(new RegExp(`<meta\\s+[^>]*\\b${attr}=["']${value}["'][^>]*>`, "i"))?.[0] || "";
  return tag.match(/\bcontent=(["'])(.*?)\1/i)?.[2] || "";
}

function h1For(html) {
  return text(match(html, /<h1[^>]*>([\s\S]*?)<\/h1>/i));
}

function dateFrom(html, key) {
  return (
    match(html, new RegExp(`"${key}"\\s*:\\s*"([^"]+)"`, "i")) ||
    match(html, /<meta\s+property=["']article:modified_time["']\s+content=["']([^"']+)["']/i) ||
    ""
  );
}

function isNoindex(html) {
  return /<meta\s+name=["']robots["']\s+content=["'][^"']*noindex/i.test(html);
}

function pageType(canonical, html) {
  const slug = new URL(canonical).pathname;
  if (slug === "/news/governance-monitor/") return "WebPage";
  if (slug.startsWith("/news/") && slug !== "/news/") return "NewsArticle";
  if (slug.startsWith("/intelligence/documents/")) return "DigitalDocument";
  if (slug.startsWith("/intelligence/") && slug !== "/intelligence/") return "Report";
  if (slug.startsWith("/disha/") && slug !== "/disha/") return "TechArticle";
  if (slug.startsWith("/article-12/") || slug.startsWith("/digital-constitutional-personhood/")) {
    return "ScholarlyArticle";
  }
  if (/"@type"\s*:\s*"FAQPage"/i.test(html)) return "WebPage";
  return "WebPage";
}

function breadcrumbName(segment) {
  const names = {
    disha: "DISHA",
    intelligence: "Intelligence",
    news: "News",
    "article-12": "Article 12",
    "digital-constitutional-personhood": "Digital Constitutional Personhood",
    "digital-arrest-data-harm": "Digital Arrest and Data Harm",
    documents: "Documents",
    about: "About",
    books: "Books",
    bibliography: "Bibliography",
  };
  return names[segment] || segment
    .split("-")
    .map((part) => part.charAt(0).toUpperCase() + part.slice(1))
    .join(" ");
}

function breadcrumb(canonical, title) {
  const pathname = new URL(canonical).pathname.replace(/^\/|\/$/g, "");
  const segments = pathname ? pathname.split("/") : [];
  const items = [{ "@type": "ListItem", position: 1, name: "Home", item: `${site}/` }];
  let current = "";
  segments.forEach((segment, index) => {
    current += `/${segment}`;
    items.push({
      "@type": "ListItem",
      position: index + 2,
      name: index === segments.length - 1 ? title : breadcrumbName(segment),
      item: `${site}${current}/`,
    });
  });
  return {
    "@type": "BreadcrumbList",
    "@id": `${canonical}#breadcrumb`,
    itemListElement: items,
  };
}

function imageFor(html) {
  const src =
    match(html, /<meta\s+property=["']og:image["']\s+content=["']([^"']+)["']/i) ||
    match(html, /<img\b[^>]*\bsrc=["']([^"']+)["']/i);
  if (!src) return "";
  if (/^https?:\/\//i.test(src)) return src;
  if (src.startsWith("/")) return `${site}${src.split(/[?#]/, 1)[0]}`;
  return "";
}

function pageNode(type, canonical, title, description, html) {
  const base = {
    "@type": type,
    "@id": `${canonical}#schema-harness-page`,
    url: canonical,
    name: title,
    headline: h1For(html) || title,
    description,
    inLanguage: "en-IN",
    isPartOf: { "@id": `${site}/#website` },
    mainEntityOfPage: canonical,
    author: { "@id": `${site}/about/#person` },
    publisher: { "@id": `${site}/about/#person` },
    breadcrumb: { "@id": `${canonical}#breadcrumb` },
    isAccessibleForFree: true,
    speakable: {
      "@type": "SpeakableSpecification",
      cssSelector: ["h1", "main p:first-of-type"],
    },
  };
  const published = dateFrom(html, "datePublished");
  const modified = dateFrom(html, "dateModified");
  if (published) base.datePublished = published;
  if (modified || published) base.dateModified = modified || published;
  const image = imageFor(html);
  if (image) base.image = image;
  if (type === "DigitalDocument") {
    base.encodingFormat = "text/html";
  }
  return base;
}

function ensureSpeakable(html) {
  if (/SpeakableSpecification|"speakable"/i.test(html)) return html;
  let injected = false;
  return html.replace(
    /(<script\b[^>]*type=["']application\/ld\+json["'][^>]*>)([\s\S]*?)(<\/script>)/gi,
    (full, open, body, close) => {
      if (injected) return full;
      try {
        const parsed = JSON.parse(body);
        const nodes = parsed["@graph"] || [parsed];
        const target = nodes.find((n) => {
          const ts = Array.isArray(n?.["@type"]) ? n["@type"] : [n?.["@type"]];
          return ts.some((t) => /^(WebPage|AboutPage|ProfilePage|CollectionPage|Article|NewsArticle|ReportageNewsArticle|AnalysisNewsArticle|TechArticle|ScholarlyArticle|Report|DigitalDocument|DefinedTermSet)$/.test(t));
        });
        if (!target || target.speakable) return full;
        target.speakable = {
          "@type": "SpeakableSpecification",
          cssSelector: ["h1", "main p:first-of-type"],
        };
        injected = true;
        return `${open}${JSON.stringify(parsed)}${close}`;
      } catch {
        return full;
      }
    },
  );
}

// Normalize only the first-party WebSite identity. The site's sitemap is a
// static list, not a search endpoint, so it must not advertise a SearchAction.
function normalizeWebsiteSchemas(html) {
  return html.replace(
    /(<script\b[^>]*type=["']application\/ld\+json["'][^>]*>)([\s\S]*?)(<\/script>)/gi,
    (full, open, body, close) => {
      try {
        const parsed = JSON.parse(body);
        let changed = false;
        const unsupportedSearch = action => {
          const types = [].concat(action?.["@type"] || []);
          const target = typeof action?.target === "string" ? action.target : action?.target?.urlTemplate;
          return types.includes("SearchAction") && typeof target === "string" &&
            target.startsWith(`${site}/sitemap/?`);
        };
        function visit(node) {
          if (Array.isArray(node)) return node.forEach(visit);
          if (!node || typeof node !== "object") return;
          const types = [].concat(node["@type"] || []);
          if (node["@id"] === website["@id"] && types.includes("WebSite")) {
            if (node.name !== website.name) {
              node.name = website.name;
              changed = true;
            }
            const actual = node.potentialAction;
            if (Array.isArray(actual)) {
              const retained = actual.filter(action => !unsupportedSearch(action));
              if (retained.length !== actual.length) {
                if (retained.length) node.potentialAction = retained;
                else delete node.potentialAction;
                changed = true;
              }
            } else if (unsupportedSearch(actual)) {
              delete node.potentialAction;
              changed = true;
            }
          }
          Object.values(node).forEach(visit);
        }
        visit(parsed);
        return changed ? `${open}${JSON.stringify(parsed).replaceAll("<", "\\u003c")}${close}` : full;
      } catch {
        return full;
      }
    },
  );
}

function normalizeMeityArticle(html, canonical) {
  if (canonical !== `${site}/intelligence/meity-digital-governance/`) return html;
  const caseBlock = html.match(/(<script\b[^>]*id=["']case-study-schema["'][^>]*>)([\s\S]*?)(<\/script>)/i);
  const pressBlock = html.match(/<script\b[^>]*id=["']press-news-schema["'][^>]*>([\s\S]*?)<\/script>/i);
  if (!caseBlock || !pressBlock) return html;
  const caseSchema = JSON.parse(caseBlock[2]);
  const pressSchema = JSON.parse(pressBlock[1]);
  const caseArticle = caseSchema["@graph"]?.find(node => node["@type"] === "Article" && node.headline === pressSchema.headline);
  // This explicit on-page timestamp is the source of truth, not the build date
  // or the older press schema. Do not invent a date if the source changes.
  const finalUpdate = match(html, /<p\b[^>]*class=["']publication-line["'][^>]*>\s*Final update\s*<time\b[^>]*datetime=["']([^"']+)["']/i);
  if (!caseArticle || !finalUpdate || finalUpdate !== caseArticle.dateModified || !Number.isFinite(Date.parse(finalUpdate))) {
    throw new Error("MeitY duplicate article schema requires the documented final update to be reviewed");
  }
  const merged = { ...pressSchema, ...caseArticle, "@type": "NewsArticle",
    "@id": pressSchema["@id"], dateModified: finalUpdate };
  delete merged["@context"];
  for (const key of ["isBasedOn", "about"]) {
    if (Array.isArray(caseArticle[key]) && Array.isArray(pressSchema[key])) {
      const unique = new Map([...caseArticle[key], ...pressSchema[key]].map(entry => [JSON.stringify(entry), entry]));
      merged[key] = [...unique.values()];
    }
  }
  caseSchema["@graph"] = caseSchema["@graph"].map(node => node === caseArticle ? merged : node);
  return html.replace(caseBlock[0], `${caseBlock[1]}${JSON.stringify(caseSchema).replaceAll("<", "\\u003c")}${caseBlock[3]}`)
    .replace(pressBlock[0], "")
    .replace(/(<meta\b[^>]*property=["']article:modified_time["'][^>]*content=["'])([^"']+)(["'])/i,
      (_, before, stale, after) => before + finalUpdate + after);
}

// Ensure first-party content ImageObjects carry licensing metadata for Google Image Rich Results.
function enrichImageMetadata(html) {
  const defaults = {
    license: `${site}/terms/`,
    acquireLicensePage: `${site}/contact/`,
    creditText: "THENITISHKR / Nitish Kumar",
    copyrightNotice: "© 2026 Nitish Kumar (thenitishkr)",
  };
  return html.replace(
    /(<script\b[^>]*type=["']application\/ld\+json["'][^>]*>)([\s\S]*?)(<\/script>)/gi,
    (full, open, body, close) => {
      try {
        const parsed = JSON.parse(body);
        let changed = false;
        function visit(node, key) {
          if (Array.isArray(node)) return node.forEach(item => visit(item, key));
          if (!node || typeof node !== "object") return;
          const types = [].concat(node["@type"] || []);
          const imgUrl = typeof node.contentUrl === "string" ? node.contentUrl : (typeof node.url === "string" ? node.url : "");
          const isFirstParty = imgUrl.startsWith(`${site}/`) || (imgUrl.startsWith("/") && !imgUrl.startsWith("//"));
          if (types.includes("ImageObject") && key !== "logo" && isFirstParty) {
            for (const [field, value] of Object.entries(defaults)) {
              if (!node[field]) {
                node[field] = value;
                changed = true;
              }
            }
          }
          for (const [k, v] of Object.entries(node)) visit(v, k);
        }
        visit(parsed, "");
        return changed ? `${open}${JSON.stringify(parsed).replaceAll("<", "\\u003c")}${close}` : full;
      } catch {
        return full;
      }
    },
  );
}
function updateFile(file) {
  let html = fs.readFileSync(file, "utf8");
  const previous = html;
  html = html
    .replaceAll("https://thenitishkr.in/#nitish-kumar-thenitishkr", `${site}/about/#person`)
    .replaceAll("https://thenitishkr.in/#nitish-kumar", `${site}/about/#person`)
    .replaceAll("https://thenitishkr.in/#person", `${site}/about/#person`);

  const canonical =
    match(html, /<link\s+rel=["']canonical["']\s+href=["']([^"']+)["'][^>]*>/i) ||
    canonicalFor(file);
  if (isNoindex(html)) return { changed: false, skipped: true };
  html = enrichImageMetadata(normalizeWebsiteSchemas(normalizeMeityArticle(html, canonical)));

  const hasHarness = /<script\s+id=["']entity-consolidation-schema["'][\s\S]*?<\/script>/i.test(html);
  const hasPageSpecificArticleSchema =
    /"@type"\s*:\s*(?:"(?:(?:Analysis|Opinion)?NewsArticle|Article|ScholarlyArticle|TechArticle|Report|DigitalDocument)"|\[[^\]]*"(?:(?:Analysis|Opinion)?NewsArticle|Article|ScholarlyArticle|TechArticle|Report|DigitalDocument)")/i.test(html);

  if (hasHarness && hasPageSpecificArticleSchema) {
    html = html.replace(/\s*<script\s+id=["']entity-consolidation-schema["'][\s\S]*?<\/script>/i, "");
    html = ensureSpeakable(html);
    fs.writeFileSync(file, html);
    return { changed: html !== previous, skipped: false };
  }

  if (!hasHarness && hasPageSpecificArticleSchema) {
    html = ensureSpeakable(html);
    if (html !== previous) {
      fs.writeFileSync(file, html);
      return { changed: true, skipped: false };
    }
    return { changed: false, skipped: false };
  }

  const title = titleFor(html, file);
  const description = descriptionFor(html);
  const type = pageType(canonical, html);
  const graph = [
    website,
    person,
    pageNode(type, canonical, title, description, html),
    breadcrumb(canonical, title),
  ];

  const block = `  <script id="entity-consolidation-schema" type="application/ld+json">${JSON.stringify({
    "@context": "https://schema.org",
    "@graph": graph,
  })}</script>`;

  if (hasHarness) {
    html = html.replace(/  <script\s+id=["']entity-consolidation-schema["'][\s\S]*?<\/script>/i, block);
  } else {
    html = html.replace(/<\/head>/i, `${block}\n</head>`);
  }

  if (html !== previous) {
    fs.writeFileSync(file, html);
    return { changed: true, skipped: false };
  }
  return { changed: false, skipped: false };
}

let changed = 0;
let skipped = 0;
for (const file of walk(root)) {
  const result = updateFile(file);
  if (result.changed) changed += 1;
  if (result.skipped) skipped += 1;
}

console.log(`Applied entity schema harness to ${changed} pages; skipped ${skipped} noindex pages.`);
