import fs from 'node:fs';
import path from 'node:path';
import {fileURLToPath} from 'node:url';
import {D1} from './d1.mjs';
import {SITE,safeQuery} from './relevance.mjs';
import {rowsSql} from './storage.mjs';
const siteUrl=url=>{try {const u=new URL(url);return u.origin===SITE&&!u.search&&!u.hash;}catch{return false;}};
const finite=(n,min=0,max=Number.MAX_SAFE_INTEGER)=>Number.isFinite(n)&&n>=min&&n<=max;
export function verifiedRows(report,now=new Date()) {
 if(!report||report.state!=='VERIFIED'||!report.analytics?.ok||!['sc-domain:thenitishkr.in',SITE+'/'].includes(report.property))throw Error('No authenticated verified Search Console report to ingest');
 const w=report.analyticsWindow;
 if(!w||!/^\d{4}-\d{2}-\d{2}$/.test(w.start)||!/^\d{4}-\d{2}-\d{2}$/.test(w.end)||w.start>w.end)throw Error('Search Console date window missing or invalid');
 const checked=now.toISOString();
 const analytics=(report.analytics.data?.rows||[]).filter(r=>safeQuery(r.keys?.[0])&&siteUrl(r.keys?.[1])&&finite(r.clicks)&&finite(r.impressions)&&finite(r.ctr,0,1)&&finite(r.position,0,10000)).sort((a,b)=>b.impressions-a.impressions).slice(0,1500);
 const indexing=(report.inspection||[]).filter(r=>siteUrl(r.url)&&['INDEXED','NOT_INDEXED','REVIEW'].includes(r.state));
 return {metrics:analytics.map(r=>[w.end,w.start,r.keys[0],r.keys[1],r.clicks,r.impressions,r.ctr,r.position,checked]),
 indexing:indexing.map(r=>[r.url,r.state,r.coverageState||null,r.googleCanonical||null,r.lastCrawlTime||null,checked])};
}
export async function ingest(file='.build/search-console-report.json',db=new D1(),now=new Date()) {
 const rows=verifiedRows(JSON.parse(fs.readFileSync(file,'utf8')),now);
 await db.connect();await db.migrate();
 await db.mutate(rowsSql('INSERT OR REPLACE INTO search_metrics (window_end,window_start,query,page,clicks,impressions,ctr,position,checked_at) VALUES ',rows.metrics));
 await db.mutate(rowsSql('INSERT OR REPLACE INTO indexing_status (url,state,coverage,google_canonical,last_crawl,checked_at) VALUES ',rows.indexing));
 await db.query('DELETE FROM search_metrics WHERE window_end<?',[new Date(now.getTime()-120*86400000).toISOString().slice(0,10)]);
 console.log('Private Search Console feedback stored:',rows.metrics.length,'query/page observations;',rows.indexing.length,'URL statuses. No indexing request sent.');
}
if(process.argv[1]&&path.resolve(process.argv[1])===fileURLToPath(import.meta.url))ingest().catch(e=>{console.error(e.message);process.exitCode=1;});
