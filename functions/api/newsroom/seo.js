import { SITE, auditArticle, validateArticle } from '../../../scripts/newsroom.mjs';
import { requireAdminApi, jsonReply, newId, slugifyMultilingual } from '../../../scripts/newsroom-utils.mjs';
import { createDbAdapter, logActivity } from '../../../scripts/storage-adapter.mjs';

const INDEXNOW_KEY = 'e927842198f34a79921fdd3bf7239093';

function isPublicHttpsUrl(raw) {
  try {
    const u = new URL(raw);
    if (u.protocol !== 'https:') return false;
    const h = u.hostname.toLowerCase();
    if (h === 'localhost' || h === '127.0.0.1' || h === '::1' || h.endsWith('.local') || /^(10\.|172\.(1[6-9]|2\d|3[01])\.|192\.168\.|169\.254\.)/.test(h)) {
      return false;
    }
    return true;
  } catch {
    return false;
  }
}

function analyzeSeoAeoGeo(article) {
  const a = validateArticle(article);
  const checks = auditArticle(a);
  const words = a.body.trim().split(/\s+/).filter(Boolean).length;
  const h1Count = (a.body.match(/^#\s+/gm) || []).length;
  const h2Count = (a.body.match(/^##\s+/gm) || []).length;
  const internalLinks = (a.body.match(/\]\(\/[^)]+\)|\]\(https:\/\/thenitishkr\.in[^)]+\)/g) || []).length;
  const externalLinks = (a.body.match(/\]\(https:\/\/(?!thenitishkr\.in)[^)]+\)/g) || []).length;

  const aeoChecks = [
    { label: 'Direct Quick Answer (40-60 words / <=420 chars)', ok: Boolean(a.quickAnswer && a.quickAnswer.length >= 60) },
    { label: 'Key Takeaways (3+ structured points)', ok: a.takeaways.length >= 3 },
    { label: 'FAQPage readiness (2+ Q&As)', ok: a.faqs.length >= 2 },
    { label: 'Entity & primary source attribution', ok: a.sources.length >= 1 },
  ];

  const geoChecks = [
    { label: 'Claim-to-source inline citations', ok: externalLinks >= 1 || internalLinks >= 1 },
    { label: 'Primary record URLs attached', ok: a.sources.length >= 2 },
    { label: 'Clear section hierarchy (no extra H1 in body)', ok: h1Count === 0 && h2Count >= 2 },
    { label: 'Sufficient investigative depth (800+ words)', ok: words >= 800 },
  ];

  const seoScore = Math.round((checks.filter(c => c.ok).length / checks.length) * 100);
  const aeoScore = Math.round((aeoChecks.filter(c => c.ok).length / aeoChecks.length) * 100);
  const geoScore = Math.round((geoChecks.filter(c => c.ok).length / geoChecks.length) * 100);

  return {
    seoScore,
    aeoScore,
    geoScore,
    checks,
    aeoChecks,
    geoChecks,
    metrics: { words, h1InBody: h1Count, h2Count, internalLinks, externalLinks },
  };
}

export async function onRequest({ request, env }) {
  const auth = await requireAdminApi(request, env, { allowedMethods: ['GET', 'POST'], maxBody: 1_000_000 });
  if (!auth.ok) return auth.response;

  const db = createDbAdapter(env);
  const url = auth.url;

  if (request.method === 'GET') {
    const slug = url.searchParams.get('slug');
    const events = db.isConfigured && slug
      ? await db.all('SELECT * FROM indexing_events WHERE article_slug = ? ORDER BY created_at DESC LIMIT 30', [slug])
      : db.isConfigured
        ? await db.all('SELECT * FROM indexing_events ORDER BY created_at DESC LIMIT 50')
        : [];
    return jsonReply({
      configured: {
        gsc: Boolean(env?.GSC_ACCESS_TOKEN || env?.GOOGLE_SERVICE_ACCOUNT_JSON),
        analytics: Boolean(env?.GA4_PROPERTY_ID && (env?.GA4_ACCESS_TOKEN || env?.GOOGLE_SERVICE_ACCOUNT_JSON)),
        indexnow: true,
      },
      events,
    });
  }

  const input = auth.body || {};

  if (input.action === 'audit_full') {
    try {
      const report = analyzeSeoAeoGeo(input.article);
      if (db.isConfigured && input.article?.slug) {
        await db.run(
          'INSERT INTO seo_audits (id, article_slug, lang, seo_score, aeo_score, geo_score, discover_score, issues_json, created_at) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)',
          [newId('seo'), input.article.slug, input.article.lang || 'en-IN', report.seoScore, report.aeoScore, report.geoScore, 0, JSON.stringify(report.checks), new Date().toISOString()]
        );
      }
      return jsonReply(report);
    } catch (err) {
      return jsonReply({ error: err.message }, 400);
    }
  }

  if (input.action === 'suggest_slug') {
    return jsonReply({ slug: slugifyMultilingual(input.title || '') });
  }

  if (input.action === 'check_links') {
    const urls = Array.isArray(input.urls) ? input.urls.slice(0, 20) : [];
    const results = [];
    for (const raw of urls) {
      if (!isPublicHttpsUrl(raw)) {
        results.push({ url: raw, ok: false, status: 0, error: 'Blocked: only public HTTPS URLs allowed.' });
        continue;
      }
      try {
        const res = await fetch(raw, { method: 'HEAD', redirect: 'follow', signal: AbortSignal.timeout(8000) });
        results.push({ url: raw, ok: res.ok, status: res.status });
      } catch (err) {
        results.push({ url: raw, ok: false, status: 0, error: err.message });
      }
    }
    return jsonReply({ results });
  }

  if (input.action === 'submit_indexnow') {
    const urls = (Array.isArray(input.urls) ? input.urls : [input.url]).filter(u => typeof u === 'string' && u.startsWith(`${SITE}/`));
    if (!urls.length) return jsonReply({ error: 'Provide at least one canonical https://thenitishkr.in/ URL.' }, 400);
    const payload = {
      host: 'thenitishkr.in',
      key: INDEXNOW_KEY,
      keyLocation: `${SITE}/${INDEXNOW_KEY}.txt`,
      urlList: urls,
    };
    const res = await fetch('https://api.indexnow.org/indexnow', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json; charset=utf-8' },
      body: JSON.stringify(payload),
      signal: AbortSignal.timeout(10_000),
    });
    const now = new Date().toISOString();
    if (db.isConfigured) {
      for (const u of urls) {
        const slug = u.replace(`${SITE}/news/`, '').replace(/\/$/, '') || 'site';
        await db.run(
          'INSERT INTO indexing_events (id, article_slug, url, event_type, status, http_status, response_json, error_message, created_at) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)',
          [newId('idx'), slug, u, 'INDEXNOW_SUBMITTED', res.ok ? 'INDEXNOW_SUBMITTED' : 'FAILED', res.status, '{}', res.ok ? '' : `HTTP ${res.status}`, now]
        );
      }
      await logActivity(db, { action: 'seo.indexnow', targetType: 'urls', targetId: String(urls.length), details: { status: res.status } });
    }
    return jsonReply({ ok: res.ok, status: res.status, submitted: urls });
  }

  if (input.action === 'gsc_inspect') {
    const targetUrl = String(input.url || '');
    if (!targetUrl.startsWith(`${SITE}/`)) return jsonReply({ error: 'Invalid canonical URL.' }, 400);
    const token = env?.GSC_ACCESS_TOKEN;
    if (!token) {
      return jsonReply({
        configured: false,
        status: 'INDEX_STATUS_UNKNOWN',
        error: 'Google Search Console API token (GSC_ACCESS_TOKEN) is not configured. Check indexing status manually in Search Console.',
      }, 503);
    }
    const res = await fetch('https://searchconsole.googleapis.com/v1/urlInspection/index:inspect', {
      method: 'POST',
      headers: { Authorization: `Bearer ${token}`, 'Content-Type': 'application/json' },
      body: JSON.stringify({ inspectionUrl: targetUrl, siteUrl: env?.GSC_SITE_URL || `${SITE}/` }),
      signal: AbortSignal.timeout(12_000),
    });
    const data = await res.json().catch(() => ({}));
    const verdict = data?.inspectionResult?.indexStatusResult?.verdict;
    const status = !res.ok
      ? 'INDEX_STATUS_UNKNOWN'
      : verdict === 'PASS'
        ? 'GOOGLE_INDEXED'
        : 'GOOGLE_NOT_INDEXED';
    if (db.isConfigured) {
      const slug = targetUrl.replace(`${SITE}/news/`, '').replace(/\/$/, '') || 'site';
      await db.run(
        'INSERT INTO indexing_events (id, article_slug, url, event_type, status, http_status, response_json, error_message, created_at) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)',
        [newId('idx'), slug, targetUrl, 'GSC_INSPECT', status, res.status, JSON.stringify(data).slice(0, 5000), res.ok ? '' : (data?.error?.message || `HTTP ${res.status}`), new Date().toISOString()]
      );
    }
    return jsonReply({ ok: res.ok, status, result: data }, res.ok ? 200 : 502);
  }

  if (input.action === 'verify_discovery') {
    const endpoints = ['/sitemap.xml', '/news-sitemap.xml', '/image-sitemap.xml', '/feed.xml', '/robots.txt', '/api/news.json'];
    const checks = await Promise.all(endpoints.map(async (ep) => {
      try {
        const res = await fetch(`${SITE}${ep}`, { method: 'HEAD', signal: AbortSignal.timeout(8000) });
        return { endpoint: ep, ok: res.ok, status: res.status };
      } catch (err) {
        return { endpoint: ep, ok: false, status: 0, error: err.message };
      }
    }));
    return jsonReply({ checks });
  }

  return jsonReply({ error: 'Unknown SEO action.' }, 400);
}
