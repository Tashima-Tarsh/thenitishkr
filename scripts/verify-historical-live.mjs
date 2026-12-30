import fs from 'node:fs';
const origin='https://thenitishkr.in';
const records=JSON.parse(fs.readFileSync('scripts/historical-url-policy.json','utf8'));
const unique=[...new Map(records.map(r=>[r.path,r])).values()];
const failures=[];
const counts={301:0,410:0};
let cursor=0;
await Promise.all(Array.from({length:6},async()=>{
  while(cursor<unique.length){
    const row=unique[cursor++];
    try{
      const response=await fetch(origin+row.path,{redirect:'manual',signal:AbortSignal.timeout(15000)});
      const actual=response.status;
      // 301 comparisons accept a relative Location only if it resolves to the exact expected native target.
      const location=response.headers.get('location');
      const matches=actual===row.status&&(row.status!==301||location&&new URL(location,origin).href===origin+row.target);
      await response.body?.cancel();
      if(!matches) failures.push(row.path+' expected '+row.status+' '+(row.target||'')+' got '+actual+' '+(location||''));
      else counts[actual]++;
    }catch(error){failures.push(row.path+' '+error.message)}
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
