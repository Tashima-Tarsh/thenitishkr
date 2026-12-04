import fs from "node:fs";
import path from "node:path";
const site = "https://thenitishkr.in";
const { groups } = JSON.parse(fs.readFileSync(process.env.TRANSLATION_CONFIG || "scripts/translation-groups.json","utf8"));
const used = new Set();
for (const group of groups) {
  if (!group.reviewed || !Array.isArray(group.pages) || group.pages.length < 2) throw new Error("Translation group requires editorial approval and two pages");
  const locales = new Set();
  const entries = group.pages.map(({lang,url})=>{
    if (!/^[a-z]{2,3}(?:-[A-Z]{2})?$/.test(lang) || locales.has(lang)) throw new Error("Invalid/duplicate hreflang " + lang);
    locales.add(lang);
    const u = new URL(url);
    if (u.origin !== site || u.search || u.hash || !u.pathname.endsWith("/") || used.has(url)) throw new Error("Invalid/duplicate translation URL " + url);
    used.add(url);
    const file = path.join(".",u.pathname.slice(1),"index.html");
    const html = fs.readFileSync(file,"utf8");
    const canonical = html.match(/<link\s+rel=["']canonical["']\s+href=["']([^"']+)/i)?.[1];
    const declared = html.match(/<html\b[^>]*\blang=["']([^"']+)/i)?.[1];
    if (canonical !== url || declared?.toLowerCase() !== lang.toLowerCase() || /<meta\s+name=["']robots["']\s+content=["'][^"']*noindex/i.test(html)) throw new Error("Translation is not a matching indexable page " + url);
    return {lang,url,file,html};
  });
  const tags = entries.map(({lang,url})=>'  <link rel="alternate" hreflang="'+lang+'" href="'+url+'">').join("\n");
  for (const {file,html} of entries) {
    const clean = html.replace(/<head\b[^>]*>[\s\S]*?<\/head>/i, head => head.replace(/<link\b[^>]*\bhreflang=["'][^"']+["'][^>]*>/gi,""));
    fs.writeFileSync(file,clean.replace(/<\/head>/i,"\n"+tags+"\n</head>"));
  }
}
console.log("Reviewed translation groups:",groups.length);
