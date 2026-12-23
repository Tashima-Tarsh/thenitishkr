import { SITE } from './newsroom.mjs';

export const USERNAME = 'thenitishkr';
const COOKIE = '__Host-newsroom';
const SESSION_SECONDS = 8 * 60 * 60;
const CLOCK_SKEW_SECONDS = 30;
const JWKS_TTL_MS = 5 * 60 * 1000;
const enc = new TextEncoder();
const dec = new TextDecoder();
const hex = bytes => Array.from(new Uint8Array(bytes), n => n.toString(16).padStart(2, '0')).join('');
const unhex = s => Uint8Array.from(s.match(/../g), n => parseInt(n, 16));
const key = secret => crypto.subtle.importKey('raw', enc.encode(secret), { name: 'HMAC', hash: 'SHA-256' }, false, ['sign', 'verify']);

const jwksCache = new Map();

function base64UrlDecode(input) {
  const normalized = input.replace(/-/g, '+').replace(/_/g, '/');
  const padded = normalized + '='.repeat((4 - (normalized.length % 4)) % 4);
  const binary = atob(padded);
  const bytes = new Uint8Array(binary.length);
  for (let i = 0; i < binary.length; i++) bytes[i] = binary.charCodeAt(i);
  return bytes;
}

export function parseClerkPublishableKey(publishableKey) {
  if (typeof publishableKey !== 'string') return null;
  const match = publishableKey.trim().match(/^pk_(?:live|test)_([A-Za-z0-9+/_=-]+)$/);
  if (!match) return null;
  try {
    const decoded = dec.decode(base64UrlDecode(match[1])).replace(/\$$/, '').trim().toLowerCase();
    if (!decoded || decoded.length > 253 || !/^[a-z0-9](?:[a-z0-9.-]*[a-z0-9])?$/.test(decoded) || !decoded.includes('.')) {
      return null;
    }
    return decoded;
  } catch {
    return null;
  }
}

export function allowedEmails(env) {
  if (typeof env?.NEWSROOM_ALLOWED_EMAIL !== 'string') return [];
  return env.NEWSROOM_ALLOWED_EMAIL
    .split(',')
    .map(email => email.trim().toLowerCase())
    .filter(email => email && /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email));
}

export const sessionConfigured = env =>
  typeof env?.NEWSROOM_SESSION_SECRET === 'string' && env.NEWSROOM_SESSION_SECRET.length >= 32;

export const passwordConfigured = env =>
  sessionConfigured(env) &&
  typeof env?.NEWSROOM_ADMIN_TOKEN === 'string' &&
  env.NEWSROOM_ADMIN_TOKEN.length >= 12 &&
  env.NEWSROOM_ADMIN_TOKEN.length <= 512;

export const clerkConfigured = env =>
  sessionConfigured(env) &&
  parseClerkPublishableKey(env?.CLERK_PUBLISHABLE_KEY) !== null &&
  allowedEmails(env).length > 0;

export const configured = env => passwordConfigured(env) || clerkConfigured(env);

function signingSecret(env) {
  const adminToken = typeof env?.NEWSROOM_ADMIN_TOKEN === 'string' && env.NEWSROOM_ADMIN_TOKEN.length >= 12
    ? env.NEWSROOM_ADMIN_TOKEN
    : 'clerk';
  return env.NEWSROOM_SESSION_SECRET + '\0' + adminToken;
}

export async function credentialsValid(username, password, env) {
  if (!passwordConfigured(env) || username !== USERNAME || typeof password !== 'string' || password.length > 512) return false;
  const [actual, expected] = await Promise.all(
    [password, env.NEWSROOM_ADMIN_TOKEN].map(v => crypto.subtle.digest('SHA-256', enc.encode(v)))
  );
  const a = new Uint8Array(actual), b = new Uint8Array(expected); let diff = 0;
  for (let i = 0; i < a.length; i++) diff |= a[i] ^ b[i];
  return diff === 0;
}

async function fetchJwks(frontendApi, forceRefresh = false) {
  const now = Date.now();
  const cached = jwksCache.get(frontendApi);
  if (!forceRefresh && cached && now - cached.fetchedAt < JWKS_TTL_MS) return cached.data;
  const response = await fetch(`https://${frontendApi}/.well-known/jwks.json`, {
    headers: { Accept: 'application/json' },
    signal: AbortSignal.timeout(8000),
  });
  if (!response.ok) throw new Error(`JWKS fetch failed (${response.status})`);
  const data = await response.json();
  jwksCache.set(frontendApi, { data, fetchedAt: now });
  return data;
}

async function fetchPrimaryVerifiedEmail(sub, env) {
  if (typeof env?.CLERK_SECRET_KEY !== 'string' || !env.CLERK_SECRET_KEY.trim()) return null;
  const response = await fetch(`https://api.clerk.com/v1/users/${encodeURIComponent(sub)}`, {
    headers: {
      Authorization: `Bearer ${env.CLERK_SECRET_KEY.trim()}`,
      Accept: 'application/json',
    },
    signal: AbortSignal.timeout(8000),
  });
  if (!response.ok) return null;
  const user = await response.json();
  const primary = (user?.email_addresses || []).find(entry => entry.id === user.primary_email_address_id);
  if (!primary || primary.verification?.status !== 'verified' || typeof primary.email_address !== 'string') return null;
  return primary.email_address.trim().toLowerCase();
}

export async function verifyClerkToken(token, env, options = {}) {
  const frontendApi = parseClerkPublishableKey(env?.CLERK_PUBLISHABLE_KEY);
  const allowlist = allowedEmails(env);
  if (!frontendApi || !allowlist.length) return { ok: false, error: 'Clerk sign-in is not configured.' };
  if (typeof token !== 'string' || token.length > 8192) return { ok: false, error: 'Missing or invalid Clerk session token.' };

  const parts = token.split('.');
  if (parts.length !== 3) return { ok: false, error: 'Malformed Clerk session token.' };

  let header, payload;
  try {
    header = JSON.parse(dec.decode(base64UrlDecode(parts[0])));
    payload = JSON.parse(dec.decode(base64UrlDecode(parts[1])));
  } catch {
    return { ok: false, error: 'Malformed Clerk session token.' };
  }

  if (header?.alg !== 'RS256' || typeof header?.kid !== 'string' || !header.kid) {
    return { ok: false, error: 'Unsupported token signing algorithm.' };
  }

  const expectedIssuer = `https://${frontendApi}`;
  const expectedOrigin = options.expectedOrigin || SITE;
  const nowSec = Math.floor((options.now ?? Date.now()) / 1000);

  if (payload?.iss !== expectedIssuer) return { ok: false, error: 'Token issuer mismatch.' };
  if (typeof payload?.sub !== 'string' || !payload.sub) return { ok: false, error: 'Token missing subject.' };
  if (typeof payload?.exp !== 'number' || nowSec >= payload.exp + CLOCK_SKEW_SECONDS) {
    return { ok: false, error: 'Clerk session expired. Please sign in again.' };
  }
  if (typeof payload?.nbf === 'number' && nowSec + CLOCK_SKEW_SECONDS < payload.nbf) {
    return { ok: false, error: 'Clerk session token is not active yet.' };
  }
  if (payload?.azp && payload.azp !== expectedOrigin) {
    return { ok: false, error: 'Token authorized party does not match this site.' };
  }

  let jwk;
  try {
    let jwks = options.jwks || await fetchJwks(frontendApi);
    jwk = (jwks?.keys || []).find(item => item.kid === header.kid && item.kty === 'RSA');
    if (!jwk && !options.jwks) {
      jwks = await fetchJwks(frontendApi, true);
      jwk = (jwks?.keys || []).find(item => item.kid === header.kid && item.kty === 'RSA');
    }
  } catch {
    return { ok: false, error: 'Could not verify Clerk signing keys. Please retry.' };
  }
  if (!jwk) return { ok: false, error: 'Signing key not found.' };

  let validSignature = false;
  try {
    const publicKey = await crypto.subtle.importKey(
      'jwk',
      jwk,
      { name: 'RSASSA-PKCS1-v1_5', hash: 'SHA-256' },
      false,
      ['verify']
    );
    validSignature = await crypto.subtle.verify(
      'RSASSA-PKCS1-v1_5',
      publicKey,
      base64UrlDecode(parts[2]),
      enc.encode(`${parts[0]}.${parts[1]}`)
    );
  } catch {
    return { ok: false, error: 'Token signature verification failed.' };
  }
  if (!validSignature) return { ok: false, error: 'Invalid token signature.' };

  let email = null;
  if (typeof payload.email === 'string' && (payload.email_verified === true || payload.email_verified === 'true')) {
    email = payload.email.trim().toLowerCase();
  } else {
    email = await fetchPrimaryVerifiedEmail(payload.sub, env);
  }

  if (!email) {
    return { ok: false, error: 'Your Clerk account must have a verified primary email address.' };
  }
  if (!allowlist.includes(email)) {
    return { ok: false, error: 'This email address is not authorized for the THENITISHKR newsroom.' };
  }

  return { ok: true, sub: payload.sub, email };
}

export async function createSession(env, now = Date.now()) {
  if (!configured(env)) throw Error('Administrator login has not been configured.');
  const expires = Math.floor(now / 1000) + SESSION_SECONDS;
  const payload = expires + '.' + hex(crypto.getRandomValues(new Uint8Array(16)));
  const sig = hex(await crypto.subtle.sign('HMAC', await key(signingSecret(env)), enc.encode(payload)));
  return `${COOKIE}=${payload}.${sig}; Max-Age=${SESSION_SECONDS}; Path=/; Secure; HttpOnly; SameSite=Strict`;
}

export const clearSession = () => `${COOKIE}=; Max-Age=0; Path=/; Secure; HttpOnly; SameSite=Strict`;

export async function authenticated(request, env, now = Date.now()) {
  if (!configured(env)) return false;
  const value = (request.headers.get('cookie') || '').split(';').map(x => x.trim()).find(x => x.startsWith(COOKIE + '='))?.slice(COOKIE.length + 1);
  if (!value || !/^\d{1,12}\.[a-f0-9]{32}\.[a-f0-9]{64}$/.test(value)) return false;
  const [expires, nonce, sig] = value.split('.');
  if (Number(expires) <= Math.floor(now / 1000) || Number(expires) > Math.floor(now / 1000) + SESSION_SECONDS) return false;
  return crypto.subtle.verify('HMAC', await key(signingSecret(env)), unhex(sig), enc.encode(expires + '.' + nonce));
}
