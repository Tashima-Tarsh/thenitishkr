// Scheduled-only Worker, no route, workers.dev/preview disabled. Never returns data.
import {RSS_FEEDS,collectFeed} from './feeds.mjs';
import {sampleSQL,sourceSQL,sampleParams,eventParams,rowsSql} from './storage.mjs';
export async function runCron(env,fetcher=fetch,now=new Date()) {
 if(!env.SEO_DB)throw Error('SEO_DB binding missing');
 const reports=await Promise.all(RSS_FEEDS.map(f=>collectFeed(f,fetcher,now,12)));
 const statements=[
  ...rowsSql(sampleSQL,reports.flatMap(r=>r.rows).map(sampleParams)),
  ...rowsSql(sourceSQL,reports.map(r=>eventParams(r,now)))
 ];
 await env.SEO_DB.batch(statements.map(x=>env.SEO_DB.prepare(x.sql).bind(...x.params)));
 // No titles or private data in logs. Empty is not counted as successful.
 const successes=reports.filter(r=>r.status==='ok').length;
 console.log('SEO scheduled collection:',successes,'sources;',reports.reduce((s,r)=>s+r.rows.length,0),'items');
 if(!successes)throw Error('No live trend source produced data; see private source_runs.');
 return successes;
}
export default {
 fetch(){return new Response('Not found',{status:404,headers:{'X-Robots-Tag':'noindex, nofollow','Cache-Control':'no-store'}});},
 async scheduled(_event,env,ctx){ctx.waitUntil(runCron(env));},
};
