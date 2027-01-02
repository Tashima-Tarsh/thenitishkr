import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import {ENTITIES,SEEDS} from '../seo-engine/growth/catalog.mjs';
import {parseRss,collectFeed,collectSuggestions,ENGINES,collectSocialTags} from '../seo-engine/growth/feeds.mjs';
import {readPage,mapCandidates,sourceVocabulary,norm,safeQuery} from '../seo-engine/growth/relevance.mjs';
import {rowsSql} from '../seo-engine/growth/storage.mjs';
import {wranglerConfig,D1} from '../seo-engine/growth/d1.mjs';
import {enrich,mentionsFor} from '../seo-engine/growth/enrich-schema.mjs';
import {velocityState,partition,inventory} from '../seo-engine/growth/run.mjs';
import {verifiedRows} from '../seo-engine/growth/ingest-gsc.mjs';
import worker,{runCron} from '../seo-engine/growth/worker.mjs';
const url='https://thenitishkr.in/news/sample/';
const html=(body,robots='index,follow')=>`<!doctype html><html><head><title>Cybercrime and governance</title><meta name="robots" content="${robots}"><meta name="description" content="A report."><link rel="canonical" href="${url}"><script type="application/ld+json">${JSON.stringify({'@context':'https://schema.org','@type':'NewsArticle','@id':url+'#article',headline:'Cybercrime and governance'})}</script></head><body><nav>Rahul Gandhi Congress Punjab Kharar</nav><main><h1>Digital arrest in Bihar</h1>${body}</main><footer>Himachal Pradesh Mumbai Kolkata</footer></body></html>`;
const p=readPage(html('<p>Prime Minister Narendra Modi and MeitY discussed digital arrest complaint records in Patna.</p>'),url);
const term=x=>({keyword:x,source:'catalog',kind:'seed'});
test('catalog covers requested political leaders, parties, states and cities',()=>{
 for(const name of ['Narendra Modi','Rahul Gandhi','Himachal Pradesh','Bihar','Patna','Jamui','Delhi','Kolkata','Mumbai','Punjab','Chandigarh','Kharar','Bharatiya Janata Party','Indian National Congress','Aam Aadmi Party'])assert.ok(ENTITIES.some(e=>e.name===name),name);
 assert.ok(ENTITIES.find(e=>e.name==='Kolkata').aliases.includes('Calcutta'));
 const now=new Date('2027-01-01T00:00:00Z'),parts=[0,6,12,18].flatMap(h=>partition(SEEDS,new Date(now.getTime()+h*3600000)));
 assert.equal(new Set(parts).size,SEEDS.length);assert.equal(parts.length,SEEDS.length);
});
test('matches only source-supported geographic/political terms, not menus or unrelated trends',()=>{
 const result=mapCandidates([p],['Narendra Modi','Bihar','Patna','Rahul Gandhi','Punjab','Kharar','Mumbai','Narendra Modi election speech','digital arrest Bihar','movie star','MeitY'].map(term));
 const mapped=result.matches.map(x=>x.keyword);
 assert.ok(mapped.includes('Narendra Modi'));assert.ok(mapped.includes('Bihar'));assert.ok(mapped.includes('Patna'));assert.ok(mapped.includes('MeitY'));assert.ok(mapped.includes('digital arrest Bihar'));
 for(const bad of ['Rahul Gandhi','Punjab','Kharar','Mumbai','Narendra Modi election speech','movie star'])assert.ok(!mapped.includes(bad),bad);
 assert.equal(mapCandidates([readPage(html('<p>Narendra Modi in Bihar</p>','noindex'),url)],['Narendra Modi','Bihar'].map(term)).matches.length,0);
 assert.equal(safeQuery('person@example.com'),false);assert.equal(safeQuery('1234 5678 9012'),false);
});
test('schema enrichment is source-grounded, idempotent and preserves visible HTML byte-for-byte',()=>{
 const source=html('<p>Narendra Modi met officials in Patna on digital arrest.</p>');
 const page=readPage(source,url),after=enrich(source,page);
 assert.notEqual(after,source);
 assert.equal(after.slice(after.indexOf('<body')),source.slice(source.indexOf('<body')));
 assert.equal(enrich(after,page),after);
 const meta=JSON.parse(after.match(/<script type="application\/ld\+json">([\s\S]+?)<\/script>/)[1]);
 assert.ok(meta.mentions.some(e=>e.name==='Narendra Modi'));assert.ok(meta.mentions.some(e=>e.name==='Patna'));
 assert.ok(!meta.mentions.some(e=>e.name==='Rahul Gandhi'||e.name==='Mumbai'));
 assert.equal(enrich(source,readPage(source,url,false)),source);
 assert.ok(!mentionsFor(readPage(html('<p>No NDA to be signed and Congress proceedings.</p>'),url)).some(e=>e.name==='National Democratic Alliance'||e.name==='Indian National Congress'));
});
test('RSS parsing distinguishes measured trends from news and deduplicates',()=>{
 const xml='<rss><channel><item><title><![CDATA[Digital arrest India]]></title><ht:approx_traffic>200K+</ht:approx_traffic><pubDate>Fri, 1 Jan 2027 03:00:00 GMT</pubDate><link>https://example.org/?a=1&amp;b=2</link></item><item><title>Digital arrest India</title></item><item><title>Data &amp; privacy</title></item></channel></rss>';
 const d=new Date('2027-01-01T05:00:00Z'),r=parseRss(xml,'google','trend',d);
 assert.equal(r.length,2);assert.equal(r[0].metric,200000);assert.equal(r[0].bucket,'2027-01-01T05:00:00.000Z');assert.equal(r[0].sourceUrl,'https://example.org/?a=1&b=2');
 assert.equal(parseRss(xml,'news','news',d)[0].metric,null);
 assert.equal(velocityState({kind:'trend',recent_metric:150,previous_metric:100}).delta,50);
 assert.equal(velocityState({kind:'trend',recent_metric:150,previous_metric:null}).delta,null);
 assert.equal(velocityState({kind:'suggestion',recent_metric:150,previous_metric:100}).delta,null);
});
test('blocked feeds and suggestion providers cannot produce fake rankings or volume',async()=>{
 const f=await collectFeed({name:'rss',kind:'trend',url:'https://example.org/'},async()=>new Response('',{status:429}));
 assert.equal(f.status,'error');assert.equal(f.rows.length,0);
 const g=await collectSuggestions(ENGINES[0],'digital arrest',async()=>new Response(JSON.stringify(['digital arrest',['digital arrest cases','digital arrest cases','digital arrest India']])));
 assert.equal(g.rows.length,2);assert.ok(g.rows.every(r=>r.metric===null&&r.kind==='suggestion'));
 const d=await collectSuggestions(ENGINES[1],'digital arrest',async()=>new Response('{}'));assert.equal(d.status,'error');
 const social=await collectSocialTags(async()=>new Response(JSON.stringify([{name:'DigitalArrest',history:[{uses:'10'}]}])));
 assert.equal(social.rows[0].market,'GLOBAL');assert.equal(social.rows[0].keyword,'Digital Arrest');assert.equal(social.rows[0].kind,'social');
});
test('D1 writes are prepared, batched and respect 100-bound-parameter limit',()=>{
 const batches=rowsSql('INSERT INTO t (a,b,c) VALUES ',Array.from({length:40},()=>["x'); drop table t;--",1,null]));
 assert.equal(batches.length,2);assert.ok(batches.every(b=>b.params.length<=100&&!b.sql.includes('drop table')));
 const c=wranglerConfig('00000000-0000-0000-0000-000000000001');assert.equal(c.workers_dev,false);assert.equal(c.preview_urls,false);assert.deepEqual(c.routes,[]);assert.deepEqual(c.triggers.crons,['*/15 * * * *']);
});
test('D1 provisioning reuses the exact named database and does not create duplicates',async()=>{
 const calls=[],db=new D1({CLOUDFLARE_ACCOUNT_ID:'0'.repeat(32),CLOUDFLARE_API_TOKEN:'test'},async(u,o)=>{calls.push([u,o.method]);return new Response(JSON.stringify({success:true,result:[{name:'thenitishkr-growth-private',uuid:'00000000-0000-0000-0000-000000000001'}]}));});
 assert.equal(await db.connect({provision:true}),'00000000-0000-0000-0000-000000000001');
 assert.equal(calls.length,1);assert.equal(calls[0][1],'GET');
});
test('scheduled worker only returns 404, writes statuses and fails closed with no sources',async()=>{
 assert.equal(worker.fetch().status,404);assert.equal(worker.fetch().headers.get('X-Robots-Tag'),'noindex, nofollow');
 const stmts=[],db={prepare(sql){return {bind(...params){return {sql,params};}};},async batch(s){stmts.push(...s);}};
 await runCron({SEO_DB:db},async()=>new Response('<rss><channel><item><title>digital arrest India</title></item></channel></rss>'));
 assert.ok(stmts.some(s=>s.sql.includes('trend_samples')));assert.ok(stmts.some(s=>s.sql.includes('source_runs')));
 await assert.rejects(runCron({SEO_DB:db},async()=>new Response('',{status:403})),/No live trend/);
});
test('GSC ingestion rejects unauthenticated reports, foreign URLs and sensitive strings',()=>{
 const report={state:'VERIFIED',property:'https://thenitishkr.in/',analyticsWindow:{start:'2026-12-01',end:'2026-12-28'},analytics:{ok:true,data:{rows:[
  {keys:['digital arrest',url],clicks:1,impressions:10,ctr:.1,position:6},
  {keys:['person@example.com',url],clicks:1,impressions:10,ctr:.1,position:6},
  {keys:['digital arrest','https://other.example/'],clicks:1,impressions:10,ctr:.1,position:6}]}},inspection:[{url,state:'INDEXED'}]};
 const row=verifiedRows(report);assert.equal(row.metrics.length,1);assert.equal(row.indexing.length,1);
 assert.throws(()=>verifiedRows({...report,state:'UNCONFIGURED'}),/No authenticated/);
});
test('source inventory checks canonical sitemap and keeps noindex pages out of optimisation',t=>{
 const root=fs.mkdtempSync(path.join(os.tmpdir(),'growth-fixture-')); t.after(()=>fs.rmSync(root,{recursive:true,force:true}));
 fs.mkdirSync(path.join(root,'site/news/sample'),{recursive:true});fs.mkdirSync(path.join(root,'dist'));fs.writeFileSync(path.join(root,'site/news/sample/index.html'),html('<p>Patna</p>'));
 fs.writeFileSync(path.join(root,'site/index.html'),html('<p>Research</p>').replaceAll(url,'https://thenitishkr.in/'));
 fs.writeFileSync(path.join(root,'dist/sitemap.xml'),'<urlset><url><loc>https://thenitishkr.in/</loc></url><url><loc>'+url+'</loc></url></urlset>');
 assert.equal(inventory(path.join(root,'site'),path.join(root,'dist/sitemap.xml')).filter(x=>x.indexable).length,2);
});
if(fs.existsSync('dist/sitemap.xml'))test('production build contains no private backend or trend output',()=>{
 for(const name of ['seo-engine','growth-wrangler.json','growth','private-data','api/growth.json','api/trends.json','search-console-report.json'])assert.ok(!fs.existsSync(path.join('dist',name)),name);
 const pages=inventory();assert.ok(pages.filter(p=>p.indexable).length>0);
 const vocabulary=sourceVocabulary(pages);for(const page of pages.filter(p=>p.indexable))assert.ok(vocabulary.some(v=>v.url===page.url),page.url);
});

test('India news RSS retries a transient timeout once, never bypasses blocking, and reports persistent failure',async()=>{
 const feed={name:'google-news-in',kind:'news',url:'https://news.google.com/rss?hl=en-IN&gl=IN&ceid=IN:en'};
 let calls=0; const good='<rss><channel><item><title>India digital arrest update</title></item></channel></rss>';
 const recovered=await collectFeed(feed,async()=>{if(++calls===1)throw new DOMException('timed out','TimeoutError');return new Response(good);});
 assert.equal(calls,2);assert.equal(recovered.status,'ok');assert.equal(recovered.rows.length,1);
 calls=0;const blocked=await collectFeed(feed,async()=>{calls++;return new Response('',{status:429});});
 assert.equal(calls,1);assert.equal(blocked.status,'error');
 calls=0;const outage=await collectFeed(feed,async()=>{calls++;return new Response('',{status:503});});
 assert.equal(calls,2);assert.equal(outage.status,'error');assert.equal(outage.rows.length,0);
});
