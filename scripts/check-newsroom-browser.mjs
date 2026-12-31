// Real Chromium regression of the exact release (no external network required).
// A browser-only diagnostic is served on localhost; files in dist are not changed.
import assert from "node:assert/strict";
import { createServer } from "node:http";
import { spawn } from "node:child_process";
import { once } from "node:events";
import { mkdtemp, readFile, rm, stat } from "node:fs/promises";
import { join, resolve, extname } from "node:path";
import { tmpdir } from "node:os";

const root = resolve("dist");
const expected = JSON.parse(await readFile(join(root, "api/news.json"), "utf8")).items.length;
const press = JSON.parse(await readFile(join(root, "api/media-coverage.json"), "utf8")).length;
async function probe() {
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
  archive.scrollIntoView({ behavior: "instant" });
  await new Promise(resolve => setTimeout(resolve, 550));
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
  return {
    viewport: innerWidth, articles: articleCards.length, cards: cards.length,
    press: document.querySelectorAll("#press-coverage .media-card").length,
    initialVisible, afterScrollVisible: sections.every(visible) && cards.every(visible),
    images: covers.length, loadedCovers: covers.filter(i => i.complete && i.naturalWidth > 0).length,
    allContain: [...covers, ...previewImages].every(i => getComputedStyle(i).objectFit === "contain"),
    frameRatio: frames.every(r => r.height > 0 && Math.abs(r.width / r.height - 16 / 9) < .05),
    equalWidths: frames.length > 0 && Math.max(...frames.map(r => r.width)) - Math.min(...frames.map(r => r.width)) < 3,
    withinViewport, titleFits,
    links: archive.querySelectorAll(".news-archive-nav details li a").length,
    hiddenAnimation: document.querySelectorAll("main.news-room .tnk-reveal").length,
    noHorizontalOverflow: document.querySelector("main.news-room").scrollWidth <= innerWidth + 2
  };
}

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
      body = html;
    }
    res.setHeader("Content-Type", mime[extname(file)] || "application/octet-stream");
    res.end(body);
  } catch { res.statusCode = 404; res.end("Not found"); }
});
await new Promise(r => server.listen(0, "127.0.0.1", r));
const origin = "http://127.0.0.1:" + server.address().port;
const chrome = process.env.CHROME_PATH || "google-chrome";
const pause = ms => new Promise(r => setTimeout(r, ms));
async function until(fn, label, timeout = 15000) {
  const end = Date.now() + timeout;
  let last;
  while (Date.now() < end) {
    try { const value = await fn(); if (value) return value; } catch (error) { last = error; }
    await pause(150);
  }
  throw new Error(label + " timed out" + (last ? ": " + last.message : ""));
}
async function connect(url) {
  const socket = new WebSocket(url);
  await new Promise((resolve, reject) => {
    socket.addEventListener("open", resolve, {once:true});
    socket.addEventListener("error", reject, {once:true});
  });
  let id = 0;
  const pending = new Map();
  socket.addEventListener("message", e => {
    const message = JSON.parse(e.data);
    const task = pending.get(message.id);
    if (!task) return;
    pending.delete(message.id);
    clearTimeout(task.timer);
    if (message.error) task.reject(new Error(JSON.stringify(message.error)));
    else task.resolve(message.result);
  });
  return { close: () => socket.close(), call: (method, params = {}) => new Promise((resolve, reject) => {
    const requestId = ++id;
    const timer = setTimeout(() => {pending.delete(requestId);reject(new Error(method + " timed out"));}, 20000);
    pending.set(requestId, {resolve, reject, timer});
    socket.send(JSON.stringify({id:requestId, method, params}));
  }) };
}
let browser;
let cdp;
const profile = await mkdtemp(join(tmpdir(), "newsroom-browser-"));
try {
  browser = spawn(chrome, ["--headless", "--no-sandbox", "--disable-dev-shm-usage", "--disable-gpu", "--no-first-run",
    "--no-proxy-server", "--hide-scrollbars", "--remote-debugging-port=0", "--user-data-dir=" + profile,
    "--remote-allow-origins=*", "about:blank"], {stdio:["ignore","ignore","pipe"]});
  let stderr = "";
  browser.stderr.on("data", x => {stderr = (stderr + x).slice(-5000);});
  let spawnError;
  browser.on("error", e => {spawnError = e;});
  const port = await until(async () => {
    if (spawnError) throw spawnError;
    return (await readFile(join(profile,"DevToolsActivePort"),"utf8")).split("\n")[0];
  }, "Chrome startup");
  const targets = await until(async () => {
    const response = await fetch("http://127.0.0.1:" + port + "/json/list");
    return (await response.json()).find(t => t.type === "page" && t.webSocketDebuggerUrl);
  }, "Chrome page target");
  cdp = await connect(targets.webSocketDebuggerUrl);
  await cdp.call("Network.enable");
  await cdp.call("Network.setBlockedURLs",{urls:["https://*"]});
  await cdp.call("Page.enable");
  async function evalPage(expression) {
    const result = await cdp.call("Runtime.evaluate",{expression,returnByValue:true,awaitPromise:true});
    if(result.exceptionDetails) throw new Error(result.exceptionDetails.exception?.description || result.exceptionDetails.text);
    return result.result.value;
  }
  for (const [label, width, height, nojs] of [["desktop",1366,900,false],["mobile",390,844,false],["mobile without site scripts",390,844,true]]) {
    await cdp.call("Emulation.setDeviceMetricsOverride",{width,height,deviceScaleFactor:1,mobile:width<680});
    const url = origin+"/news/?viewport="+width+(nojs?"&nojs=1":"");
    await cdp.call("Page.navigate",{url});
    await until(async()=>await evalPage(`location.href === ${JSON.stringify(url)} && document.readyState === "complete" && !!document.querySelector(".news-archive-nav")`),label+" document load");
    await until(async()=>await evalPage('[...document.querySelectorAll(".news-record-image img")].every(i=>i.complete)'),label+" cover loading");
    const data=await evalPage("("+probe.toString()+")()");
    console.log("Newsroom browser "+label+": "+JSON.stringify(data));
    assert.ok(width<680 ? data.viewport<=680 : data.viewport>=1024,label+": unexpected viewport");
    assert.equal(data.articles,expected,label+": missing archive cards");
    assert.equal(data.links,expected,label+": missing archive index links");
    assert.equal(data.press,press,label+": missing press records");
    assert.equal(data.hiddenAnimation,0,label+": archive was animated");
    assert.equal(data.loadedCovers,data.images,label+": native cover failed to load");
    for(const field of ["initialVisible","afterScrollVisible","allContain","frameRatio","equalWidths","withinViewport","titleFits","noHorizontalOverflow"]) assert.ok(data[field],label+": "+field);
  }
} finally {
  cdp?.close();
  if(browser && browser.exitCode===null){browser.kill();await Promise.race([once(browser,"exit"),pause(2000)]);}
  await rm(profile,{recursive:true,force:true,maxRetries:3,retryDelay:150});
  await new Promise(r=>server.close(r));
}
