import fs from 'node:fs';
import {checkHistoricalUrl} from './historical-response.mjs';
const origin='https://thenitishkr.in';
const records=JSON.parse(fs.readFileSync('scripts/historical-url-policy.json','utf8'));
const unique=[...new Map(records.map(r=>[r.path,r])).values()];
const failures=[];
const counts={301:0,410:0};
let cursor=0;
await Promise.all(Array.from({length:6},async()=>{
  while(cursor<unique.length){
    const row=unique[cursor++];
    const result=await checkHistoricalUrl(row,{origin});
    if(!result.ok) failures.push(result.failure+' after '+result.attempts+' attempts');
    else {
      counts[result.status]++;
      if(result.attempts>1) console.log('Recovered historical response for '+row.path+' on attempt '+result.attempts);
    }
  }
}));
const proxy=await fetch(origin+'/rss-proxy?feed=substack',{redirect:'manual',signal:AbortSignal.timeout(15000)});
if(proxy.status!==410) failures.push('Retired newsletter proxy returned '+proxy.status);
await proxy.body?.cancel();
for(const path of ['/newsroom-admin/','/newsroom-admin/app.js','/api/newsroom','/api/newsroom/seo','/api/newsroom/drafts']){
  try {
    const res=await fetch(origin+path,{redirect:'manual',signal:AbortSignal.timeout(15000)});
    if(res.status!==410||!/noindex/i.test(res.headers.get('x-robots-tag')||''))failures.push(path+' did not return retired noindex response');
    await res.body?.cancel();
  } catch(e){failures.push(path+' '+e.message)}
}
if(failures.length){console.error(failures.join('\n'));process.exitCode=1}
else console.log('Verified '+unique.length+' distinct historical URLs ('+records.length+' report entries): '+counts[301]+' canonical redirects and '+counts[410]+' retired responses; obsolete proxy and five retired CMS routes return 410.');
