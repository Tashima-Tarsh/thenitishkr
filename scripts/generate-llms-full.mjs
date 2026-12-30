import fs from "node:fs";
import path from "node:path";

const output = path.resolve(process.argv[2] || "dist");
const llmsPath = path.join(output, "llms.txt");
const pubsPath = path.join(output, "api", "publications.json");

if (!fs.existsSync(llmsPath) || !fs.existsSync(pubsPath)) {
  console.log("Skipping llms-full.txt generation (missing llms.txt or api/publications.json).");
  process.exit(0);
}

const base = fs.readFileSync(llmsPath, "utf8").trim();
const pubIndex = JSON.parse(fs.readFileSync(pubsPath, "utf8"));
const pubs = Array.isArray(pubIndex.publications) ? pubIndex.publications : [];

const sections = [
  base,
  "",
  "---",
  "",
  `## Complete Approved Publications Index (${pubs.length} records)`,
  "",
  `Generated from ${pubIndex.website || "https://thenitishkr.in"}/api/publications.json (${pubIndex.generated || "latest release"}).`,
  "Distinguish official records, documented allegations, research methodology, and author analysis.",
  "",
];

for (const p of pubs) {
  sections.push(`### ${p.title}`);
  sections.push(`- URL: ${p.canonical_url}`);
  if (p.section) sections.push(`- Section: ${p.section}`);
  if (p.type) sections.push(`- Type: ${p.type}`);
  if (p.date_published) sections.push(`- Published: ${p.date_published}`);
  if (p.summary) sections.push(`- Summary: ${p.summary}`);
  if (p.citation_bibtex_url) sections.push(`- BibTeX: ${p.citation_bibtex_url}`);
  if (p.citation_ris_url) sections.push(`- RIS: ${p.citation_ris_url}`);
  sections.push("");
}

const outPath = path.join(output, "llms-full.txt");
fs.writeFileSync(outPath, sections.join("\n"), "utf8");
console.log(`Generated ${outPath} with ${pubs.length} approved publications.`);
