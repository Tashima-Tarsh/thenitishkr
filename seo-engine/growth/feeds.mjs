import {clean,norm,safeQuery} from './relevance.mjs';
export const RSS_FEEDS = Object.freeze([
 {name:'google-trends-in',kind:'trend',url:'https://trends.google.com/trending/rss?geo=IN'},
 {name:'google-news-in',kind:'news',url:'https://news.google.com/rss?hl=en-IN&gl=IN&ceid=IN:en'},
]);
export const regionalQueries=[
 'India (digital arrest OR cybercrime OR data breach OR public accountability)',
 '(Himachal Pradesh OR Kangra OR Shimla OR Dharamshala OR Nagrota Bagwan) (governance OR cybersecurity OR public grievance)',
 '(Bihar OR Patna OR Jamui) (governance OR cybercrime OR public grievance)',
 '(Punjab OR Chandigarh OR Kharar OR Mohali OR Haryana) (governance OR cybersecurity OR public grievance)',
 '(Delhi OR Kolkata OR Mumbai) (data breach OR cybercrime OR public accountability)',
 '(Narendra Modi OR Rahul Gandhi OR BJP OR Congress OR Aam Aadmi Party) (governance OR data protection OR accountability)',
];
export function focusedFeeds() {
 return regionalQueries.map((q,i)=>({name:'google-news-topic-'+i,kind:'news',url:'https://news.google.com/rss/search?'+new URLSearchParams({q,hl:'en-IN',gl:'IN',ceid:'IN:en'})}));
}
const field=(item,tag)=>clean(item.match(new RegExp('<'+tag+'(?:\\s[^>]*)?>([\\s\\S]*?)<\\/'+tag+'>','i'))?.[1]??'');
function approx(s) {
 const m=String(s).replaceAll(',','').match(/^\s*(\d+(?:\.\d+)?)\s*([kmb])?\+?\s*$/i);
 return m?Math.round(Number(m[1])*({k:1000,m:1000000,b:1000000000}[m[2]?.toLowerCase()]||1)):null;
}
export function parseRss(xml,source,kind,now=new Date(),limit=20) {
 const text=String(xml);
 if(!/<rss\b|<channel\b/i.test(text))throw Error('unexpected-feed');
 const time=now.toISOString(),bucket=time.slice(0,13)+':00:00.000Z',rows=[],seen=new Set();
 for(const m of text.matchAll(/<item\b[^>]*>([\s\S]*?)<\/item>/gi)){
  const keyword=field(m[1],'title');
  if(!safeQuery(keyword)||seen.has(norm(keyword)))continue;
  seen.add(norm(keyword));
  const link=field(m[1],'link');
  const published=Date.parse(field(m[1],'pubDate'));
  rows.push({source,kind,market:'IN',keyword,normalized:norm(keyword),observedAt:time,bucket,metric:kind==='trend'?approx(field(m[1],'ht:approx_traffic')):null,sourceUrl:/^https:\/\//.test(link)?link.slice(0,1000):null,eventAt:Number.isFinite(published)?new Date(published).toISOString():null});
  if(rows.length>=limit)break;
 }
 return rows;
}
// All requests are bounded, public, and intentionally low-frequency. A blocked
// endpoint is a source failure; no proxies, CAPTCHA bypass or paid fallbacks.
async function boundedText(url,fetcher=fetch,maxBytes=450000,timeoutMs=8000) {
 const r=await fetcher(url,{redirect:'error',headers:{'User-Agent':'thenitishkr-growth/1.0 (public data monitoring)','Accept':'application/rss+xml,application/xml,application/json,text/plain,*/*'},signal:AbortSignal.timeout(timeoutMs)});
 if(!r.ok)throw Error('http-'+r.status);
 if(Number(r.headers.get('content-length'))>maxBytes)throw Error('response-too-large');
 if(!r.body)throw Error('empty-body');
 const reader=r.body.getReader(),dec=new TextDecoder();let s='',size=0;
 try {
  while(true){const {done,value}=await reader.read();if(done)break;size+=value.byteLength;
   if(size>maxBytes){await reader.cancel();throw Error('response-too-large');}
   s+=dec.decode(value,{stream:true});
  }
  return s+dec.decode();
 } finally {reader.releaseLock();}
}
function transientFeedFailure(e) {
 return ['TimeoutError','AbortError'].includes(e?.name) ||
  ['UND_ERR_CONNECT_TIMEOUT','UND_ERR_HEADERS_TIMEOUT','UND_ERR_BODY_TIMEOUT','ECONNRESET','ETIMEDOUT','EAI_AGAIN'].includes(e?.cause?.code) ||
  /^http-(408|5\d\d)$/.test(String(e?.message));
}
export async function collectFeed(feed,fetcher=fetch,now=new Date(),limit=20) {
 // Only the India headlines RSS gets one longer retry for transient outages.
 // HTTP 401/403/429, invalid XML and oversized responses fail without retry.
 const nationalNews=feed.name==='google-news-in';
 for(let attempt=0;attempt<(nationalNews?2:1);attempt++){
  try {const rows=parseRss(await boundedText(feed.url,fetcher,450000,nationalNews?(attempt?20000:12000):8000),feed.name,feed.kind,now,limit);
   return {source:feed.name,kind:feed.kind,status:rows.length?'ok':'empty',rows,error:null};
  } catch(e){
   if(nationalNews&&attempt===0&&transientFeedFailure(e)){await new Promise(resolve=>setTimeout(resolve,750));continue;}
   return {source:feed.name,kind:feed.kind,status:'error',rows:[],error:String(e.message||'network').slice(0,100)};
  }
 }
}
export const ENGINES=[
 {name:'google-autocomplete',url:q=>'https://suggestqueries.google.com/complete/search?'+new URLSearchParams({client:'firefox',hl:'en',gl:'in',q}),read:d=>Array.isArray(d?.[1])?d[1]:null},
 {name:'bing-autocomplete',url:q=>'https://api.bing.com/osjson.aspx?'+new URLSearchParams({query:q,market:'en-IN'}),read:d=>Array.isArray(d?.[1])?d[1]:null},
 {name:'duckduckgo-autocomplete',url:q=>'https://duckduckgo.com/ac/?'+new URLSearchParams({q,type:'list',kl:'in-en'}),read:d=>Array.isArray(d)?(d.every(x=>typeof x==='object'&&x!==null)?d.map(x=>x.phrase):Array.isArray(d?.[1])?d[1]:null):null},
];
export async function collectSuggestions(engine,seed,fetcher=fetch,now=new Date()) {
 if(!safeQuery(seed))throw Error('invalid-public-seed');
 try{
  const values=engine.read(JSON.parse(await boundedText(engine.url(seed),fetcher,100000)));
  if(!Array.isArray(values))throw Error('unexpected-response');
  const time=now.toISOString(),bucket=time.slice(0,13)+':00:00.000Z',rows=[],seen=new Set();
  for(const v of values){if(!safeQuery(v)||seen.has(norm(v)))continue;seen.add(norm(v));rows.push({source:engine.name,kind:'suggestion',market:'IN',keyword:clean(v),normalized:norm(v),observedAt:time,bucket,metric:null,sourceUrl:null,eventAt:null});if(rows.length>=12)break;}
  return {source:engine.name,kind:'suggestion',status:rows.length?'ok':'empty',rows,error:null};
 }catch(e){return {source:engine.name,kind:'suggestion',status:'error',rows:[],error:String(e.message||'network').slice(0,100)};}
}
// Global instance trends are not India search volume. Only public hashtags,
// never users, identities, private messages or personal targeting information.
export async function collectSocialTags(fetcher=fetch,now=new Date()) {
 const source='mastodon-public-tags',kind='social';
 try {
  const json=JSON.parse(await boundedText('https://mastodon.social/api/v1/trends/tags?limit=20',fetcher,150000));
  if(!Array.isArray(json))throw Error('unexpected-response');
  const observedAt=now.toISOString(),bucket=observedAt.slice(0,13)+':00:00.000Z',rows=[],seen=new Set();
  for(const tag of json){
   const keyword=clean(String(tag.name||'').replace(/([a-z])([A-Z])/g,'$1 $2').replaceAll('_',' '));
   if(!safeQuery(keyword)||seen.has(norm(keyword)))continue;
   const n=Number(tag.history?.[0]?.uses);
   rows.push({source,kind,market:'GLOBAL',keyword,normalized:norm(keyword),observedAt,bucket,metric:Number.isSafeInteger(n)&&n>=0?n:null,sourceUrl:null,eventAt:null});seen.add(norm(keyword));if(rows.length>=20)break;
  }
  return {source,kind,status:rows.length?'ok':'empty',rows,error:null};
 } catch(e){return {source,kind,status:'error',rows:[],error:String(e.message||'network').slice(0,100)};}
}
