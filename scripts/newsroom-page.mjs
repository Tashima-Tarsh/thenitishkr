import { SITE, escape } from './newsroom.mjs';
import { USERNAME, configured, credentialsValid, createSession, clearSession, authenticated } from './newsroom-auth.mjs';
const headers={'content-type':'text/html; charset=utf-8','cache-control':'no-store','x-robots-tag':'noindex, nofollow','x-content-type-options':'nosniff','referrer-policy':'same-origin','content-security-policy':"default-src 'self'; style-src 'self'; script-src 'none'; frame-ancestors 'none'; base-uri 'none'; form-action 'self'"};
function login(message='',status=200) {
  return new Response(`<!doctype html><html lang="en-IN"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><meta name="robots" content="noindex,nofollow"><title>THENITISHKR | Editorial sign-in</title><link rel="stylesheet" href="/newsroom-admin/admin.css"></head><body><header><div class="admin-shell header-row"><div><a class="brand" href="/news/">THENITISHKR</a><span class="caption">NEWSROOM</span></div><a href="/news/">Public news</a></div></header><main id="main-content" class="login-shell"><section class="panel"><p class="eyebrow">PRIVATE EDITORIAL WORKSPACE</p><h1>Sign in</h1><p>Only the newsroom administrator can write or preview unpublished articles.</p><form method="post" action="/newsroom-admin/"><input type="hidden" name="action" value="login"><label>Login ID<input name="username" autocomplete="username" value="${USERNAME}" required maxlength="80"></label><label>Password<input type="password" name="password" autocomplete="current-password" required minlength="12" maxlength="512"></label><button type="submit">Sign in</button></form>${message?'<p role="status" class="login-message">'+escape(message)+'</p>':''}<p><a href="/news/">Back to public news</a></p></section></main></body></html>`,{status,headers});
}
function redirect(cookie) {return new Response(null,{status:303,headers:{location:'/newsroom-admin/','set-cookie':cookie,'cache-control':'no-store','x-robots-tag':'noindex, nofollow'}});}
export async function onRequest(context) {
  const {request,env}=context,url=new URL(request.url);
  const pageRoutes=['/newsroom-admin','/newsroom-admin/','/newsroom-admin/index.html'];
  // Assets contain no editor content or credentials. All HTML routes require a valid session.
  if(['/newsroom-admin/admin.css','/newsroom-admin/app.js'].includes(url.pathname))return context.next();
  if(!pageRoutes.includes(url.pathname))return new Response('Not found',{status:404,headers});
  if(url.origin!==SITE)return login('Use the live THENITISHKR website to sign in.',403);
  if(request.method==='GET'||request.method==='HEAD') {
    if(!configured(env))return login('Administrator login is not configured. Set a password of at least 12 characters and a private session secret.');
    if(!await authenticated(request,env))return login();
    const response=await context.next();
    const h=new Headers(response.headers);
    h.set('cache-control','no-store');h.set('x-robots-tag','noindex, nofollow');
    // The authenticated editor supports an isolated iframe preview; no third-party scripts are needed.
    h.set('content-security-policy',"default-src 'self'; style-src 'self' 'unsafe-inline'; script-src 'self'; img-src 'self' https: data:; connect-src 'self'; frame-src 'self' blob: about:; frame-ancestors 'none'; base-uri 'self'; form-action 'self'");
    return new Response(response.body,{status:response.status,headers:h});
  }
  // Browsers can suppress Origin on same-origin form navigation. Fetch Metadata
  // is a browser-controlled header; never accept an explicitly foreign Origin.
  const origin=request.headers.get('origin');
  const sameOrigin=origin===SITE||((!origin||origin==='null')&&request.headers.get('sec-fetch-site')==='same-origin');
  if(request.method!=='POST'||!sameOrigin)return login('Invalid sign-in request.',403);
  if(!configured(env))return login('Administrator login is not configured. Set a password of at least 12 characters and a private session secret.',503);
  if(!request.headers.get('content-type')?.startsWith('application/x-www-form-urlencoded')||Number(request.headers.get('content-length')||0)>4096)return login('Invalid sign-in request.',400);
  const reader=request.body?.getReader(),parts=[];let size=0;
  if(!reader)return login('Invalid sign-in request.',400);
  while(true){const {value,done}=await reader.read();if(done)break;size+=value.byteLength;if(size>4096){await reader.cancel();return login('Invalid sign-in request.',400);}parts.push(value);}
  const data=new URLSearchParams(await new Blob(parts).text());
  if(data.get('action')==='logout')return redirect(clearSession());
  if(data.get('action')!=='login'||!await credentialsValid(data.get('username'),data.get('password'),env))return login('Incorrect login ID or password.',401);
  return redirect(await createSession(env));
}
