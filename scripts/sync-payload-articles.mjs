import fs from "node:fs";
import path from "node:path";
import { validateArticle, renderArticle } from "./newsroom.mjs";

const CMS_API = process.env.PAYLOAD_CMS_URL || "https://cms.thenitishkr.in/api/articles?where[_status][equals]=published&limit=100&depth=1";
const outDir = process.argv[2];
if (!outDir) process.exit(0);

function lexicalToMarkdown(node) {
  if (!node || typeof node !== "object") return "";
  if (typeof node.text === "string") return node.text;
  const children = Array.isArray(node.children) ? node.children.map(lexicalToMarkdown).join("") : "";
  switch (node.type) {
    case "heading": {
      const level = Math.max(2, Math.min(4, Number(String(node.tag || "h2").replace("h", "")) || 2));
      return `${"#".repeat(level)} ${children}\n\n`;
    }
    case "paragraph":
      return children.trim() ? `${children.trim()}\n\n` : "";
    case "listitem":
      return `- ${children.trim()}\n`;
    case "list":
      return `${children}\n`;
    case "quote":
      return `> ${children.trim()}\n\n`;
    case "upload": {
      const u = node.value?.url ? (node.value.url.startsWith("http") ? node.value.url : `https://cms.thenitishkr.in${node.value.url}`) : "";
      return u ? `![${node.value?.alt || "Article image"}](${u})\n\n` : "";
    }
    case "link":
      return `[${children}](${node.fields?.url || "#"})`;
    case "root":
      return Array.isArray(node.children) ? node.children.map(lexicalToMarkdown).join("") : "";
    default:
      return children;
  }
}

async function main() {
  if (process.env.SKIP_PAYLOAD_SYNC === "1") return;
  let docs = [];
  try {
    const res = await fetch(CMS_API, { signal: AbortSignal.timeout(8000) });
    if (!res.ok) return;
    const data = await res.json();
    docs = Array.isArray(data.docs) ? data.docs : [];
  } catch {
    return;
  }

  let synced = 0;
  for (const doc of docs) {
    try {
      const bodyMd = lexicalToMarkdown(doc.content?.root || doc.content).trim();
      if (!doc.slug || !doc.title || !bodyMd) continue;
      const article = validateArticle({
        slug: doc.slug,
        title: doc.title,
        description: doc.meta?.description || doc.excerpt || doc.title,
        body: bodyMd,
        lang: doc.language || "en-IN",
        type: doc.articleType || "NewsArticle",
        section: doc.category?.name || "Investigation",
        seoTitle: doc.meta?.title || doc.title,
        quickAnswer: doc.quickAnswer || "",
        takeaways: (doc.takeaways || []).map(t => t.point).filter(Boolean),
        faqs: (doc.faqs || []).map(f => ({ question: f.question, answer: f.answer })),
        sources: (doc.sources || []).map(s => ({ title: s.title, url: s.url })),
        image: doc.coverImage?.url ? (doc.coverImage.url.startsWith("http") ? doc.coverImage.url : `https://cms.thenitishkr.in${doc.coverImage.url}`) : "",
        alt: doc.coverImage?.alt || doc.title,
        published: doc.publishedAt || doc.createdAt,
        modified: doc.updatedAt || doc.publishedAt || doc.createdAt,
      });
      const targetDir = path.join(outDir, "news", article.slug);
      if (fs.existsSync(path.join(targetDir, "index.html"))) continue;
      fs.mkdirSync(targetDir, { recursive: true });
      fs.writeFileSync(path.join(targetDir, "index.html"), renderArticle(article, doc.publishedAt || doc.createdAt));
      synced++;
    } catch {
      // Skip incomplete Payload docs cleanly
    }
  }
  console.log(`Synced ${synced} published Payload CMS article(s) into release.`);
}

main();
