import { ENTITIES, CORE_WORDS } from './catalog.mjs';
export const SITE='https://thenitishkr.in';
const STOP = new Set('a an the is are was were be to of in on at as for it and or from by with this that how what why when where who which about today latest news update updates india indian new official near me 2025 2026 2027'.split(' '));
const decoder = {amp:'&',lt:'<',gt:'>',quot:'"',apos:"'",nbsp:' ',rsquo:"'",lsquo:"'",rdquo:'"',ldquo:'"',ndash:'-',mdash:'-'};
export function decode(s='') {
  return String(s).replace(/<!\[CDATA\[([\s\S]*?)\]\]>/g,'$1').replace(/&(#x[\da-f]+|#\d+|[a-z]+);/gi,(m,x)=>{
    if(x[0]==='#') {const n=x[1].toLowerCase()==='x'?parseInt(x.slice(2),16):parseInt(x.slice(1),10);return n>0&&n<=0x10ffff&&!(n>=0xd800&&n<=0xdfff)?String.fromCodePoint(n):' ';}
    return decoder[x.toLowerCase()]??m;
  });
}
export const clean = s => decode(String(s??'').replace(/<!\[CDATA\[([\s\S]*?)\]\]>/g,'$1').replace(/<[^>]*>/g,' ')).replace(/\s+/g,' ').trim();
export const norm = s => clean(s).normalize('NFKC').toLowerCase().replace(/[’']/g,'').replace(/[^\p{L}\p{N}]+/gu,' ').trim();
export function phrase(text, term) {
  const key=norm(term);
  return !!key&&(' '+text+' ').includes(' '+key+' ');
}
export function findEntities(text) {
  const n=norm(text);
  return ENTITIES.filter(e=>e.aliases.some(a=>phrase(n,a)));
}
export const words=text=>[...new Set(norm(text).split(' ').filter(w=>w.length>=2&&!STOP.has(w)))];
export const safeQuery=q=>typeof q==='string'&&q.length>=3&&q.length<=180&&!/[\u0000-\u001f\u007f@<>]/.test(q)&&!/(?:\d[\s-]?){10,}/.test(q)&&!/^https?:\/\//i.test(q)&&norm(q).length>=3;
const attr=(tag,key)=>tag?.match(new RegExp('\\b'+key+'\\s*=\\s*(?:"([^"]*)"|\'([^\']*)\'|([^\\s>]+))','i'))?.slice(1).find(v=>v!==undefined)||'';
const tagValue=(html,tag)=>clean(html.match(new RegExp('<'+tag+'\\b[^>]*>([\\s\\S]*?)<\\/'+tag+'>','i'))?.[1]||'');
const meta=(html,name)=>decode(attr((html.match(/<meta\b[^>]*>/gi)||[]).find(x=>attr(x,'name').toLowerCase()===name),'content'));
const nonContent=/<!--[^]*?-->|<(script|style|nav|footer|aside|noscript|template|svg|form)\b[^>]*>[\s\S]*?<\/\1\s*>/gi;
export function visibleEvidence(html) {
  const stripped=String(html).replace(nonContent,' ').replace(/<[^>]+\b(?:hidden|aria-hidden\s*=\s*["']true["'])[^>]*>[\s\S]*?<\/[^>]+>/gi,' ');
  const main=stripped.match(/<main\b[^>]*>([\s\S]*?)<\/main>/i)?.[1]||stripped.match(/<article\b[^>]*>([\s\S]*?)<\/article>/i)?.[1]||stripped.match(/<body\b[^>]*>([\s\S]*?)<\/body>/i)?.[1]||'';
  return clean(main).slice(0,200000);
}
export function readPage(html,url,declaredInSitemap=true) {
  const canon=attr((html.match(/<link\b[^>]*>/gi)||[]).find(x=>attr(x,'rel').toLowerCase().split(/\s+/).includes('canonical')),'href');
  const title=tagValue(html,'title'),h1=tagValue(html,'h1'),description=meta(html,'description');
  const body=visibleEvidence(html), evidence=norm([h1,body].join(' ')), heading=norm(h1);
  const path=new URL(url).pathname, isArticle=/^\/news\/[a-z0-9-]+\/$/.test(path)&&path!=='/news/governance-monitor/';
  const topical=/^\/(news|intelligence|disha|digital-arrest-data-harm|digital-constitutional-personhood|article-12)\//.test(path);
  const indexable=declaredInSitemap&&!/\bnoindex\b/i.test(meta(html,'robots'))&&canon===url;
  return {url,title,h1,description,body,evidence,heading,indexable,isArticle,topical,entities:findEntities(evidence).map(e=>e.name),tokens:words(evidence)};
}
const asSet=p=>new Set(p.tokens);
function topicalSeed(term) {
  const t=words(term), e=findEntities(term);
  return t.some(w=>CORE_WORDS.has(w))||e.some(x=>x.group==='political'||x.group==='institution');
}
const isUseful=(term,page)=> {
  if(!safeQuery(term)||!page.indexable||!page.topical||!page.evidence)return null;
  const q=norm(term),tokens=words(term), entities=findEntities(q);
  if(!tokens.length)return null;
  // Only entities mentioned in the public body/heading may be matched.
  if(entities.some(e=>!page.entities.includes(e.name)))return null;
  const pageWords=asSet(page);
  const overlap=tokens.filter(w=>pageWords.has(w));
  const direct=phrase(page.evidence,q), heading=phrase(page.heading,q);
  const entityOnly=entities.some(e=>e.aliases.some(a=>norm(a)===q));
  if(entityOnly) {
    if(!entities.some(e=>e.name!=='India'))return null;
    if(!page.tokens.some(w=>CORE_WORDS.has(w)))return null;
  } else if(!direct) {
    // No matching a region/person alone to unrelated news ("Rahul Gandhi speech"
    // must not map to a page that says Rahul Gandhi but never says speech).
    const nonEntity=tokens.filter(w=>!entities.some(e=>e.aliases.some(a=>words(a).includes(w))));
    if(nonEntity.length && !nonEntity.every(w=>pageWords.has(w)))return null;
    if(tokens.length<2||overlap.length<Math.ceil(tokens.length*0.75))return null;
    if(!topicalSeed(term)&&!entities.length)return null;
  }
  if(!direct&&!entityOnly&&!overlap.some(w=>CORE_WORDS.has(w))&&!entities.length)return null;
  const score=Math.min(100,40+Math.round(overlap.length/tokens.length*25)+(direct?15:0)+(heading?12:0)+(entities.length?8:0));
  return {score,evidence:heading?'heading':direct?'exact-visible-phrase':'visible-entity-and-token-match',entities:entities.map(e=>e.name)};
};
export function hashtag(keyword) {
  return '#'+clean(keyword).split(/[^\p{L}\p{N}]+/u).filter(Boolean).map(x=>x[0].toUpperCase()+x.slice(1)).join('').slice(0,60);
}
export function mapCandidates(pages, candidates, limit=600) {
  const result=[], gaps=[];
  // Keep at most three page opportunities per term; avoid promoting canonical competitors.
  const valid=pages.filter(p=>p.indexable&&p.topical);
  for(const row of candidates) {
    const term=row.keyword, key=norm(term);
    if(!safeQuery(term))continue;
    const fits=valid.flatMap(p=>{
      const m=isUseful(term,p);if(!m)return [];
      const gsc=row.source==='gsc'&&row.page===p.url;
      return [{keyword:term,normalized:key,url:p.url,score:Math.min(100,m.score+(gsc?8:0)),evidence:m.evidence,entities:m.entities,source:row.source,kind:row.kind,hashtag:hashtag(term),metric:row.metric??null}];
    }).sort((a,b)=>b.score-a.score||a.url.localeCompare(b.url));
    if(fits.length) result.push(...fits.slice(0,3).map((x,i)=>({...x,primary:i===0,overlapCount:fits.length})));
    else if(topicalSeed(term)&&row.source!=='catalog')gaps.push({keyword:term,normalized:key,source:row.source,kind:row.kind,state:'EDITORIAL_REVIEW',reason:'No verified matching indexable article; never publish automatically.'});
  }
  result.sort((a,b)=>b.score-a.score||a.normalized.localeCompare(b.normalized)||a.url.localeCompare(b.url));
  return {matches:result.slice(0,limit),gaps:gaps.slice(0,250)};
}

// Per-page source vocabulary: title, verified literal entities, and distinctive
// relevant phrases using document frequency. Not a proprietary search-volume or
// ranking model; no LLM can fabricate body content or political relevance.
export function sourceVocabulary(pages,maxPerPage=20) {
 const active=pages.filter(p=>p.indexable),df=new Map();
 for(const p of active)for(const w of new Set(p.tokens))df.set(w,(df.get(w)||0)+1);
 return active.flatMap(p=>{
  const map=new Map(),put=(keyword,method,score)=>{
   if(!safeQuery(keyword))return;const normalized=norm(keyword);if(!normalized||map.has(normalized))return;
   map.set(normalized,{url:p.url,normalized,keyword,method,score});
  };
  put(p.h1||p.title,'source-heading',100);
  put(p.title,'source-title',95);
  for(const name of p.entities)put(name,'visible-entity',85);
  const text=p.evidence.split(/\s+/),candidates=new Map();
  for(let i=0;i<text.length-1;i++){
   const pair=text.slice(i,i+2),term=pair.join(' ');
   if(pair.some(w=>STOP.has(w)||w.length<3)||!pair.some(w=>CORE_WORDS.has(w)))continue;
   candidates.set(term,(candidates.get(term)||0)+1);
  }
  const score=([term,count])=>Math.log1p(count)*term.split(' ').reduce((v,w)=>v+Math.log((active.length+1)/(1+(df.get(w)||0)))+1,0);
  for(const c of [...candidates.entries()].sort((a,b)=>score(b)-score(a)||a[0].localeCompare(b[0])).slice(0,12))put(c[0],'source-tfidf',Math.round(score(c)*100)/100);
  return [...map.values()].slice(0,maxPerPage);
 });
}
