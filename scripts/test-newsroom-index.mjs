import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
const read=f=>fs.readFileSync(f,'utf8');
const cardPattern=/<article\s+class="news-record-card(?:\s[^"]*)?"[^>]*>[\s\S]*?<\/article>/g;
const cardPath=card=>card.match(/<h2\b[^>]*>\s*<a\b[^>]*href="([^"]+)"/i)?.[1];
const pathOf=item=>new URL(item.url).pathname;
const items=JSON.parse(read('dist/api/news.json')).items;
const rendered=read('dist/news/index.html');
test('all published news, even guide-linked older reports, have exactly one card in descending date order',()=>{
  const cards=Array.from(rendered.matchAll(cardPattern),m=>m[0]);
  const paths=cards.map(cardPath);
  const expected=items.map(pathOf);
  assert.deepEqual(paths.slice(0,expected.length),expected);
  assert.equal(new Set(paths).size,paths.length);
  assert.ok(paths.includes('/news/flash-flood-or-governance-failure/'));
  assert.ok(paths.includes('/news/meity-response-stolen-data-june-2026/'));
  const original=Array.from(read('site/news/index.html').matchAll(cardPattern),m=>cardPath(m[0]));
  for(const path of original) assert.ok(paths.includes(path),'Lost existing card: '+path);
  assert.equal(cards.filter(c=>c.match(/<article[^>]*news-record-card--lead/)).length,1);
});
test('briefing and lead CTA follow latest two dated news records, not stale hand-edited links',()=>{
  const brief=rendered.match(/<!-- NEWSROOM_BRIEFING_START -->([\s\S]*?)<!-- NEWSROOM_BRIEFING_END -->/)?.[1];
  assert.ok(brief);
  const links=Array.from(brief.matchAll(/href="([^"]+)"/g),m=>m[1]);
  assert.deepEqual(links,items.slice(0,2).map(pathOf));
  assert.match(brief,/Latest investigation/);
  assert.match(brief,/Previous report/);
  const date=new Intl.DateTimeFormat('en-GB',{timeZone:'Asia/Kolkata',year:'numeric',month:'long',day:'numeric'}).format(new Date(items[0].pubDate));
  assert.ok(brief.includes(date));
  const lead=rendered.match(/<!-- LEAD_CTA_START -->([\s\S]*?)<!-- LEAD_CTA_END -->/)?.[1];
  assert.ok(lead?.includes('href="'+pathOf(items[0])+'"'));
});

test('every press record is in static HTML with only its own publisher preview',()=>{
  const records=JSON.parse(read('site/api/media-coverage.json'));
  const cards=Array.from(rendered.matchAll(/<article class="media-card reveal">[\s\S]*?<\/article>/g),m=>m[0]);
  assert.equal(cards.length, records.length);
  const seen=new Set();
  for(const card of cards){
    const url=card.match(/<h3><a href="([^"]+)"/)?.[1].replace(/&amp;/g,'&');
    const record=records.find(r=>r.url===url);
    assert.ok(record,url);
    assert.ok(!seen.has(url));
    seen.add(url);
    const image=card.match(/<img[^>]+src="([^"]+)"/)?.[1].replace(/&amp;/g,'&');
    if(!record.remote_image || record.outlet==='Free Press Journal / Magzter') assert.equal(image,undefined);
    else {
      assert.equal(image,new URL(record.remote_image.replace(/&amp;/g,'&')).href,record.outlet);
      assert.match(card,/referrerpolicy="no-referrer"/);
    }
    assert.doesNotMatch(card,/supreme-court-meity-order\.png/);
  }
});

test('all native archive articles have a static card and complete direct title index',()=>{
  const archive=JSON.parse(read('scripts/native-archive-manifest.json'));
  const index=rendered.match(/<nav class="news-archive-nav"[\s\S]*?<\/nav>/)?.[0];
  assert.ok(index);
  assert.match(index,new RegExp('All '+items.length+' article titles'));
  for(const item of items){
    const route=pathOf(item);
    assert.ok(index.includes('href="'+route+'"'),route);
    const id='article-'+route.split('/').filter(Boolean).at(-1);
    assert.ok(rendered.includes('id="'+id+'"'),id);
  }
  for(const record of archive){
    const path=new URL(record.canonical).pathname;
    assert.ok(index.includes('href="'+path+'"'),path);
  }
  for(const [,id] of index.matchAll(/href="#([^"]+)"/g)) assert.ok(rendered.includes('id="'+id+'"'),id);
});
test('news content is fail-open and every thumbnail uses uncropped containment',()=>{
  const css=read('site/news/news-room.css');
  const js=read('site/assets/js/site.js');
  assert.match(js,/if \(prefersReduced \|\| document.querySelector\("main.news-room"\)\) return;/);
  assert.match(css,/\.news-room \.tnk-reveal,[\s\S]*?opacity: 1 !important;[\s\S]*?visibility: visible !important;/);
  assert.match(css,/\.news-room \.news-record-image img\s*\{[^}]*object-fit: contain !important;/);
  assert.match(css,/\.media-card > a img\s*\{[^}]*object-fit: contain !important;/);
  assert.doesNotMatch(css,/object-fit:\s*cover/);
  assert.doesNotMatch(css,/\.news-record-card:first-child/);
});
