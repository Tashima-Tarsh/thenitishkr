import {test} from 'node:test';
import assert from 'node:assert/strict';
import {googleAuth,checkPropertyAccess,inspect} from './search-console.mjs';
const scope='https://www.googleapis.com/auth/webmasters.readonly';
const property='https://thenitishkr.in/';
const oauth={GSC_AUTH_MODE:'oauth',GSC_OAUTH_CLIENT_ID:'fixture-id',GSC_OAUTH_CLIENT_SECRET:'fixture-secret',GSC_OAUTH_REFRESH_TOKEN:'fixture-refresh',GSC_ACCESS_TOKEN:'should-not-use-wif'};
const response=(status,body)=>({ok:status>=200&&status<300,status,json:async()=>body});

test('OAuth mode refreshes with only intended client credentials, not prior WIF token',async()=>{
 const auth=await googleAuth(oauth,async(url,opts)=>{
   assert.equal(url,'https://oauth2.googleapis.com/token');
   assert.equal(opts.method,'POST');
   assert.deepEqual(Object.fromEntries(opts.body),{grant_type:'refresh_token',client_id:'fixture-id',client_secret:'fixture-secret',refresh_token:'fixture-refresh'});
   return response(200,{access_token:'fixture-access-token',scope});
 });
 assert.deepEqual(auth,{token:'fixture-access-token',method:'oauth-refresh'});
});
test('missing or rejected OAuth credentials fail closed without exposing server response',async()=>{
 await assert.rejects(googleAuth({...oauth,GSC_OAUTH_REFRESH_TOKEN:''},()=>assert.fail()),/requires all three/);
 await assert.rejects(googleAuth(oauth,async()=>response(400,{error:'invalid_grant',error_description:'fixture-secret'})),e=>e.message.includes('HTTP 400; invalid_grant')&&!e.message.includes('fixture-secret'));
 await assert.rejects(googleAuth(oauth,async()=>response(200,{access_token:'fixture',scope:scope+' https://www.googleapis.com/auth/webmasters'})),/not exactly.*read-only/);
 await assert.rejects(googleAuth({...oauth,GSC_AUTH_MODE:'unexpected'},()=>assert.fail()),/Invalid GSC_AUTH_MODE/);
});
test('existing WIF access token remains supported',async()=>{
 assert.deepEqual(await googleAuth({GSC_AUTH_MODE:'wif',GSC_ACCESS_TOKEN:' fixture '},()=>assert.fail()),{token:'fixture',method:'access-token'});
});
test('preflight reads exact property and rejects unknown or unverified property',async()=>{
 assert.equal(await checkPropertyAccess(property,'fixture',async(url,opts)=>{
   assert.equal(url,'https://www.googleapis.com/webmasters/v3/sites/'+encodeURIComponent(property));
   assert.equal(opts.method,'GET');assert.equal(opts.body,undefined);
   assert.equal(opts.headers.authorization,'Bearer fixture');
   return response(200,{siteUrl:property,permissionLevel:'siteOwner'});
 }),'siteOwner');
 await assert.rejects(checkPropertyAccess('https://other.example/','fixture',()=>assert.fail()),/exact canonical/);
 await assert.rejects(checkPropertyAccess(property,'fixture',async()=>response(200,{siteUrl:property,permissionLevel:'siteUnverifiedUser'})),/did not confirm/);
 await assert.rejects(checkPropertyAccess(property,'fixture',async()=>response(200,{siteUrl:'https://other.example/',permissionLevel:'siteOwner'})),/did not confirm/);
});
test('403 errors are explicit and safe instead of interpreted as not indexed',async()=>{
 const forbidden=async()=>response(403,{error:{status:'PERMISSION_DENIED',message:'fixture-secret'}});
 await assert.rejects(checkPropertyAccess(property,'fixture',forbidden),e=>e.message.includes('HTTP 403; PERMISSION_DENIED')&&!e.message.includes('fixture-secret'));
 const r=await inspect(property,property,'fixture',forbidden);
 assert.equal(r.state,'UNKNOWN');assert.equal(r.http,403);assert.equal(r.reason,'PERMISSION_DENIED');
});
