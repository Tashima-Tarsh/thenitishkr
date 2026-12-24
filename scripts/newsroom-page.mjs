import { SITE, escape } from './newsroom.mjs';
import {
  USERNAME,
  configured,
  passwordConfigured,
  clerkConfigured,
  parseClerkPublishableKey,
  credentialsValid,
  verifyClerkToken,
  createSession,
  clearSession,
  authenticated,
} from './newsroom-auth.mjs';

const PUBLIC_ASSETS = new Set([
  '/newsroom-admin/admin.css',
  '/newsroom-admin/app.js',
  '/newsroom-admin/clerk-login.js',
  '/newsroom-admin/login-bg.jpg',
  '/newsroom-admin/studio.bundle.js',
  '/newsroom-admin/studio.bundle.css',
  '/newsroom-admin/newsroom-modules.js',
  '/newsroom-admin/pdf.worker.min.mjs',
]);

function loginHeaders(env) {
  const fapi = clerkConfigured(env) ? parseClerkPublishableKey(env.CLERK_PUBLISHABLE_KEY) : null;
  const csp = fapi
    ? [
        "default-src 'self'",
        `script-src 'self' https://${fapi}`,
        "style-src 'self' 'unsafe-inline'",
        `img-src 'self' data: https://img.clerk.com https://${fapi}`,
        `connect-src 'self' https://${fapi} https://clerk-telemetry.com`,
        `frame-src 'self' https://${fapi}`,
        "worker-src 'self' blob:",
        "font-src 'self' data: https://fonts.gstatic.com",
        "frame-ancestors 'none'",
        "base-uri 'none'",
        "form-action 'self'",
      ].join('; ')
    : "default-src 'self'; style-src 'self'; script-src 'self'; img-src 'self' data:; frame-ancestors 'none'; base-uri 'none'; form-action 'self'";

  return {
    'content-type': 'text/html; charset=utf-8',
    'cache-control': 'no-store',
    'x-robots-tag': 'noindex, nofollow',
    'x-content-type-options': 'nosniff',
    'referrer-policy': 'same-origin',
    'content-security-policy': csp,
  };
}

function jsonReply(data, status = 200, extraHeaders = {}) {
  return new Response(JSON.stringify(data), {
    status,
    headers: {
      'content-type': 'application/json; charset=utf-8',
      'cache-control': 'no-store',
      'x-robots-tag': 'noindex, nofollow',
      'x-content-type-options': 'nosniff',
      ...extraHeaders,
    },
  });
}

function login(message = '', status = 200, env = {}) {
  const useClerk = clerkConfigured(env);
  const fapi = useClerk ? parseClerkPublishableKey(env.CLERK_PUBLISHABLE_KEY) : null;

  const mainContent = useClerk
    ? `<main id="main-content" class="login-canvas-shell" aria-label="Editorial sign-in">
        <div class="login-canvas-intro">
          <p class="login-eyebrow">PRIVATE EDITORIAL WORKSPACE</p>
        </div>
        ${message ? `<p role="status" class="login-glass-message">${escape(message)}</p>` : ''}
        <div id="clerk-auth-root" class="clerk-canvas-root" data-clerk-pk="${escape(env.CLERK_PUBLISHABLE_KEY.trim())}" data-clerk-fapi="${escape(fapi)}">
          <div id="clerk-sign-in" class="clerk-canvas-mount">
            <p class="clerk-glass-loading">Preparing secure sign-in…</p>
          </div>
          <p id="clerk-status" class="login-glass-message" role="status" aria-live="polite" hidden></p>
        </div>
        <p class="login-canvas-footer"><a href="/news/">← Back to public news</a></p>
      </main>`
    : `<main id="main-content" class="login-shell">
        <section class="panel login-card" aria-labelledby="login-heading">
          <p class="eyebrow">PRIVATE EDITORIAL WORKSPACE</p>
          <h1 id="login-heading">Sign in</h1>
          <p class="login-subtitle">Only authorized editors can write, preview, or publish articles in the THENITISHKR newsroom.</p>
          ${message ? `<p role="status" class="login-message">${escape(message)}</p>` : ''}
          <form method="post" action="/newsroom-admin/" class="login-form">
            <input type="hidden" name="action" value="login">
            <label for="login-username">Login ID
              <input id="login-username" name="username" autocomplete="username" value="${USERNAME}" required maxlength="80">
            </label>
            <label for="login-password">Password
              <span class="password-input-wrap">
                <input id="login-password" type="password" name="password" autocomplete="current-password" required minlength="12" maxlength="512">
                <button type="button" class="toggle-password" data-toggle-password aria-label="Show password" aria-pressed="false">Show</button>
              </span>
            </label>
            <button type="submit">Sign in</button>
          </form>
          <p class="login-footer-link"><a href="/news/">← Back to public news</a></p>
        </section>
      </main>`;

  return new Response(
    `<!doctype html>
<html lang="en-IN">
<head>
  <meta charset="utf-8">
  <meta name="viewport" content="width=device-width,initial-scale=1">
  <meta name="robots" content="noindex,nofollow">
  <title>THENITISHKR | Editorial sign-in</title>
  <link rel="stylesheet" href="/newsroom-admin/admin.css?v=20261224-glass">
  <script src="/newsroom-admin/clerk-login.js?v=20261224-glass" defer></script>
</head>
<body class="login-page${useClerk ? ' login-page--glass' : ''}">
  <div class="login-backdrop" aria-hidden="true"></div>
  <header class="login-header">
    <div class="admin-shell header-row">
      <div>
        <a class="brand" href="/news/">THENITISHKR</a>
        <span class="caption">NEWSROOM</span>
      </div>
      <a class="login-header-link" href="/news/">Public news</a>
    </div>
  </header>
  ${mainContent}
</body>
</html>`,
    { status, headers: loginHeaders(env) }
  );
}

function redirect(cookie) {
  return new Response(null, {
    status: 303,
    headers: {
      location: '/newsroom-admin/',
      'set-cookie': cookie,
      'cache-control': 'no-store',
      'x-robots-tag': 'noindex, nofollow',
    },
  });
}

function isSameOriginPost(request) {
  const origin = request.headers.get('origin');
  const fetchSite = request.headers.get('sec-fetch-site');
  const referer = request.headers.get('referer');
  let refererSameOrigin = false;
  if (referer) {
    try {
      refererSameOrigin = new URL(referer).origin === SITE;
    } catch {
      refererSameOrigin = false;
    }
  }
  return (
    origin === SITE ||
    ((!origin || origin === 'null') &&
      (fetchSite === 'same-origin' || (!fetchSite && refererSameOrigin)))
  );
}

export async function onRequest(context) {
  const { request, env } = context;
  const url = new URL(request.url);
  const pageRoutes = ['/newsroom-admin', '/newsroom-admin/', '/newsroom-admin/index.html'];

  if (PUBLIC_ASSETS.has(url.pathname)) return context.next();
  if (!pageRoutes.includes(url.pathname)) return new Response('Not found', { status: 404, headers: loginHeaders(env) });
  if (url.origin !== SITE) return login('Use the live THENITISHKR website to sign in.', 403, env);

  if (request.method === 'GET' || request.method === 'HEAD') {
    if (!configured(env)) {
      return login('Administrator login is not configured. Configure Clerk (CLERK_PUBLISHABLE_KEY, NEWSROOM_ALLOWED_EMAIL, NEWSROOM_SESSION_SECRET) or an administrator password.', 200, env);
    }
    if (!await authenticated(request, env)) return login('', 200, env);
    const response = await context.next();
    const h = new Headers(response.headers);
    h.set('cache-control', 'no-store');
    h.set('x-robots-tag', 'noindex, nofollow');
    h.set('content-security-policy', "default-src 'self'; style-src 'self' 'unsafe-inline'; script-src 'self'; img-src 'self' https: data: blob:; media-src 'self' blob: data:; worker-src 'self' blob:; connect-src 'self' https:; frame-src 'self' blob: about:; frame-ancestors 'none'; base-uri 'self'; form-action 'self'");
    return new Response(response.body, { status: response.status, headers: h });
  }

  if (request.method !== 'POST' || !isSameOriginPost(request)) {
    return login('Invalid sign-in request.', 403, env);
  }
  if (!configured(env)) {
    return login('Administrator login is not configured.', 503, env);
  }
  const contentType = request.headers.get('content-type') || '';
  if (!contentType.startsWith('application/x-www-form-urlencoded') || Number(request.headers.get('content-length') || 0) > 12288) {
    return login('Invalid sign-in request.', 400, env);
  }

  const reader = request.body?.getReader();
  const parts = [];
  let size = 0;
  if (!reader) return login('Invalid sign-in request.', 400, env);
  while (true) {
    const { value, done } = await reader.read();
    if (done) break;
    size += value.byteLength;
    if (size > 12288) {
      await reader.cancel();
      return login('Invalid sign-in request.', 400, env);
    }
    parts.push(value);
  }

  const data = new URLSearchParams(await new Blob(parts).text());
  const action = data.get('action');

  if (action === 'logout') return redirect(clearSession());

  if (action === 'clerk-login') {
    const verified = await verifyClerkToken(data.get('token'), env);
    if (!verified.ok) {
      return jsonReply({ ok: false, error: verified.error }, 401);
    }
    const cookie = await createSession(env);
    return jsonReply({ ok: true, redirect: '/newsroom-admin/' }, 200, { 'set-cookie': cookie });
  }

  if (clerkConfigured(env)) {
    return login('Password sign-in is disabled. Please sign in with Clerk.', 403, env);
  }

  if (action !== 'login' || !passwordConfigured(env) || !await credentialsValid(data.get('username'), data.get('password'), env)) {
    return login('Incorrect login ID or password.', 401, env);
  }

  return redirect(await createSession(env));
}
