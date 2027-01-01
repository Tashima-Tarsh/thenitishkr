// Build-time, search-engine metadata only. NEVER expose operational keywords,
// trend samples, hashtag lists, private analytics, or alter visible page markup.
import fs from 'node:fs';
import path from 'node:path';
import {fileURLToPath} from 'node:url';
import {ENTITIES} from './catalog.mjs';
import {SITE,readPage,phrase,norm} from './relevance.mjs';
const articleTypes=new Set(['Article','NewsArticle','ReportageNewsArticle','AnalysisNewsArticle','BlogPosting','Report','TechArticle','ScholarlyArticle']);
function ownNode(n,url) {
 const target=[n.url,n['@id'],n.mainEntityOfPage?.['@id'],n.mainEntityOfPage].filter(x=>typeof x==='string');
 return target.some(x=>x.split('#')[0]===url);
}
export function mentionsFor(page) {
 if(!page.indexable||!page.topical)return [];
 // Explicit, on-page source text only. Ambiguous acronyms require context.
 return ENTITIES.filter(e=>{
  if(e.name==='India'||!page.entities.includes(e.name))return false;
  if(e.name==='Indian National Congress'&&!phrase(page.evidence,'Indian National Congress')&&!phrase(page.evidence,'Congress party')&&!['Rahul Gandhi','BJP','Indian politics'].some(a=>phrase(page.evidence,a)))return false;
  if(e.name==='National Democratic Alliance'&&!phrase(page.evidence,'National Democratic Alliance')&&!phrase(page.evidence,'BJP'))return false;
  if(e.name==='Aam Aadmi Party'&&!phrase(page.evidence,'Aam Aadmi Party')&&!phrase(page.evidence,'Arvind Kejriwal'))return false;
  return true;
 }).slice(0,12).map(e=>({'@type':e.type,name:e.name}));
}
export function enrich(html,page) {
 const mentions=mentionsFor(page);
 if(!mentions.length)return html;
 // Preserve body byte-for-byte, even if structured data occurs there.
 const boundary=html.search(/<body\b/i);
 if(boundary<0)return html;
 const head=html.slice(0,boundary),body=html.slice(boundary);
 let touched=false;
 const next=head.replace(/(<script\b[^>]*type\s*=\s*["']application\/ld\+json["'][^>]*>)([\s\S]*?)(<\/script>)/gi,(full,open,content,close)=>{
  if(touched)return full;
  let parsed;try{parsed=JSON.parse(content);}catch{return full;}
  const nodes=Array.isArray(parsed)?parsed:Array.isArray(parsed?.['@graph'])?parsed['@graph']:[parsed];
  const n=nodes.find(x=>x&&typeof x==='object'&&[].concat(x['@type']||[]).some(t=>articleTypes.has(t))&&ownNode(x,page.url));
  if(!n)return full;
  const before=n.mentions===undefined?[]:[].concat(n.mentions);
  const names=new Set(before.map(x=>norm(typeof x==='string'?x:x?.name||'')));
  const added=mentions.filter(x=>!names.has(norm(x.name)));
  if(!added.length)return full;
  n.mentions=[...before,...added];touched=true;
  return open+JSON.stringify(parsed).replaceAll('<','\\u003c')+close;
 });
 return next+body;
}
function walk(dir) {
 return fs.readdirSync(dir,{withFileTypes:true}).flatMap(e=>e.name.startsWith('.')?[]:e.isDirectory()?walk(path.join(dir,e.name)):e.isFile()&&e.name==='index.html'?[path.join(dir,e.name)]:[]);
}
export function run(source='site',output='dist') {
 const src=path.resolve(source),out=path.resolve(output);
 if(src===out||out.startsWith(src+path.sep)||src.startsWith(out+path.sep))throw Error('Entity metadata must write only to separate release output');
 let checked=0,changed=0;
 for(const file of walk(src)){
  const relative=path.relative(src,file),url=SITE+'/'+relative.split(path.sep).join('/').replace(/(^|\/)index\.html$/,'$1');
  const original=fs.readFileSync(file,'utf8'),p=readPage(original,url);
  if(!p.indexable||!p.topical)continue;
  const destination=path.join(out,relative);
  if(!fs.existsSync(destination))throw Error('Missing release entity target');
  checked++;const html=fs.readFileSync(destination,'utf8'),next=enrich(html,p);
  if(next!==html){if(html.slice(html.search(/<body\b/i))!==next.slice(next.search(/<body\b/i)))throw Error('Visible HTML changed');fs.writeFileSync(destination,next);changed++;}
 }
 console.log('Source-grounded schema:',checked,'topical pages checked;',changed,'enriched; visible HTML unchanged.');
 return {checked,changed};
}
if(process.argv[1]&&path.resolve(process.argv[1])===fileURLToPath(import.meta.url))run(process.argv[2],process.argv[3]);
