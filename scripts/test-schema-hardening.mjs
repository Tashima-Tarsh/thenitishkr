import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import {tmpdir} from 'node:os';
import {execFileSync} from 'node:child_process';
import {fileURLToPath} from 'node:url';

const base='https://thenitishkr.in';
const harness=fileURLToPath(new URL('./apply-schema-harness.mjs',import.meta.url));
const scripts=html=>[...html.matchAll(/<script\b[^>]*type=["']application\/ld\+json["'][^>]*>([\s\S]*?)<\/script>/gi)].map(r=>JSON.parse(r[1]));
function nested(value) {
  if(Array.isArray(value)) return value.flatMap(nested);
  return value&&typeof value==='object'?[value,...Object.values(value).flatMap(nested)]:[];
}
function fixture(t, files) {
  const cwd=fs.mkdtempSync(path.join(tmpdir(),'schema-hardening-'));
  t.after(()=>fs.rmSync(cwd,{recursive:true,force:true}));
  for(const f of files) {
    fs.mkdirSync(path.dirname(path.join(cwd,f)),{recursive:true});
    fs.copyFileSync(path.join('site',f),path.join(cwd,f));
  }
  execFileSync(process.execPath,[harness],{cwd,encoding:'utf8'});
  return f=>fs.readFileSync(path.join(cwd,f),'utf8');
}
test('build omits unsupported search actions and normalizes the shared website identity on existing graphs',t=>{
  const files=['index.html','article-12/index.html','books/index.html','sitemap/index.html','news/national-security-disclosure-disha-6-6-ghost/index.html'];
  const read=fixture(t,files);
  for(const f of files){
    const nodes=scripts(read(f)).flatMap(nested);
    assert.ok(!nodes.some(n=>n['@type']==='SearchAction'&&JSON.stringify(n.target).includes('/sitemap/?q=')),f);
    for(const n of nodes.filter(n=>n['@type']==='WebSite'&&n['@id']===base+'/#website')){
      assert.equal(n.name,'thenitishkr',f);
    }
  }
});
test('MeitY page build consolidates its duplicate primary article and uses documented final update',t=>{
  const f='intelligence/meity-digital-governance/index.html';
  const original=fs.readFileSync(path.join('site',f),'utf8');
  const read=fixture(t,[f]);const result=read(f);
  const graphNodes=scripts(result).flatMap(v=>v['@graph']||[v]);
  const articles=graphNodes.filter(n=>['Article','NewsArticle'].includes(n['@type'])&&n.headline==='Follow the Data: W.P.(Crl.) 163/2026 and MeitY Record');
  assert.equal(articles.length,1);
  assert.equal(articles[0].dateModified,'2026-07-06T00:00:00+05:30');
  assert.equal(articles[0].datePublished,'2026-06-10T09:00:00+05:30');
  assert.ok(articles[0].subjectOf.length>=1);
  assert.ok(articles[0].image.length>=1);
  assert.match(result,/<meta property="article:modified_time" content="2026-07-06T00:00:00\+05:30">/);
  assert.equal(result.slice(result.indexOf('<body')),original.slice(original.indexOf('<body')),'visible body stays byte-for-byte identical');
});
