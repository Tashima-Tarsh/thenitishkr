import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import {auditArticle,renderArticle,parseRecord,validateArticle,newsletter} from './newsroom.mjs';
import {buildNewsroom} from './build-newsroom-index.mjs';
import {onRequest} from '../functions/api/newsroom.js';
const base={slug:'verified-report',title:'Example of a verified public-interest report',description:'This is a sample description for the newsroom tests, with an identifiable subject and evidence.',body:'This is an editorial test article, not actual news. All statements are placeholders used to test static rendering.\n\n## What the record shows\nAn example of a sourced paragraph. <script>alert(1)</script>',lang:'en-IN',type:'NewsArticle',sources:[{title:'Example source',url:'https://example.org/report'}],image:'',alt:'',translation:''};
const date='2026-12-23T00:00:00Z';
test('validated original article, safe HTML, one title, actual dates, and newsletter URL',()=>{
  const html=renderArticle(base,date); const a=parseRecord(html);
  assert.equal(a.slug,base.slug);assert.equal(a.published,new Date(date).toISOString());
  assert.equal((html.match(/<h1>/g)||[]).length,1); assert.match(html,/<h2>What the record shows<\/h2>/);
  assert.match(html,/&lt;script&gt;alert\(1\)&lt;\/script&gt;/); assert.doesNotMatch(html,/<script>alert\(1\)<\/script>/);
  assert.match(html,/rel="canonical" href="https:\/\/thenitishkr\.in\/news\/verified-report\/"/);
  assert.match(html,/G-YJ314E1YHG/); assert.match(newsletter(base),/https:\/\/thenitishkr\.in\/news\/verified-report\//);assert.ok(auditArticle(base).length>=4);
  const newer=parseRecord(renderArticle({...base,title:'Updated title in verified report'},'2026-12-24T00:00:00Z',a));assert.equal(newer.published,a.published);assert.notEqual(newer.modified,a.modified);
});
test('reject unsafe slug, HTTP source, missing evidence, overlong SEO and unmeasured cover',()=>{
  for (const change of [{slug:'../news'},{sources:[]},{sources:[{title:'x source',url:'javascript:alert(1)'}]},{seoTitle:'x'.repeat(61)},{image:'https://example.org/image.jpg',alt:'A valid caption'}]) assert.throws(()=>validateArticle({...base,...change}));
});
test('release indexes original cards and only confirmed reciprocal translations',()=>{
  const root=fs.mkdtempSync(path.join(os.tmpdir(),'newsroom-'));try{
    const dir=path.join(root,'news');fs.mkdirSync(dir);fs.writeFileSync(path.join(dir,'index.html'),'<main><!-- newsroom-native-articles --><p>Legacy feed</p></main>');
    for(const a of [{...base,translation:'hindi-report'},{...base,slug:'hindi-report',lang:'hi-IN',title:'एक सार्वजनिक हित की रिपोर्ट',translation:base.slug}]){fs.mkdirSync(path.join(dir,a.slug));fs.writeFileSync(path.join(dir,a.slug,'index.html'),renderArticle(a,date));}
    assert.equal(buildNewsroom(root),2);const index=fs.readFileSync(path.join(dir,'index.html'),'utf8');assert.match(index,/Legacy feed/);assert.match(index,/\/news\/verified-report\//);assert.match(index,/\/news\/hindi-report\//);
    assert.match(fs.readFileSync(path.join(dir,base.slug,'index.html'),'utf8'),/hreflang="hi-IN"/);
  }finally{fs.rmSync(root,{recursive:true,force:true});}
});
const admin='really-long-test-token-with-32-characters';const origin='https://thenitishkr.in';const env={NEWSROOM_ADMIN_TOKEN:admin,NEWSROOM_GITHUB_TOKEN:'not-a-real-key'};
function req(body,token=admin,site=origin){return new Request(site+'/api/newsroom',{method:'POST',headers:{origin:site,'content-type':'application/json',authorization:'Bearer '+token},body:JSON.stringify(body)});}
test('admin API fails closed without configuration, rejects wrong token and foreign origin, audits only authenticated users',async()=>{
  assert.equal((await onRequest({request:req({action:'audit',article:base}),env:{}})).status,503);
  assert.equal((await onRequest({request:req({action:'audit',article:base},'bad'),env})).status,401);
  assert.equal((await onRequest({request:req({action:'audit',article:base},admin,'https://preview.example.org'),env})).status,403);
  assert.equal((await onRequest({request:req({action:'audit',article:base}),env})).status,200);
});
test('publish requires review, refuses legacy overwrite, writes only one approved article to canonical repo, and preserves branch protection',async t=>{
  const original=globalThis.fetch;let calls=[];try{
    globalThis.fetch=async (url,o)=>{calls.push({url,o});if(o.method==='PUT')return new Response(JSON.stringify({commit:{sha:'abc'},content:{sha:'def'}}),{status:201});return new Response('',{status:404});};
    assert.equal((await onRequest({request:req({action:'publish',article:base}),env})).status,400);
    assert.equal(calls.filter(c=>c.o.method==='PUT').length,0);
    const result=await onRequest({request:req({action:'publish',article:base,confirm:true}),env});assert.equal(result.status,201);
    const put=calls.find(c=>c.o.method==='PUT');assert.match(put.url,/Tashima-Tarsh\/thenitishkr\/contents\/site\/news\/verified-report\/index.html$/);const payload=JSON.parse(put.o.body);assert.equal(payload.branch,'main');assert.equal(payload.sha,undefined);assert.match(Buffer.from(payload.content,'base64').toString(),/<h1>/);
    globalThis.fetch=async()=>new Response(JSON.stringify({sha:'legacy',content:btoa('<html>legacy</html>')}),{status:200});
    assert.equal((await onRequest({request:req({action:'publish',article:base,confirm:true}),env})).status,409);
    globalThis.fetch=async(url,o)=>new Response('',{status:o.method==='PUT'?422:404});
    assert.equal((await onRequest({request:req({action:'publish',article:base,confirm:true}),env})).status,409);
  }finally{globalThis.fetch=original;}
});
