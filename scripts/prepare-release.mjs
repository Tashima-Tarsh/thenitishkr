import fs from "node:fs";
import path from "node:path";
import { execFileSync } from "node:child_process";
import { fileURLToPath } from "node:url";
import { applySourceLinkCorrections } from "./source-link-corrections.mjs";
import { stageSourcePdf } from "./source-pdf-release.mjs";

const root = fileURLToPath(new URL("../", import.meta.url));
const source = path.join(root, "site");
const output = path.join(root, "dist");
const build = path.join(root, ".build");

execFileSync(process.execPath, [path.join(root, "scripts", "verify-article-integrity.mjs")], { cwd: root, stdio: "inherit" });

fs.rmSync(output, { recursive: true, force: true });
fs.rmSync(build, { recursive: true, force: true });
fs.mkdirSync(build, { recursive: true });
fs.cpSync(source, output, {
  recursive: true,
  filter: file => !path.basename(file).endsWith(".md") && !path.basename(file).startsWith(".")
});
applySourceLinkCorrections(output);
stageSourcePdf(root,output);
// Publish the same citation metadata GitHub uses for its citation feature.
fs.copyFileSync(path.join(root, "CITATION.cff"), path.join(output, "CITATION.cff"));
// All dispatches are now committed native sources; preserve the editorial follow-up.
const pandemicPage = path.join(output, "news/cyber-pandemic-has-it-entered-india/index.html");
if (fs.existsSync(pandemicPage)) {
  const source = fs.readFileSync(pandemicPage, "utf8");
  if (!source.includes("/news/indias-hidden-puppet-cpgrams-cyber-warning/")) {
    const followUp = `<aside aria-label="Follow-up investigation">
        <p><strong>Follow-up investigation</strong> · <a href="https://thenitishkr.in/news/indias-hidden-puppet-cpgrams-cyber-warning/#complaint-records">What happened to the two CPGRAMS cyber complaints filed on 20 May?</a> Read the closure timeline and the questions sent to CERT-In.</p>
      </aside>`;
    fs.writeFileSync(pandemicPage, source.replace("</article>", followUp + "\n    </article>"));
  }
}
execFileSync(process.execPath, [path.join(root, "scripts", "build-internal-links.mjs"), output], { stdio: "inherit" });
for (const script of ["apply-translations.mjs", "apply-schema-harness.mjs", "generate-discovery.cjs"]) {
  execFileSync(process.execPath, [path.join(root, "scripts", script)], {
    cwd: output,
    env: { ...process.env, TRANSLATION_CONFIG: path.join(root, "scripts/translation-groups.json") },
    stdio: "inherit"
  });
}
execFileSync(process.execPath, [path.join(root, "seo-engine", "growth", "enrich-schema.mjs"), source, output], { stdio: "inherit" });
execFileSync(process.execPath, [path.join(root, "scripts", "reader-release.mjs")], { stdio: "inherit" });
execFileSync(process.execPath, [path.join(root, "scripts", "generate-llms-full.mjs"), output], { stdio: "inherit" });
const payload = JSON.parse(fs.readFileSync(path.join(build, "indexnow-payload.json"), "utf8"));
if (!/^[a-zA-Z0-9-]{8,128}$/.test(payload.key) ||
    payload.keyLocation !== `https://${payload.host}/${payload.key}.txt` ||
    fs.readFileSync(path.join(output, payload.key + ".txt"), "utf8").trim() !== payload.key) {
  throw new Error("IndexNow verification file missing or mismatched in release");
}
for (const file of ["index.html", "CITATION.cff", "_headers", "_redirects", "robots.txt", "sitemap.xml", "news-sitemap.xml", "image-sitemap.xml", "feed.xml", "api/news.json", "api/publications.json", "llms-full.txt"]) {
  if (!fs.existsSync(path.join(output, file))) throw new Error("Missing release file: " + file);
}
for (const file of [".github", ".build", "scripts", "audit", "docs", "seo-engine", "private-data", "indexnow-payload.json", "package.json"]) {
  if (fs.existsSync(path.join(output, file))) throw new Error("Repository-only file in release: " + file);
}
console.log("Prepared Cloudflare release in " + output);
