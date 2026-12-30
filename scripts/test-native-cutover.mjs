import { readFileSync, existsSync } from 'node:fs';
import path from 'node:path';
import test from 'node:test';
import assert from 'node:assert/strict';
import { onRequest } from '../functions/[[path]].js';
import { onRequest as rssProxy } from '../functions/rss-proxy.js';
const manifest = JSON.parse(readFileSync('scripts/native-archive-manifest.json','utf8'));
const legacy = JSON.parse(readFileSync('scripts/historical-url-policy.json','utf8'));
const site = 'https://thenitishkr.in';
test('all verified historical articles are committed native pages with unchanged canonical and source fingerprints',()=>{
  assert.equal(manifest.length,20);
  for(const {path:file,canonical,fingerprint} of manifest){
    const html=readFileSync(file,'utf8');
    assert.ok(html.includes('rel="canonical" href="'+canonical+'"'),file);
    assert.ok(html.includes('name="article-source-sha256" content="'+fingerprint+'"'),file);
    assert.doesNotMatch(html,/name="substack-sync"|data-substack-sync/);
  }
  const index=readFileSync('site/news/index.html','utf8');
  for(const {canonical} of manifest) assert.ok(index.includes(new URL(canonical).pathname));
});
test('build and production deploy no longer fetch external newsletter or require automation success',()=>{
  for(const file of ['scripts/refresh-substack.mjs','scripts/sync-substack.mjs','scripts/substack-feed-cache.xml','scripts/substack-archive.mjs']) assert.equal(existsSync(file),false,file);
  const workflow=readFileSync('.github/workflows/production.yml','utf8');
  assert.doesNotMatch(workflow,/refresh_feed|refresh:substack|schedule:|contents: write/);
  assert.doesNotMatch(readFileSync('scripts/prepare-release.mjs','utf8'),/sync-substack/);
  assert.doesNotMatch(readFileSync('site/assets/js/site.js','utf8'),/substack|rss-proxy\?feed=substack/i);
});
test('obsolete RSS proxy key fails closed without an upstream request',async()=>{
  const r=await rssProxy({request:new Request(site+'/rss-proxy?feed=substack')});
  assert.equal(r.status,410);
});
test('all 186 Search Console legacy examples have a deliberate 301 or 410 disposition',async()=>{
  assert.equal(legacy.length,186);
  const counts={301:0,410:0};
  for(const row of legacy){
    const r=await onRequest({request:new Request(site+row.path),next:async()=>new Response('Unexpected fallthrough',{status:404})});
    assert.equal(r.status,row.status,row.path);
    counts[row.status]++;
    if(row.status===301){
      assert.equal(r.headers.get('location'),site+row.target,row.path);
      const file=row.target.endsWith('/')?row.target+'index.html':row.target;
      assert.ok(existsSync(path.join('site',file))||['/feed.xml','/sitemap.xml'].includes(file),row.target+' missing');
    } else assert.match(r.headers.get('x-robots-tag')||'',/noindex/);
  }
  assert.equal(counts[301]+counts[410],186);
});
