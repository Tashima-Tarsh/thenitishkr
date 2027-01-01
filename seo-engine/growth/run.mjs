import fs from 'node:fs';
import path from 'node:path';
import {randomUUID} from 'node:crypto';
import {fileURLToPath} from 'node:url';
import {SEEDS,CORE_WORDS} from './catalog.mjs';
import {SITE,readPage,norm,safeQuery,mapCandidates,sourceVocabulary,words} from './relevance.mjs';
import {RSS_FEEDS,focusedFeeds,ENGINES,collectFeed,collectSuggestions,collectSocialTags} from './feeds.mjs';
import {rowsSql,sampleSQL,sourceSQL,sampleParams,eventParams} from './storage.mjs';
import {D1} from './d1.mjs';
const msDay=86400000;
const dateOf=(d,offset=0)=>new Date(d.getTime()+offset*msDay).toISOString();
function listHtml(root,dir=root) {
 return fs.readdirSync(dir,{withFileTypes:true}).flatMap(x=>{
  if(x.name.startsWith('.'))return [];
  const absolute=path.join(dir,x.name);
  return x.isDirectory()?listHtml(root,absolute):x.isFile()&&/\.html$/.test(x.name)?[absolute]:[];
 });
}
export function inventory(siteRoot='site',sitemapPath='dist/sitemap.xml') {
 const xml=fs.readFileSync(sitemapPath,'utf8');
 const sitemap=new Set([...xml.matchAll(/<loc>(https:\/\/thenitishkr\.in\/[^<]*)<\/loc>/g)].map(m=>m[1]));
 if(!sitemap.has(SITE+'/'))throw Error('Canonical sitemap missing');
 const pages=listHtml(siteRoot).map(file=>{
  const name=path.relative(siteRoot,file).split(path.sep).join('/');
  const url=SITE+'/'+name.replace(/(^|\/)index\.html$/,'$1');
  return readPage(fs.readFileSync(file,'utf8'),url,sitemap.has(url));
 });
 const included=new Set(pages.filter(p=>p.indexable).map(p=>p.url));
 const missing=[...sitemap].filter(u=>!u.endsWith('.pdf')&&!included.has(u));
 if(missing.length)throw Error('Sitemap has '+missing.length+' HTML pages without exact indexable source');
 return pages;
}
export const partition=(seeds,now)=>seeds.filter((_s,i)=>i%4===Math.floor(now.getUTCHours()/6));
const pause=ms=>new Promise(resolve=>setTimeout(resolve,ms));
function summaryReports(results,now) {
 const grouped=new Map();
 for(const r of results){
  const g=grouped.get(r.source)||{source:r.source,kind:r.kind,rows:[],errors:0,attempts:0};
  g.attempts++;if(r.status==='error')g.errors++;g.rows.push(...r.rows);grouped.set(r.source,g);
 }
 return [...grouped.values()].map(g=>({...g,status:g.rows.length?(g.errors?'partial':'ok'):(g.errors?'error':'empty'),error:g.errors?g.errors+' of '+g.attempts+' source requests failed':null,now}));
}
export function velocityState(row) {
 const a=row.recent_metric,b=row.previous_metric;
 // Google Trends approximate traffic only; suggestions/news are observations,
 // never fabricated search volume. A missing prior measurement is not zero.
 const delta=row.kind==='trend'&&a!==null&&b!==null&&a!==undefined&&b!==undefined&&Number(b)>0?Math.round((Number(a)-Number(b))/Number(b)*1000)/10:null;
 return {delta,state:delta===null?'INSUFFICIENT_VOLUME_HISTORY':delta>15?'RISING':delta< -15?'DECLINING':'STABLE'};
}
async function collectAll(now) {
 // GitHub collection also refreshes the global feeds if edge scheduling fails.
 const reports=await Promise.all([...RSS_FEEDS,...focusedFeeds()].map(f=>collectFeed(f,fetch,now,15)));
 reports.push(await collectSocialTags(fetch,now));
 // Rotate all public editorial seeds through four six-hour slots, max 3 sources.
 for(const seed of partition(SEEDS,now)) for(const engine of ENGINES) {
  reports.push(await collectSuggestions(engine,seed,fetch,now));
  // No retry storm or source blocking circumvention.
  await pause(1100);
 }
 return reports;
}
function pickCandidates(history,metrics) {
 const out=[],seen=new Set();
 function add(r) {
  if(!safeQuery(r.keyword))return;
  const key=norm(r.keyword);
  if(seen.has(key))return;seen.add(key);out.push(r);
 }
 // Prefer first-party query observations; these never go to suggestion providers.
 for(const row of metrics) add({keyword:row.query,source:'gsc',kind:'site-search-query',page:row.page,metric:row.impressions});
 for(const row of history) add({keyword:row.keyword,source:row.source,kind:row.kind,metric:row.recent_metric??null});
 for(const keyword of SEEDS)add({keyword,source:'catalog',kind:'editorial-seed',metric:null});
 return out.slice(0,1200);
}
export async function runGrowth({now=new Date(),db=null,offline=false}={}) {
 const pages=inventory(),indexable=pages.filter(p=>p.indexable),articles=indexable.filter(p=>p.isArticle),vocabulary=sourceVocabulary(pages);
 if(offline) {
  const planned=mapCandidates(pages,SEEDS.map(keyword=>({keyword,kind:'editorial-seed',source:'catalog'})));
  console.log('Offline inventory verified:',pages.length,'HTML;',indexable.length,'indexable;',articles.length,'news articles;',planned.matches.length,'evidenced mappings;',vocabulary.length,'page keywords.');
  return {pages:pages.length,indexable:indexable.length,articles:articles.length,mapped:planned.matches.length,pageKeywords:vocabulary.length};
 }
 db=db||new D1();await db.connect();await db.migrate();
 const timestamp=now.toISOString();
 const reports=await collectAll(now),groups=summaryReports(reports,now);
 await db.mutate(rowsSql(sampleSQL,reports.flatMap(r=>r.rows).map(sampleParams)));
 await db.mutate(rowsSql(sourceSQL,groups.map(g=>eventParams(g,now))));
 // 35-day public trend history, no arbitrary or private URL scraping.
 const h=await db.query(`SELECT source,kind,normalized,MAX(keyword) AS keyword,
  MAX(CASE WHEN observed_at>=? THEN metric END) AS recent_metric,
  MAX(CASE WHEN observed_at<? THEN metric END) AS previous_metric,
  SUM(CASE WHEN observed_at>=? THEN 1 ELSE 0 END) AS recent_observations,
  SUM(CASE WHEN observed_at<? THEN 1 ELSE 0 END) AS previous_observations
  FROM trend_samples WHERE observed_at>=? GROUP BY source,kind,normalized
  HAVING recent_observations>0 ORDER BY (kind='trend') DESC,recent_metric DESC,recent_observations DESC LIMIT 1800`,
  [dateOf(now,-1),dateOf(now,-1),dateOf(now,-1),dateOf(now,-1),dateOf(now,-2)]);
 await db.mutate(rowsSql('INSERT OR REPLACE INTO trend_velocity (normalized,source,kind,keyword,recent_metric,previous_metric,delta_percent,recent_observations,previous_observations,state,checked_at) VALUES ',
  h.map(r=>[r.normalized,r.source,r.kind,r.keyword,r.recent_metric??null,r.previous_metric??null,velocityState(r).delta,r.recent_observations,r.previous_observations,velocityState(r).state,timestamp])));
 const metrics=await db.query(`SELECT query,page,impressions,clicks,position,ctr FROM search_metrics
  WHERE window_end=(SELECT MAX(window_end) FROM search_metrics)
  ORDER BY (position BETWEEN 4 AND 20) DESC, impressions DESC LIMIT 300`);
 const candidates=pickCandidates(h,metrics),plan=mapCandidates(pages,candidates,600);
 await db.mutate(rowsSql('INSERT OR REPLACE INTO page_inventory (url,title,indexable,is_article,entities,updated_at) VALUES ',pages.map(p=>[p.url,p.title,+p.indexable,+p.isArticle,JSON.stringify(p.entities),timestamp])));
 await db.mutate(rowsSql('INSERT OR REPLACE INTO page_keywords (url,normalized,keyword,method,score,updated_at) VALUES ',vocabulary.map(v=>[v.url,v.normalized,v.keyword,v.method,v.score,timestamp])));
 await db.mutate(rowsSql('INSERT OR REPLACE INTO opportunities (normalized,url,keyword,score,source,kind,evidence,entities,hashtag,primary_page,overlap_count,observed_metric,updated_at,state) VALUES ',
  plan.matches.map(m=>[m.normalized,m.url,m.keyword,m.score,m.source,m.kind,m.evidence,JSON.stringify(m.entities),m.hashtag,+m.primary,m.overlapCount,m.metric,timestamp,'REVIEW_METADATA_OR_CONTENT'])));
 await db.mutate(rowsSql('INSERT OR REPLACE INTO content_gaps (normalized,keyword,source,kind,state,reason,updated_at) VALUES ',plan.gaps.map(g=>[g.normalized,g.keyword,g.source,g.kind,g.state,g.reason,timestamp])));
 // Generated telemetry retention; never touch editorial records or unrelated DBs.
 await db.query('DELETE FROM trend_samples WHERE observed_at<?',[dateOf(now,-35)]);
 await db.query('DELETE FROM source_runs WHERE checked_at<?',[dateOf(now,-35)]);
 await db.query('DELETE FROM trend_velocity WHERE checked_at<?',[dateOf(now,-3)]);
 await db.query('DELETE FROM growth_runs WHERE started_at<?',[dateOf(now,-120)]);
 await db.query('DELETE FROM opportunities WHERE updated_at<?',[dateOf(now,-3)]);
 await db.query('DELETE FROM content_gaps WHERE updated_at<?',[dateOf(now,-3)]);
 await db.query('DELETE FROM page_keywords WHERE updated_at<?',[dateOf(now,-7)]);
 await db.query('DELETE FROM page_inventory WHERE updated_at<?',[dateOf(now,-7)]);
 const ok=groups.filter(g=>g.rows.length>0).length,failed=groups.filter(g=>g.errors>0||g.status==='empty').length;
 const state=ok===0?'FAILED_LIVE_SOURCES':failed?'PARTIAL_SOURCES':'VERIFIED_RUN';
 const counts={checked_pages:pages.length,indexable:indexable.length,articles:articles.length,candidates:candidates.length,mapped:plan.matches.length,gaps:plan.gaps.length,successful_sources:ok,failed_sources:failed,state};
 await db.query('INSERT INTO growth_runs (run_id,started_at,checked_pages,indexable,articles,candidates,mapped,gaps,successful_sources,failed_sources,state) VALUES (?,?,?,?,?,?,?,?,?,?,?)',[randomUUID(),timestamp,...Object.values(counts)]);
 console.log('Private growth run:',JSON.stringify({...counts,pageKeywords:vocabulary.length})); // aggregate numbers only
 if(ok===0)throw Error('Every live trend/keyword source was empty or blocked; see private source status.');
 return counts;
}
if(process.argv[1]&&path.resolve(process.argv[1])===fileURLToPath(import.meta.url))runGrowth({offline:process.argv.includes('--offline')}).catch(e=>{console.error(e.message);process.exitCode=1;});
