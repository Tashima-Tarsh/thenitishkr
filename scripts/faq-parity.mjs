import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

function decode(s) {
  const named = {amp:'&',quot:'"',apos:"'",lt:'<',gt:'>',nbsp:' ',ndash:'–',mdash:'—',rsquo:'’',lsquo:'‘',ldquo:'“',rdquo:'”'};
  return String(s || '').replace(/&(#x[\da-f]+|#\d+|\w+);/gi,(raw,key)=>{
    if (!key.startsWith('#')) return named[key.toLowerCase()] ?? raw;
    const n=key[1].toLowerCase()==='x'?parseInt(key.slice(2),16):Number(key.slice(1));
    return n>0&&n<=0x10ffff&&!(n>=0xd800&&n<=0xdfff)?String.fromCodePoint(n):raw;
  });
}
function normalize(s) {
  return decode(s).normalize('NFKC').toLowerCase().replace(/<[^>]*>/g,' ').replace(/[^\p{L}\p{N}]+/gu,' ').trim();
}
function visible(html) {
  let body=html.match(/<body\b[^>]*>([\s\S]*?)<\/body>/i)?.[1] || '';
  body=body.replace(/<!--[\s\S]*?-->/g,' ').replace(/<(script|style|template|noscript)\b[^>]*>[\s\S]*?<\/\1>/gi,' ');
  // Hidden DOM text is not a reader-facing answer. Details/summary remain valid.
  body=body.replace(/<([a-z][\w-]*)\b(?=[^>]*(?:\shidden(?:\s|=|>)|aria-hidden\s*=\s*["']true["']|style\s*=\s*["'][^"']*(?:display\s*:\s*none|visibility\s*:\s*hidden)))[^>]*>[\s\S]*?<\/\1>/gi,' ');
  return normalize(body);
}
export function faqParity(html, fix=false) {
  const body=visible(html);let pages=0,questions=0,invalid=0,removed=0;
  function process(node) {
    if (Array.isArray(node)) return node.map(process).filter(x=>x!==undefined);
    if (!node||typeof node!=='object') return node;
    const types=Array.isArray(node['@type'])?node['@type']:[node['@type']];
    if(types.includes('FAQPage')) {
      pages++;
      const items=Array.isArray(node.mainEntity)?node.mainEntity:node.mainEntity?[node.mainEntity]:[];
      const approved=items.filter(q=>{
        questions++;
        const name=normalize(q?.name);const answer=normalize(q?.acceptedAnswer?.text);
        const ok=Boolean(name&&answer&&body.includes(name+' '+answer));
        if(!ok) invalid++;
        return ok;
      });
      if(!items.length) invalid++;
      if(fix){
        if(!approved.length){
          removed++;
          const rest=types.filter(t=>t!=='FAQPage');
          if(!rest.length) return undefined;
          node['@type']=rest.length===1?rest[0]:rest;
          delete node.mainEntity;
        } else node.mainEntity=approved;
      }
    }
    for(const [k,v] of Object.entries(node)) {
      if(v&&typeof v==='object') {const result=process(v);if(result===undefined)delete node[k];else node[k]=result;}
    }
    return node;
  }
  const output=html.replace(/(<script\b[^>]*\btype\s*=\s*["']application\/ld\+json["'][^>]*>)([\s\S]*?)(<\/script>)/gi,(full,open,raw,close)=>{
    const before=invalid;const json=JSON.parse(raw);const result=process(json);
    if(!fix||before===invalid)return full;
    if(result===undefined||Array.isArray(result)&&!result.length)return '';
    return open+JSON.stringify(result).replace(/</g,'\\u003c')+close;
  });
  return {html:output,pages,questions,invalid,removed};
}
function walk(dir){return fs.readdirSync(dir,{withFileTypes:true}).flatMap(e=>{const p=path.join(dir,e.name);return e.isDirectory()?walk(p):e.name.endsWith('.html')?[p]:[];});}
if (process.argv[1] && path.resolve(process.argv[1])===fileURLToPath(import.meta.url)) {
  const root=process.argv[2]||'dist',fix=process.argv.includes('--fix');
  let files=0,questions=0,invalid=0,changed=0;
  for(const file of walk(root)){
    const html=fs.readFileSync(file,'utf8');const r=faqParity(html,fix);
    if(r.pages)files++;questions+=r.questions;invalid+=r.invalid;
    if(r.invalid&&!fix)console.error(`${file}: ${r.invalid} unsupported FAQ entries`);
    if(fix&&html!==r.html){fs.writeFileSync(file,r.html);changed++;}
  }
  console.log(`FAQ parity: ${files} files, ${questions} questions, ${invalid} unsupported; ${changed} changed`);
  if(invalid&&!fix)process.exitCode=1;
}
