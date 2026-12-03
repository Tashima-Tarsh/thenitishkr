const SITE = "https://thenitishkr.in";
export function sitemapUrls(xml) {
  return [...xml.matchAll(/<loc>([^<]+)<\/loc>/g)].map(m=>m[1].trim());
}
export function changedUrls(previous, current, files) {
  const old = new Set(previous), next = new Set(current);
  const urls = new Set([...old,...next].filter(url => old.has(url) !== next.has(url)));
  for (const file of files) {
    let url;
    if (file === "index.html") url = SITE + "/";
    else if (file.endsWith("/index.html")) url = SITE + "/" + file.slice(0,-"index.html".length);
    else if (file.endsWith(".html")) url = SITE + "/" + file.slice(0,-5);
    else if (file.endsWith(".pdf")) url = SITE + "/" + file.split("/").map(encodeURIComponent).join("/");
    if (url && (old.has(url) || next.has(url))) urls.add(url);
  }
  return [...urls].filter(url=>url.startsWith(SITE + "/")).sort();
}
