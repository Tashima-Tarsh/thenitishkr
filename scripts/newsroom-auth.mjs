export const USERNAME = 'thenitishkr';
const COOKIE = '__Host-newsroom';
const SESSION_SECONDS = 8 * 60 * 60;
const enc = new TextEncoder();
const hex = bytes => Array.from(new Uint8Array(bytes), n=>n.toString(16).padStart(2,'0')).join('');
const unhex = s => Uint8Array.from(s.match(/../g), n=>parseInt(n,16));
const key = secret => crypto.subtle.importKey('raw',enc.encode(secret),{name:'HMAC',hash:'SHA-256'},false,['sign','verify']);
export const configured = env => typeof env.NEWSROOM_ADMIN_TOKEN === 'string' && env.NEWSROOM_ADMIN_TOKEN.length >= 12 && env.NEWSROOM_ADMIN_TOKEN.length <= 512 && typeof env.NEWSROOM_SESSION_SECRET === 'string' && env.NEWSROOM_SESSION_SECRET.length >= 32;
export async function credentialsValid(username,password,env) {
  if(!configured(env)||username!==USERNAME||typeof password!=='string'||password.length>512)return false;
  const [actual,expected]=await Promise.all([password,env.NEWSROOM_ADMIN_TOKEN].map(v=>crypto.subtle.digest('SHA-256',enc.encode(v))));
  const a=new Uint8Array(actual),b=new Uint8Array(expected);let diff=0;
  for(let i=0;i<a.length;i++)diff|=a[i]^b[i];
  return diff===0;
}
export async function createSession(env,now=Date.now()) {
  if(!configured(env))throw Error('Administrator password has not been configured.');
  const expires=Math.floor(now/1000)+SESSION_SECONDS;
  const payload=expires+'.'+hex(crypto.getRandomValues(new Uint8Array(16)));
  const sig=hex(await crypto.subtle.sign('HMAC',await key(env.NEWSROOM_SESSION_SECRET+'\0'+env.NEWSROOM_ADMIN_TOKEN),enc.encode(payload)));
  return `${COOKIE}=${payload}.${sig}; Max-Age=${SESSION_SECONDS}; Path=/; Secure; HttpOnly; SameSite=Strict`;
}
export const clearSession=()=>`${COOKIE}=; Max-Age=0; Path=/; Secure; HttpOnly; SameSite=Strict`;
export async function authenticated(request,env,now=Date.now()) {
  if(!configured(env))return false;
  const value=(request.headers.get('cookie')||'').split(';').map(x=>x.trim()).find(x=>x.startsWith(COOKIE+'='))?.slice(COOKIE.length+1);
  if(!value||!/^\d{1,12}\.[a-f0-9]{32}\.[a-f0-9]{64}$/.test(value))return false;
  const [expires,nonce,sig]=value.split('.');
  if(Number(expires)<=Math.floor(now/1000)||Number(expires)>Math.floor(now/1000)+SESSION_SECONDS)return false;
  return crypto.subtle.verify('HMAC',await key(env.NEWSROOM_SESSION_SECRET+'\0'+env.NEWSROOM_ADMIN_TOKEN),unhex(sig),enc.encode(expires+'.'+nonce));
}
