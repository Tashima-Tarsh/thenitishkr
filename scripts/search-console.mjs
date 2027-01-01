import fs from 'node:fs';
import path from 'node:path';
import {createSign} from 'node:crypto';
import {fileURLToPath} from 'node:url';

const SITE='https://thenitishkr.in';
const GOOGLE_TOKEN='https://oauth2.googleapis.com/token';
const scope='https://www.googleapis.com/auth/webmasters.readonly';
const b64=value=>Buffer.from(JSON.stringify(value)).toString('base64url');

export async function googleAuth(env=process.env, fetcher=fetch) {
  if(env.GSC_ACCESS_TOKEN?.trim())return {token:env.GSC_ACCESS_TOKEN.trim(),method:'access-token'};
  if(!env.GOOGLE_SERVICE_ACCOUNT_JSON?.trim())return {method:'unconfigured'};
  let service;try{service=JSON.parse(env.GOOGLE_SERVICE_ACCOUNT_JSON);}catch{throw Error('Invalid service-account JSON');}
  if(!service.client_email||!service.private_key)throw Error('Service-account email or private key is missing');
  const now=Math.floor(Date.now()/1000);
  const signed=b64({alg:'RS256',typ:'JWT'})+'.'+b64({iss:service.client_email,scope,aud:GOOGLE_TOKEN,iat:now,exp:now+3500});
  const assertion=signed+'.'+createSign('RSA-SHA256').update(signed).sign(service.private_key,'base64url');
  const res=await fetcher(GOOGLE_TOKEN,{method:'POST',headers:{'content-type':'application/x-www-form-urlencoded'},body:new URLSearchParams({grant_type:'urn:ietf:params:oauth:grant-type:jwt-bearer',assertion}),signal:AbortSignal.timeout(15000)});
  const data=await res.json().catch(()=>({}));
  if(!res.ok||!data.access_token)throw Error('Google service-account token exchange failed (HTTP '+res.status+')');
  return {token:data.access_token,method:'service-account'};
}
async function query(api,body,token,fetcher=fetch){
  try {
    const res=await fetcher(api,{method:'POST',headers:{authorization:'Bearer '+token,'content-type':'application/json'},body:JSON.stringify(body),signal:AbortSignal.timeout(20000)});
    const data=await res.json().catch(()=>({}));
    return res.ok?{ok:true,data}:{ok:false,http:res.status};
  } catch (e) {return {ok:false,error:e.name||'network error'};}
}
export async function inspect(url,property,token,fetcher=fetch){
  if(new URL(url).origin!==SITE)throw Error('Not a canonical website URL');
  const result=await query('https://searchconsole.googleapis.com/v1/urlInspection/index:inspect',{inspectionUrl:url,siteUrl:property,languageCode:'en-IN'},token,fetcher);
  const r=result.data?.inspectionResult?.indexStatusResult;
  if(!result.ok||!r?.verdict)return {url,state:'UNKNOWN',http:result.http,error:result.error};
  return {url,state:r.verdict==='PASS'?'INDEXED':r.verdict==='FAIL'?'NOT_INDEXED':'REVIEW',verdict:r.verdict,coverageState:r.coverageState,googleCanonical:r.googleCanonical,userCanonical:r.userCanonical,lastCrawlTime:r.lastCrawlTime,pageFetchState:r.pageFetchState};
}
async function run(){
  const property=process.env.GSC_SITE_URL||'sc-domain:thenitishkr.in';
  if(!['sc-domain:thenitishkr.in','https://thenitishkr.in/'].includes(property))throw Error('Select one of the exact canonical Search Console properties.');
  const auth=await googleAuth();
  fs.mkdirSync('.build',{recursive:true});
  let report={property,checkedAt:new Date().toISOString(),authMethod:auth.method,inspection:[],analytics:null};
  if(!auth.token){
    report.state='UNCONFIGURED';fs.writeFileSync('.build/search-console-report.json',JSON.stringify(report,null,2));
    console.log('Search Console credentials unavailable; indexed status remains UNKNOWN. No submission has been attempted.');if(process.argv.includes('--require-auth'))process.exitCode=2;return;
  }
  const xml=fs.readFileSync('dist/sitemap.xml','utf8');
  const urls=[...xml.matchAll(/<loc>(https:\/\/thenitishkr\.in\/[^<]*)<\/loc>/g)].map(x=>x[1]);
  for(let i=0;i<urls.length;i+=4)report.inspection.push(...await Promise.all(urls.slice(i,i+4).map(u=>inspect(u,property,auth.token))));
  const end=new Date(Date.now()-3*86400000).toISOString().slice(0,10),start=new Date(Date.now()-30*86400000).toISOString().slice(0,10);
  report.analyticsWindow={start,end};
  report.analytics=await query('https://www.googleapis.com/webmasters/v3/sites/'+encodeURIComponent(property)+'/searchAnalytics/query',{startDate:start,endDate:end,dimensions:['query','page'],rowLimit:25000,dataState:'final'},auth.token);
  report.state=report.inspection.every(r=>r.state!=='UNKNOWN')&&report.analytics.ok?'VERIFIED':'PARTIAL_OR_AUTH_ERROR';
  fs.writeFileSync('.build/search-console-report.json',JSON.stringify(report,null,2)+'\n');
  console.log('Search Console URL Inspection:',report.inspection.length,'URLs;',report.inspection.filter(x=>x.state==='INDEXED').length,'INDEXED;',report.inspection.filter(x=>x.state==='UNKNOWN').length,'UNKNOWN; query data',report.analytics.ok?'available':'unavailable');
  if(report.state!=='VERIFIED')process.exitCode=1;
}
if(process.argv[1]&&path.resolve(process.argv[1])===fileURLToPath(import.meta.url))run().catch(e=>{console.error(e.message);process.exitCode=1;});
