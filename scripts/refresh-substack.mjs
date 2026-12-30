// Only this command contacts the upstream publication. Builds are offline.
import { fileURLToPath } from "node:url";
import { fetchSubstackFeed, refreshArchive } from "./substack-archive.mjs";
const root = fileURLToPath(new URL("./", import.meta.url));
try {
  const rss = await fetchSubstackFeed();
  const result = refreshArchive(root,rss);
  console.log(JSON.stringify({status:"fresh",checkedAt:new Date().toISOString(),...result}));
  if(result.protected.length) console.warn("Reviewed editorial snapshots retained; updates need editorial review.");
} catch (error) {
  console.error("Substack sync failed; no new archive release: "+error.message);
  process.exitCode=1;
}
