// Real Chromium regression of the exact release (no external network required).
// A browser-only diagnostic is served on localhost; files in dist are not changed.
import assert from "node:assert/strict";
import { createServer } from "node:http";
import { execFile } from "node:child_process";
import { promisify } from "node:util";
import { mkdtemp, readFile, rm, stat } from "node:fs/promises";
import { join, resolve, extname } from "node:path";
import { tmpdir } from "node:os";

const run = promisify(execFile);
const root = resolve("dist");
const expected = JSON.parse(await readFile(join(root, "api/news.json"), "utf8")).items.length;
const press = JSON.parse(await readFile(join(root, "api/media-coverage.json"), "utf8")).length;
const probe = `<script>
window.addEventListener("load", () => setTimeout(() => {
  const archive = document.querySelector("#current-records");
  function visible(element) {
    for (let el = element; el; el = el.parentElement) {
      const style = getComputedStyle(el);
      if (Number(style.opacity) < .99 || style.visibility === "hidden" || style.display === "none") return false;
    }
    return true;
  }
  const sections = [...document.querySelectorAll("main.news-room > section")];
  const initialVisible = sections.every(visible);
  archive.scrollIntoView();
  setTimeout(() => {
    const articleCards = [...archive.querySelectorAll(".news-record-card[id]")];
    const cards = [...archive.querySelectorAll(".news-record-card")];
    const covers = cards.flatMap(c => [...c.querySelectorAll(".news-record-image img")]);
    const previewImages = [...document.querySelectorAll("#press-coverage .media-card img")];
    const withinViewport = cards.every(c => {
      const rect = c.getBoundingClientRect();
      return rect.left >= -1 && rect.right <= innerWidth + 1 && rect.width > 0 && rect.height > 0;
    });
    const titleFits = cards.every(c => {
      const h = c.querySelector("h2");
      return h.scrollWidth <= h.clientWidth + 2 && getComputedStyle(h).webkitLineClamp === "none";
    });
    const frames = covers.map(img => img.parentElement.getBoundingClientRect());
    const frameRatio = frames.every(r => r.height > 0 && Math.abs(r.width / r.height - 16 / 9) < .05);
    const equalWidths = frames.length > 0 && Math.max(...frames.map(r => r.width)) - Math.min(...frames.map(r => r.width)) < 3;
    const result = {
      viewport: innerWidth, articles: articleCards.length, cards: cards.length,
      press: document.querySelectorAll("#press-coverage .media-card").length,
      initialVisible, afterScrollVisible: sections.every(visible) && cards.every(visible),
      images: covers.length, loadedCovers: covers.filter(i => i.complete && i.naturalWidth > 0).length,
      allContain: [...covers, ...previewImages].every(i => getComputedStyle(i).objectFit === "contain"),
      frameRatio, equalWidths, withinViewport, titleFits,
      links: archive.querySelectorAll(".news-archive-nav details li a").length,
      hiddenAnimation: document.querySelectorAll("main.news-room .tnk-reveal").length,
      noHorizontalOverflow: document.querySelector("main.news-room").scrollWidth <= innerWidth + 2
    };
    const out = document.createElement("pre");
    out.id = "newsroom-visual-result";
    out.textContent = JSON.stringify(result);
    document.body.appendChild(out);
  }, 500);
}, 500));
</script>`;

const mime = { ".html": "text/html; charset=utf-8", ".css": "text/css", ".js": "application/javascript", ".json": "application/json", ".webp": "image/webp", ".png": "image/png", ".jpg": "image/jpeg", ".jpeg": "image/jpeg", ".svg": "image/svg+xml", ".woff2": "font/woff2" };
const server = createServer(async (req, res) => {
  try {
    const url = new URL(req.url, "http://127.0.0.1");
    let file = resolve(root, "." + decodeURIComponent(url.pathname));
    if (!file.startsWith(root + "/") && file !== root) throw new Error("invalid URL");
    if ((await stat(file)).isDirectory()) file = join(file, "index.html");
    let body = await readFile(file);
    if (file === join(root, "news/index.html")) {
      let html = body.toString("utf8");
      if (url.searchParams.has("nojs")) html = html.replace(/<script\b[^>]*>[\s\S]*?<\/script>/gi, "");
      // Load original first-party cover assets through this isolated local server.
      html = html.replace(/(<img\b[^>]*\bsrc=["'])https:\/\/thenitishkr\.in\//gi, "$1/").replace(/loading="lazy"/g, 'loading="eager"');
      body = html.replace("</body>", probe + "</body>");
    }
    res.setHeader("Content-Type", mime[extname(file)] || "application/octet-stream");
    res.end(body);
  } catch { res.statusCode = 404; res.end("Not found"); }
});
await new Promise(r => server.listen(0, "127.0.0.1", r));
const origin = "http://127.0.0.1:" + server.address().port;
const chrome = process.env.CHROME_PATH || "google-chrome";
try {
  for (const [label, width, height, nojs] of [["desktop", 1366, 900, false], ["mobile", 390, 844, false], ["mobile without site scripts", 390, 844, true]]) {
    const profile = await mkdtemp(join(tmpdir(), "newsroom-browser-"));
    try {
      const { stdout } = await run(chrome, [
        "--headless", "--no-sandbox", "--disable-dev-shm-usage", "--disable-gpu",
        "--no-first-run", "--no-proxy-server", "--hide-scrollbars",
        "--host-resolver-rules=MAP * ~NOTFOUND, EXCLUDE localhost",
        "--force-device-scale-factor=1", "--user-data-dir=" + profile,
        "--window-size=" + width + "," + height, "--virtual-time-budget=6500", "--dump-dom",
        origin + "/news/" + (nojs ? "?nojs=1" : "")
      ], { maxBuffer: 8 * 1024 * 1024, timeout: 45000 });
      const raw = stdout.match(/<pre id="newsroom-visual-result">([^<]+)<\/pre>/)?.[1];
      assert.ok(raw, label + ": browser probe did not finish");
      const data = JSON.parse(raw);
      console.log("Newsroom browser " + label + ": " + JSON.stringify(data));
      assert.ok(width < 680 ? data.viewport <= 680 : data.viewport >= 1024, label + ": unexpected viewport");
      assert.equal(data.articles, expected, label + ": missing archive cards");
      assert.equal(data.links, expected, label + ": missing archive index links");
      assert.equal(data.press, press, label + ": missing press records");
      assert.equal(data.hiddenAnimation, 0, label + ": archive was animated");
      assert.equal(data.loadedCovers, data.images, label + ": native cover failed to load");
      for (const field of ["initialVisible", "afterScrollVisible", "allContain", "frameRatio", "equalWidths", "withinViewport", "titleFits", "noHorizontalOverflow"]) {
        assert.ok(data[field], label + ": " + field);
      }
    } finally { await rm(profile, { recursive: true, force: true }); }
  }
} finally { await new Promise(r => server.close(r)); }
