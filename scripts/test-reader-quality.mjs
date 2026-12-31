import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import vm from 'node:vm';
import { createHash } from "node:crypto";

const runtime = fs.readFileSync('site/assets/js/site.js', 'utf8').split('loadWhenNearViewport(mediaGrid, loadMediaCoverage);')[0];
const original = fs.readFileSync('site/news/index.html', 'utf8');
const staticCards = [...original.matchAll(/<article class="media-card reveal">[\s\S]*?<\/article>/g)].map(match => match[0]);
const staticUrls = staticCards.map(card => card.match(/<h3><a href="([^"]+)"/)[1]);
const records = JSON.parse(fs.readFileSync('site/api/media-coverage.json', 'utf8'));

async function runMedia(response) {
  const state = { html: staticCards.join(''), requests: [] };
  const container = {
    get innerHTML() { return state.html; },
    set innerHTML(html) { state.html = html; },
    dataset: {},
    querySelectorAll() { return staticUrls.map(href => ({ href })); },
    querySelector() { return null; },
    insertAdjacentHTML(position, html) {
      assert.equal(position, 'beforeend');
      state.html += html;
    },
    classList: { add() {} }
  };
  const ctx = vm.createContext({
    document: { querySelector: selector => selector === '[data-media-grid]' ? container : null, querySelectorAll: () => [], getElementById: () => null },
    window: { location: { origin: 'https://thenitishkr.in' } },
    URL, AbortController, setTimeout, clearTimeout,
    IntersectionObserver: class { observe() {} },
    fetch: async url => {
      state.requests.push(url);
      if (response instanceof Error) throw response;
      return { ok: true, json: async () => response };
    }
  });
  vm.runInContext(runtime, ctx);
  await vm.runInContext('loadMediaCoverage()', ctx);
  return state;
}
test('media API unavailable or empty leaves every static source card intact', async () => {
  for (const response of [new Error('offline'), [], null]) {
    const result = await runMedia(response);
    assert.equal(result.html, staticCards.join(''));
    assert.equal(result.requests.length, 1);
  }
});
test('enrichment appends unique records with their own publisher preview, never a shared fallback', async () => {
  const result = await runMedia([...records, records[3]]);
  assert.ok(result.html.startsWith(staticCards.join('')));
  const additional = result.html.slice(staticCards.join('').length);
  assert.equal((additional.match(/<article /g) || []).length, 12);
  assert.match(additional, /2026-05-19/);
  assert.match(additional, /2026-05-30/);
  assert.match(additional, /PTI syndication/);
  assert.match(additional, /<img[^>]+src="https:\/\//i);
  assert.match(additional, /referrerpolicy="no-referrer"/);
  assert.doesNotMatch(additional, /supreme-court-meity-order\.png/);
  assert.doesNotMatch(additional, /MagzterGoldShare\.png/);
  assert.equal(result.requests.length, 1);
});
test('cache rules revalidate mutable script URLs and keep content-derived archive image URLs immutable', () => {
  const rules = fs.readFileSync('site/_headers', 'utf8').split(/\r?\n\s*\r?\n/);
  function cacheRulesFor(path) {
    return rules.flatMap(block => {
      const lines = block.split(/\r?\n/);
      const route = lines.find(line => line.startsWith('/'));
      if (!route) return [];
      const regexp = new RegExp('^'+route.replace(/[.]/g,'\\.').replace(/\*/g,'.*')+'$');
      return regexp.test(path) ? lines.filter(line => /^\s+Cache-Control:/i.test(line)) : [];
    });
  }
  const js = cacheRulesFor('/assets/js/site.js');
  assert.match(js.join(' '), /(?:no-cache|must-revalidate)/);
  assert.doesNotMatch(js.join(' '), /immutable/);
  const archived = cacheRulesFor('/assets/images/native-archive/abc.webp');
  assert.match(archived.join(' '), /max-age=31536000.*immutable/);
});

test('release uses byte-derived script revisions even when earlier versions were cached immutable', () => {
  const page = fs.readFileSync('dist/index.html', 'utf8');
  const scripts = [...page.matchAll(/<script\b[^>]*\bsrc=["'](\/assets\/js\/[^"']+)["']/gi)].map(match => match[1]);
  assert.ok(scripts.length >= 3);
  for (const script of scripts) {
    assert.match(script, /\.js\?v=[a-f0-9]{16}$/);
    const [path, version] = script.split('?v=');
    const bytes = fs.readFileSync('dist' + path);
    assert.equal(version, createHash('sha256').update(bytes).digest('hex').slice(0,16));
  }
});

test('known below-fold homepage record thumbnails load lazily but the hero remains eager', () => {
  const page = fs.readFileSync('dist/index.html','utf8');
  for (const name of ['wp-crl-163-2026-cyber-architecture-case-thumb.webp','files-continue-books-thumb.webp','national-security-disclosure-disha-6-6-ghost.webp','disha.webp','portrait-1.png']) {
    const img = [...page.matchAll(/<img\b[^>]*>/gi)].map(m=>m[0]).find(tag => tag.includes('/'+name));
    assert.ok(img,name);
    assert.match(img, /loading="lazy"/,name);
  }
  const hero = [...page.matchAll(/<img\b[^>]*>/gi)].map(m=>m[0]).find(tag=>tag.includes('supreme-court-of-india-guardian.webp'));
  assert.match(hero, /loading="eager"/);
  assert.match(hero, /fetchpriority="high"/);
});
