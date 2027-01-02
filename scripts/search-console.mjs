import fs from 'node:fs';
import path from 'node:path';
import {createSign} from 'node:crypto';
import {fileURLToPath} from 'node:url';

const SITE='https://thenitishkr.in';
const GOOGLE_TOKEN='https://oauth2.googleapis.com/token';
const scope='https://www.googleapis.com/auth/webmasters.readonly';
const PROPERTIES=['sc-domain:thenitishkr.in','https://thenitishkr.in/'];
const b64=value=>Buffer.from(JSON.stringify(value)).toString('base64url');

export async function googleAuth(env=process.env, fetcher=fetch) {
  const mode=(env.GSC_AUTH_MODE||'').trim();
  if(mode && !['oauth','wif'].includes(mode))throw Error('Invalid GSC_AUTH_MODE; use oauth or wif');
  if(mode==='oauth'){
    const credentials={client_id:env.GSC_OAUTH_CLIENT_ID?.trim(),client_secret:env.GSC_OAUTH_CLIENT_SECRET?.trim(),refresh_token:env.GSC_OAUTH_REFRESH_TOKEN?.trim()};
    if(Object.values(credentials).some(v=>!v))throw Error('OAuth mode requires all three encrypted GSC OAuth secrets');
    let res;try{res=await fetcher(GOOGLE_TOKEN,{method:'POST',headers:{'content-type':'application/x-www-form-urlencoded'},body:new URLSearchParams({grant_type:'refresh_token',...credentials}),signal:AbortSignal.timeout(15000)});}catch{throw Error('Google OAuth token refresh network failure');}
    const data=await res.json().catch(()=>({}));
    if(!res.ok||typeof data.access_token!=='string'||!data.access_token.trim()){
      const reason=['invalid_grant','invalid_client','unauthorized_client','invalid_scope','temporarily_unavailable'].includes(data.error)?data.error:'token_exchange_failed';
      throw Error('Google OAuth token refresh failed (HTTP '+res.status+'; '+reason+')');
    }
    // Refresh responses may omit scope when unchanged. If reported, enforce exact consent.
    if(data.scope!==undefined&&(typeof data.scope!=='string'||data.scope.trim()!==scope))throw Error('OAuth token scope is not exactly Search Console read-only');
    return {token:data.access_token.trim(),method:'oauth-refresh'};
  }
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
const SAFE_REASONS=new Set(['permissionDenied','forbidden','insufficientPermissions','accessNotConfigured','quotaExceeded','rateLimitExceeded','userRateLimitExceeded','authError','invalidCredentials','PERMISSION_DENIED','UNAUTHENTICATED','RESOURCE_EXHAUSTED','SERVICE_DISABLED','INVALID_ARGUMENT','NOT_FOUND']);
function safeReason(data){
  const candidates=[data?.error?.status,...(Array.isArray(data?.error?.errors)?data.error.errors.map(e=>e?.reason):[])];
  return candidates.find(r=>SAFE_REASONS.has(r));
}
async function query(api,body,token,fetcher=fetch){
  try {
    const res=await fetcher(api,{method:body===undefined?'GET':'POST',headers:{authorization:'Bearer '+token,'content-type':'application/json'},...(body===undefined?{}:{body:JSON.stringify(body)}),signal:AbortSignal.timeout(20000)});
    const data=await res.json().catch(()=>({}));
    return res.ok?{ok:true,data}:{ok:false,http:res.status,reason:safeReason(data)};
  } catch {return {ok:false,error:'network_error'};}
}
export async function checkPropertyAccess(property,token,fetcher=fetch){
  if(!PROPERTIES.includes(property))throw Error('Select one of the exact canonical Search Console properties.');
  const r=await query('https://www.googleapis.com/webmasters/v3/sites/'+encodeURIComponent(property),undefined,token,fetcher);
  if(!r.ok)throw Error('Search Console property access failed ('+(r.http?'HTTP '+r.http:'network error')+(r.reason?'; '+r.reason:'')+'). No URL inspections were attempted.');
  if(r.data?.siteUrl!==property||!['siteOwner','siteFullUser','siteRestrictedUser'].includes(r.data?.permissionLevel))throw Error('Search Console property response did not confirm verified access. No URL inspections were attempted.');
  return r.data.permissionLevel;
}
export async function inspect(url,property,token,fetcher=fetch){
  if(!PROPERTIES.includes(property))throw Error('Select one of the exact canonical Search Console properties.');
  if(new URL(url).origin!==SITE)throw Error('Not a canonical website URL');
  const result=await query('https://searchconsole.googleapis.com/v1/urlInspection/index:inspect',{inspectionUrl:url,siteUrl:property,languageCode:'en-IN'},token,fetcher);
  const r=result.data?.inspectionResult?.indexStatusResult;
  if(!result.ok||!r?.verdict)return {url,state:'UNKNOWN',http:result.http,reason:result.reason,error:result.error};
  return {url,state:r.verdict==='PASS'?'INDEXED':r.verdict==='FAIL'?'NOT_INDEXED':'REVIEW',verdict:r.verdict,coverageState:r.coverageState,googleCanonical:r.googleCanonical,userCanonical:r.userCanonical,lastCrawlTime:r.lastCrawlTime,pageFetchState:r.pageFetchState};
}
async function run(){
  const property=process.env.GSC_SITE_URL||'sc-domain:thenitishkr.in';
  if(!PROPERTIES.includes(property))throw Error('Select one of the exact canonical Search Console properties.');
  const auth=await googleAuth();
  fs.mkdirSync('.build',{recursive:true});
  let report={property,checkedAt:new Date().toISOString(),authMethod:auth.method,inspection:[],analytics:null};
  if(!auth.token){
    report.state='UNCONFIGURED';fs.writeFileSync('.build/search-console-report.json',JSON.stringify(report,null,2));
    console.log('Search Console credentials unavailable; indexed status remains UNKNOWN. No submission has been attempted.');if(process.argv.includes('--require-auth'))process.exitCode=2;return;
  }
  report.permissionLevel=await checkPropertyAccess(property,auth.token);
  console.log('Search Console property access confirmed:',report.permissionLevel,'using',auth.method);
  const xml=fs.readFileSync('dist/sitemap.xml','utf8');
  const urls=[...xml.matchAll(/<loc>(https:\/\/thenitishkr\.in\/[^<]*)<\/loc>/g)].map(x=>x[1]);
  for(let i=0;i<urls.length;i+=4)report.inspection.push(...await Promise.all(urls.slice(i,i+4).map(u=>inspect(u,property,auth.token))));
  const end=new Date(Date.now()-3*86400000).toISOString().slice(0,10),start=new Date(Date.now()-30*86400000).toISOString().slice(0,10);
  report.analyticsWindow={start,end};
  report.analytics=await query('https://www.googleapis.com/webmasters/v3/sites/'+encodeURIComponent(property)+'/searchAnalytics/query',{startDate:start,endDate:end,dimensions:['query','page'],rowLimit:25000,dataState:'final'},auth.token);
  if(!urls.length)throw Error('No canonical URLs found in release sitemap');
  report.state=report.inspection.every(r=>r.state!=='UNKNOWN')&&report.analytics.ok?'VERIFIED':'PARTIAL_OR_AUTH_ERROR';
  fs.writeFileSync('.build/search-console-report.json',JSON.stringify(report,null,2)+'\n');
  console.log('Search Console URL Inspection:',report.inspection.length,'URLs;',report.inspection.filter(x=>x.state==='INDEXED').length,'INDEXED;',report.inspection.filter(x=>x.state==='UNKNOWN').length,'UNKNOWN; query data',report.analytics.ok?'available':'unavailable');
  console.log('Search Console query/page observations:',report.analytics.ok?(report.analytics.data?.rows?.length||0):'unavailable');
  if(report.state!=='VERIFIED'){
    const failures={};
    for(const row of report.inspection.filter(x=>x.state==='UNKNOWN')){
      const key=row.http?'HTTP '+row.http+(row.reason?' '+row.reason:''):(row.error||'invalid_response');
      failures[key]=(failures[key]||0)+1;
    }
    console.error('Search Console verification incomplete:',JSON.stringify({inspectionFailures:failures,analyticsHttp:report.analytics.http,analyticsReason:report.analytics.reason,analyticsError:report.analytics.error}));
    process.exitCode=1;
  }
}
if(process.argv[1]&&path.resolve(process.argv[1])===fileURLToPath(import.meta.url))run().catch(e=>{console.error(e.message);process.exitCode=1;});
