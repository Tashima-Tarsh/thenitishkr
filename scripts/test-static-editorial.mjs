import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import crypto from 'node:crypto';
import {faqParity} from './faq-parity.mjs';
import {onRequest} from '../functions/[[path]].js';
test('retired editorial UI and every former write API fail closed', async()=>{
 for(const path of ['/newsroom-admin','/newsroom-admin/','/newsroom-admin/app.js','/api/newsroom','/api/newsroom/drafts','/api/newsroom/seo','/API/NEWSROOM/AI','/%6eewsroom-admin/']){
  const r=await onRequest({request:new Request('https://thenitishkr.in'+path),next:()=>{throw Error('must not fall through')}});
  assert.equal(r.status,410,path);assert.match(r.headers.get('x-robots-tag'),/noindex/);
 }
});
test('FAQ rejects absent answers and hidden text; preserves genuine visible question and answer',()=>{
 const q=(name,text)=>({'@type':'Question',name,acceptedAnswer:{'@type':'Answer',text}});
 const data={'@context':'https://schema.org','@graph':[{'@type':'Article','name':'A'},{'@type':'FAQPage',mainEntity:[q('Real question?','A real answer.'),q('Hidden question?','Private answer.'),q('Text question?','Absent answer.')]}]};
 const html='<html><head><script type="application/ld+json">'+JSON.stringify(data)+'</script></head><body><h2>Real question?</h2><p>A real answer.</p><div hidden>Hidden question? Private answer.</div><p>Text question?</p></body></html>';
 const fixed=faqParity(html,true);assert.equal(fixed.invalid,2);const recheck=faqParity(fixed.html);assert.equal(recheck.invalid,0);assert.equal(recheck.questions,1);assert.match(fixed.html,/"@type":"Article"/);
});
test('all mirrored archive images match declared checked bytes and source provenance',()=>{
 const manifest=JSON.parse(fs.readFileSync('scripts/native-archive-media.json'));
 assert.equal(manifest.images.length,62);
 for(const item of manifest.images){
  const file='site'+new URL(item.local).pathname;
  const data=fs.readFileSync(file);
  assert.equal(crypto.createHash('sha256').update(data).digest('hex'),item.sha256,file);
  assert.equal(data.length,item.bytes,file);
  assert.ok(item.width>0&&item.height>0&&item.original_sha256);
 }
});
test('public release includes every current canonical news story and contains no CDN legacy image dependency',()=>{
 const news=JSON.parse(fs.readFileSync('dist/api/news.json')).items;
 assert.ok(news.length>=30);
 const hub=fs.readFileSync('dist/news/index.html','utf8');
 for(const item of news){
  const path=new URL(item.url).pathname;
  assert.ok(hub.includes('href="'+path+'"'),path);
  const page=fs.readFileSync('dist'+path+'index.html','utf8');
  assert.doesNotMatch(page,/substackcdn\.com\/|substack-post-media\.s3\.amazonaws\.com\//);
 }
});

import {googleAuth,inspect} from './search-console.mjs';
test('GSC configuration, service account, and failed inspection are accurately differentiated',async()=>{
 assert.equal((await googleAuth({})).method,'unconfigured');
 assert.equal((await googleAuth({GSC_ACCESS_TOKEN:'token'})).method,'access-token');
 const kp=crypto.generateKeyPairSync('rsa',{modulusLength:2048});
 const auth=await googleAuth({GOOGLE_SERVICE_ACCOUNT_JSON:JSON.stringify({client_email:'test@example.invalid',private_key:kp.privateKey.export({type:'pkcs8',format:'pem'}).toString()})},async (url,opt)=>{
   assert.equal(url,'https://oauth2.googleapis.com/token');assert.ok(opt.body.get('assertion').includes('.'));
   return Response.json({access_token:'mock-token'});
 });
 assert.equal(auth.method,'service-account');
 const url='https://thenitishkr.in/news/';
 const bad=await inspect(url,'sc-domain:thenitishkr.in','mock-token',async()=>Response.json({}, {status:403}));
 assert.equal(bad.state,'UNKNOWN');
 const good=await inspect(url,'sc-domain:thenitishkr.in','mock-token',async()=>Response.json({inspectionResult:{indexStatusResult:{verdict:'PASS'}}}));
 assert.equal(good.state,'INDEXED');
});
