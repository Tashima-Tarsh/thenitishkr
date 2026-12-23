import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import {auditArticle,renderArticle,parseRecord,validateArticle,newsletter,bodyHTML,socialKit} from './newsroom.mjs';
import {buildNewsroom} from './build-newsroom-index.mjs';
import {onRequest} from '../functions/api/newsroom.js';
import {onRequest as page} from '../functions/[[path]].js';
import {createSession,authenticated,credentialsValid,parseClerkPublishableKey,verifyClerkToken} from './newsroom-auth.mjs';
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
    for(const a of [{...base,image:'https://example.org/cover.jpg',alt:'Example report cover',imageWidth:1200,imageHeight:630,translation:'hindi-report'},{...base,slug:'hindi-report',lang:'hi-IN',title:'एक सार्वजनिक हित की रिपोर्ट',translation:base.slug}]){fs.mkdirSync(path.join(dir,a.slug));fs.writeFileSync(path.join(dir,a.slug,'index.html'),renderArticle(a,date));}
    assert.equal(buildNewsroom(root),2);const index=fs.readFileSync(path.join(dir,'index.html'),'utf8');assert.match(index,/Legacy feed/);assert.match(index,/<img src="https:\/\/example.org\/cover.jpg" alt="Example report cover" width="1200" height="630"/);assert.match(index,/\/news\/verified-report\//);assert.match(index,/\/news\/hindi-report\//);
    assert.match(fs.readFileSync(path.join(dir,base.slug,'index.html'),'utf8'),/hreflang="hi-IN"/);
  }finally{fs.rmSync(root,{recursive:true,force:true});}
});
const admin='really-long-test-token-with-32-characters';const origin='https://thenitishkr.in';const env={NEWSROOM_ADMIN_TOKEN:admin,NEWSROOM_SESSION_SECRET:'test-cookie-signing-secret-at-least-32-characters',NEWSROOM_GITHUB_TOKEN:'not-a-real-key'};
const session=(await createSession(env)).split(';')[0];
function req(body,cookie=session,site=origin){return new Request(site+'/api/newsroom',{method:'POST',headers:{origin:site,'content-type':'application/json',cookie},body:JSON.stringify(body)});}
test('admin API fails closed without configuration, rejects invalid session and foreign origin, audits only authenticated users',async()=>{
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

test('private editor fails closed; credential login, signed session, logout and aliases',async()=>{
  const next=()=>new Response('PRIVATE_EDITOR');
  const get=(pathname='/newsroom-admin/',cookie='',config=env)=>page({request:new Request(origin+pathname,{headers:{cookie}}),env:config,next});
  const post=(password,action='login',site=origin)=>page({request:new Request(origin+'/newsroom-admin/',{method:'POST',headers:{origin:site,'content-type':'application/x-www-form-urlencoded'},body:new URLSearchParams({username:'thenitishkr',password,action})}),env,next});
  const loginPage=await get();assert.match(await loginPage.text(),/Sign in/);assert.equal(loginPage.headers.get('referrer-policy'),'same-origin');
  assert.match(await (await get('/newsroom-admin/',session,{})).text(),/not configured/);
  assert.doesNotMatch(await (await get('/newsroom-admin/index.html')).text(),/PRIVATE_EDITOR/);
  assert.equal((await get('/newsroom-admin/%69ndex.html')).status,404);
  assert.equal((await post('wrong')).status,401);
  assert.equal((await post(admin,'login','https://foreign.example.org')).status,403);
  assert.equal(await credentialsValid('wrong',admin,env),false);
  const shortPasswordEnv={...env,NEWSROOM_ADMIN_TOKEN:'TwelveChars!'};
  assert.equal(await credentialsValid('thenitishkr','TwelveChars!',shortPasswordEnv),true);
  assert.equal(await credentialsValid('thenitishkr','TwelveChars!',{...shortPasswordEnv,NEWSROOM_SESSION_SECRET:undefined}),false);
  assert.equal(await authenticated(new Request(origin,{headers:{cookie:session}}),{...env,NEWSROOM_SESSION_SECRET:'different-session-secret-at-least-32-characters'}),false);
  const navPost=(originValue,site)=>page({request:new Request(origin+'/newsroom-admin/',{method:'POST',headers:{...(originValue?{origin:originValue}:{}),'sec-fetch-site':site,'content-type':'application/x-www-form-urlencoded'},body:new URLSearchParams({username:'thenitishkr',password:admin,action:'login'})}),env,next});
  assert.equal((await navPost('null','same-origin')).status,303);
  assert.equal((await navPost('null','cross-site')).status,403);
  assert.equal((await navPost('https://foreign.example.org','same-origin')).status,403);
  assert.equal((await navPost(null,'cross-site')).status,403);
  const refererPost=(referer,originValue,site)=>page({request:new Request(origin+'/newsroom-admin/',{method:'POST',headers:{...(originValue?{origin:originValue}:{}),...(site?{'sec-fetch-site':site}:{}),...(referer?{referer}:{}),'content-type':'application/x-www-form-urlencoded'},body:new URLSearchParams({username:'thenitishkr',password:admin,action:'login'})}),env,next});
  assert.equal((await refererPost(origin+'/newsroom-admin/',null,null)).status,303);
  assert.equal((await refererPost('https://foreign.example.org/newsroom-admin/',null,null)).status,403);
  assert.equal((await refererPost(origin+'/newsroom-admin/',null,'cross-site')).status,403);
  const login=await post(admin);assert.equal(login.status,303);
  const cookie=login.headers.get('set-cookie');assert.match(cookie,/Secure; HttpOnly; SameSite=Strict/);
  assert.equal(await (await get('/newsroom-admin/',cookie.split(';')[0])).text(),'PRIVATE_EDITOR');
  assert.equal(await authenticated(new Request(origin,{headers:{cookie:session.slice(0,-1)+(session.endsWith('f')?'e':'f')}}),env),false);
  assert.equal(await authenticated(new Request(origin,{headers:{cookie:session}}),{...env,NEWSROOM_ADMIN_TOKEN:'different-admin-password'}),false);
  const expired=(await createSession(env,Date.now()-9*60*60*1000)).split(';')[0];
  assert.equal(await authenticated(new Request(origin,{headers:{cookie:expired}}),env),false);
  assert.match((await post('', 'logout')).headers.get('set-cookie'),/Max-Age=0/);
});
test('preview is authenticated, private, rendered without tracking or published record; repository secret is needed only to publish',async()=>{
  const config={NEWSROOM_ADMIN_TOKEN:admin,NEWSROOM_SESSION_SECRET:env.NEWSROOM_SESSION_SECRET};
  const result=await onRequest({request:req({action:'preview',article:base}),env:config});
  assert.equal(result.status,200);assert.equal(result.headers.get('cache-control'),'no-store');
  const {html}=await result.json();
  assert.match(html,/name="robots" content="noindex, nofollow"/);assert.match(html,/Unpublished preview/);
  assert.match(html,/<h1>Example of a verified public-interest report<\/h1>/);
  assert.doesNotMatch(html,/<script|G-YJ314E1YHG|newsroom-record/);
  assert.equal(parseRecord(html),null);
  assert.equal((await onRequest({request:req({action:'preview',article:base},'bad'),env:config})).status,401);
  assert.equal((await onRequest({request:req({action:'publish',article:base,confirm:true}),env:config})).status,503);
});

test('Clerk RS256 JWT verification enforces issuer, expiry, signature, verified email and allowlist',async()=>{
  const fapi='clerk.thenitishkr.in';
  const pk='pk_live_'+Buffer.from(fapi+'$').toString('base64').replace(/=+$/,'');
  assert.equal(parseClerkPublishableKey(pk),fapi);
  assert.equal(parseClerkPublishableKey('invalid'),null);
  const {publicKey,privateKey}=await crypto.subtle.generateKey({name:'RSASSA-PKCS1-v1_5',modulusLength:2048,publicExponent:new Uint8Array([1,0,1]),hash:'SHA-256'},true,['sign','verify']);
  const jwk={...(await crypto.subtle.exportKey('jwk',publicKey)),kid:'test-key-1',alg:'RS256',use:'sig'};
  const jwks={keys:[jwk]};
  const b64u=buf=>Buffer.from(buf).toString('base64').replace(/\+/g,'-').replace(/\//g,'_').replace(/=+$/,'');
  const signJwt=async(claims,headerOverrides={})=>{
    const header=b64u(JSON.stringify({alg:'RS256',typ:'JWT',kid:'test-key-1',...headerOverrides}));
    const payload=b64u(JSON.stringify(claims));
    const sig=await crypto.subtle.sign('RSASSA-PKCS1-v1_5',privateKey,new TextEncoder().encode(`${header}.${payload}`));
    return `${header}.${payload}.${b64u(sig)}`;
  };
  const nowSec=Math.floor(Date.now()/1000);
  const clerkEnv={NEWSROOM_SESSION_SECRET:env.NEWSROOM_SESSION_SECRET,CLERK_PUBLISHABLE_KEY:pk,NEWSROOM_ALLOWED_EMAIL:'editor@thenitishkr.in'};
  const valid=await signJwt({iss:`https://${fapi}`,sub:'user_123',azp:origin,exp:nowSec+300,nbf:nowSec-10,email:'editor@thenitishkr.in',email_verified:true});
  assert.equal((await verifyClerkToken(valid,clerkEnv,{jwks})).ok,true);
  const wrongEmail=await signJwt({iss:`https://${fapi}`,sub:'user_456',azp:origin,exp:nowSec+300,email:'intruder@example.com',email_verified:true});
  assert.equal((await verifyClerkToken(wrongEmail,clerkEnv,{jwks})).ok,false);
  const unverified=await signJwt({iss:`https://${fapi}`,sub:'user_123',azp:origin,exp:nowSec+300,email:'editor@thenitishkr.in',email_verified:false});
  assert.equal((await verifyClerkToken(unverified,clerkEnv,{jwks})).ok,false);
  const expired=await signJwt({iss:`https://${fapi}`,sub:'user_123',azp:origin,exp:nowSec-120,email:'editor@thenitishkr.in',email_verified:true});
  assert.equal((await verifyClerkToken(expired,clerkEnv,{jwks})).ok,false);
  const wrongIssuer=await signJwt({iss:'https://evil.example',sub:'user_123',azp:origin,exp:nowSec+300,email:'editor@thenitishkr.in',email_verified:true});
  assert.equal((await verifyClerkToken(wrongIssuer,clerkEnv,{jwks})).ok,false);
  const wrongAzp=await signJwt({iss:`https://${fapi}`,sub:'user_123',azp:'https://evil.example',exp:nowSec+300,email:'editor@thenitishkr.in',email_verified:true});
  assert.equal((await verifyClerkToken(wrongAzp,clerkEnv,{jwks})).ok,false);
  const tampered=valid.slice(0,-4)+'AAAA';
  assert.equal((await verifyClerkToken(tampered,clerkEnv,{jwks})).ok,false);
  // Check login page renders Clerk container and CSP allows Clerk Frontend API origin
  const loginRes=await page({request:new Request(origin+'/newsroom-admin/'),env:clerkEnv,next:()=>new Response('PRIVATE_EDITOR')});
  assert.match(loginRes.headers.get('content-security-policy'),new RegExp(`https://${fapi.replace(/\./g,'\\.')}`));
  const loginHtml=await loginRes.text();
  assert.match(loginHtml,/id="clerk-auth-root"/);
  assert.match(loginHtml,/data-clerk-fapi="clerk\.thenitishkr\.in"/);
  assert.match(loginHtml,/clerk-login\.js/);
  assert.doesNotMatch(loginHtml,/type="password"|password-fallback|administrator password/i);
  const blockedPw=await page({request:new Request(origin+'/newsroom-admin/',{method:'POST',headers:{origin,'content-type':'application/x-www-form-urlencoded'},body:new URLSearchParams({username:'thenitishkr',password:admin,action:'login'})}),env:{...clerkEnv,NEWSROOM_ADMIN_TOKEN:admin},next:()=>new Response('PRIVATE_EDITOR')});
  assert.equal(blockedPw.status,403);
  assert.equal((await page({request:new Request(origin+'/newsroom-admin/login-bg.jpg'),env:clerkEnv,next:()=>new Response('IMG')})).status,200);
});

test('Article Studio Pro renders safe Markdown, AEO boxes, full Discover/OG/JSON-LD, social kit and human-voice checks',()=>{
  const rich={
    ...base,
    section:'Investigation',
    tags:['CERT-In','Data Privacy'],
    quickAnswer:'India has no public citizen-notification audit for the breaches recorded between 2012 and 2026.',
    takeaways:['Seven documented episodes span 2012–2026','Primary filing linked directly','CERT-In response remains unanswered'],
    faqs:[{question:'What does the filing ask?',answer:'It asks for a public audit and citizen notice.'},{question:'Which court is cited?',answer:'Supreme Court of India, W.P.(Crl.) No. 163/2026.'}],
    updateNote:'Added official docket reference on 2026-12-24.',
    body:'First fact in **bold** with *emphasis* and [official record](https://example.org/doc) and [bad](javascript:alert(1)).\n\n## Key record\n\n- Point one\n- Point two\n\n> Quoted from the order.\n\n### Detail\n\nThis paragraph is normal prose with <script>alert(1)</script> safely escaped.',
  };
  const html=renderArticle(rich,date);
  assert.match(html,/<strong>bold<\/strong>/);
  assert.match(html,/<em>emphasis<\/em>/);
  assert.match(html,/<a href="https:\/\/example\.org\/doc" target="_blank" rel="noopener noreferrer">official record<\/a>/);
  assert.doesNotMatch(html,/href="javascript:/);
  assert.doesNotMatch(html,/<script>alert\(1\)<\/script>/);
  assert.match(html,/<ul>\s*<li>Point one<\/li>/);
  assert.match(html,/<blockquote class="editorial-quote">/);
  assert.match(html,/<h3>Detail<\/h3>/);
  assert.match(html,/property="og:image:alt"/);
  assert.match(html,/name="twitter:image:alt"/);
  assert.match(html,/property="article:section" content="Investigation"/);
  assert.match(html,/property="article:tag" content="CERT-In"/);
  assert.match(html,/"BreadcrumbList"/);
  assert.match(html,/"FAQPage"/);
  assert.match(html,/"SpeakableSpecification"/);
  assert.match(html,/thenitishkr-logo\.png/);
  assert.match(html,/article-quick-answer/);
  assert.match(html,/article-takeaways/);
  assert.match(html,/article-update-note/);
  assert.match(html,/api\.whatsapp\.com\/send/);
  assert.match(html,/article-author-box/);
  const kit=socialKit(rich);
  assert.match(kit.xThread,/1\/ /);
  assert.match(kit.whatsapp,/\*/);
  assert.match(kit.linkedin,/Key findings:/);
  const sloppy=auditArticle({...rich,body:'This page explains a robust, seamless, holistic framework designed to delve into records. '.repeat(6)});
  const voiceCheck=sloppy.find(c=>/Human voice check/i.test(c.label));
  assert.equal(voiceCheck.ok,false);
  assert.match(bodyHTML('1. First\n2. Second'),/<ol>/);
});
