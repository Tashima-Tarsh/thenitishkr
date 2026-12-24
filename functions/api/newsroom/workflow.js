import { SITE } from '../../../scripts/newsroom.mjs';
import { requireAdminApi, jsonReply, newId, istInputToUtcIso, toKolkataDisplay } from '../../../scripts/newsroom-utils.mjs';
import { createDbAdapter, createObjectStorageAdapter, logActivity } from '../../../scripts/storage-adapter.mjs';

const REPO = 'Tashima-Tarsh/thenitishkr';

export async function onRequest({ request, env }) {
  const auth = await requireAdminApi(request, env, { allowedMethods: ['GET', 'POST'], maxBody: 1_000_000 });
  if (!auth.ok) return auth.response;

  const db = createDbAdapter(env);
  const storage = createObjectStorageAdapter(env);
  const url = auth.url;

  if (request.method === 'GET') {
    const view = url.searchParams.get('view') || 'health';

    if (view === 'health') {
      return jsonReply({
        status: 'ok',
        timestampUtc: new Date().toISOString(),
        timestampIst: toKolkataDisplay(new Date().toISOString()),
        integrations: {
          database: { configured: db.isConfigured, mode: db.mode },
          objectStorage: { configured: storage.isConfigured, mode: storage.mode },
          github: { configured: Boolean(env?.NEWSROOM_GITHUB_TOKEN) },
          ai: { configured: Boolean(env?.NEWSROOM_AI_URL && env?.NEWSROOM_AI_MODEL) },
          gsc: { configured: Boolean(env?.GSC_ACCESS_TOKEN) },
          ga4: { configured: Boolean(env?.GA4_PROPERTY_ID && env?.GA4_ACCESS_TOKEN) },
          clerk: { configured: Boolean(env?.CLERK_PUBLISHABLE_KEY && env?.NEWSROOM_ALLOWED_EMAIL) },
        },
      });
    }

    if (!db.isConfigured) {
      return jsonReply({ configured: false, items: [], message: 'NEWSROOM_DB (Cloudflare D1) is not configured.' });
    }

    if (view === 'logs') {
      const items = await db.all('SELECT * FROM activity_logs ORDER BY created_at DESC LIMIT 100');
      return jsonReply({ configured: true, items });
    }
    if (view === 'scheduled') {
      const items = await db.all('SELECT * FROM scheduled_publications ORDER BY scheduled_at_utc ASC LIMIT 100');
      return jsonReply({ configured: true, items });
    }
    if (view === 'publications') {
      const items = await db.all('SELECT * FROM publication_jobs ORDER BY created_at DESC LIMIT 50');
      return jsonReply({ configured: true, items });
    }
    if (view === 'sources') {
      const items = await db.all('SELECT * FROM article_sources ORDER BY updated_at DESC LIMIT 200');
      return jsonReply({ configured: true, items });
    }
    if (view === 'distribution') {
      const items = await db.all('SELECT * FROM distribution_jobs ORDER BY created_at DESC LIMIT 100');
      return jsonReply({ configured: true, items });
    }
    if (view === 'profiles') {
      const items = await db.all('SELECT * FROM editorial_profiles ORDER BY updated_at DESC LIMIT 20');
      return jsonReply({ configured: true, items });
    }
    if (view === 'settings') {
      const items = await db.all('SELECT * FROM settings');
      return jsonReply({ configured: true, items });
    }

    return jsonReply({ error: 'Unknown workflow view.' }, 400);
  }

  const input = auth.body || {};
  const now = new Date().toISOString();

  if (input.action === 'verify_live') {
    const slug = String(input.slug || '').trim();
    if (!slug) return jsonReply({ error: 'Missing slug.' }, 400);
    const liveUrl = `${SITE}/news/${slug}/`;
    try {
      const res = await fetch(liveUrl, { method: 'GET', redirect: 'manual', signal: AbortSignal.timeout(10_000) });
      const html = res.ok ? await res.text() : '';
      const hasCanonical = html.includes(`rel="canonical" href="${liveUrl}"`);
      const status = res.status === 200 && hasCanonical ? 'LIVE_VERIFIED' : `HTTP_${res.status}`;
      if (db.isConfigured) {
        await db.run(
          'INSERT INTO indexing_events (id, article_slug, url, event_type, status, http_status, response_json, error_message, created_at) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)',
          [newId('idx'), slug, liveUrl, 'LIVE_VERIFY', status, res.status, JSON.stringify({ hasCanonical }), res.ok ? '' : `HTTP ${res.status}`, now]
        );
      }
      return jsonReply({ ok: res.status === 200 && hasCanonical, status, httpStatus: res.status, hasCanonical, url: liveUrl });
    } catch (err) {
      return jsonReply({ ok: false, status: 'LIVE_UNREACHABLE', error: err.message, url: liveUrl }, 502);
    }
  }

  if (input.action === 'check_ci') {
    if (!env?.NEWSROOM_GITHUB_TOKEN) return jsonReply({ error: 'NEWSROOM_GITHUB_TOKEN not configured.' }, 503);
    const sha = String(input.commitSha || '').trim();
    if (!sha) return jsonReply({ error: 'Missing commitSha.' }, 400);
    const res = await fetch(`https://api.github.com/repos/${REPO}/commits/${encodeURIComponent(sha)}/check-runs`, {
      headers: {
        Authorization: `Bearer ${env.NEWSROOM_GITHUB_TOKEN}`,
        Accept: 'application/vnd.github+json',
        'X-GitHub-Api-Version': '2022-11-28',
        'User-Agent': 'THENITISHKR-Newsroom',
      },
      signal: AbortSignal.timeout(10_000),
    });
    if (!res.ok) return jsonReply({ error: `GitHub check-runs read failed (${res.status}).` }, 502);
    const data = await res.json();
    const runs = data.check_runs || [];
    const anyFailed = runs.some(r => r.conclusion === 'failure' || r.conclusion === 'cancelled');
    const allCompleted = runs.length > 0 && runs.every(r => r.status === 'completed');
    const ciStatus = anyFailed ? 'CI_FAILED' : allCompleted ? 'CI_PASSED' : 'CI_RUNNING';
    return jsonReply({ ciStatus, checkRuns: runs.map(r => ({ name: r.name, status: r.status, conclusion: r.conclusion, url: r.html_url })) });
  }

  if (!db.isConfigured) return jsonReply({ error: 'NEWSROOM_DB (Cloudflare D1) is not configured.' }, 503);

  if (input.action === 'schedule_article') {
    const utcIso = istInputToUtcIso(input.istDateTime);
    const id = newId('sch');
    await db.run(
      'INSERT INTO scheduled_publications (id, article_slug, draft_id, scheduled_at_utc, timezone, status, last_error, created_by, created_at, updated_at) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?)',
      [id, String(input.slug || ''), String(input.draftId || ''), utcIso, 'Asia/Kolkata', 'SCHEDULED', '', 'editor', now, now]
    );
    await logActivity(db, { action: 'workflow.schedule', targetType: 'article', targetId: input.slug, details: { scheduledAtUtc: utcIso } });
    return jsonReply({ ok: true, id, scheduledAtUtc: utcIso, scheduledAtIst: toKolkataDisplay(utcIso) }, 201);
  }

  if (input.action === 'save_source') {
    const id = input.id || newId('src');
    await db.run(
      'INSERT OR REPLACE INTO article_sources (id, name, organization, source_type, url, credibility, notes, contact_redacted, created_at, updated_at) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?)',
      [
        id,
        String(input.name || '').slice(0, 140),
        String(input.organization || '').slice(0, 140),
        String(input.sourceType || 'public_record').slice(0, 60),
        String(input.url || '').slice(0, 500),
        String(input.credibility || 'primary').slice(0, 40),
        String(input.notes || '').slice(0, 1000),
        1,
        now,
        now,
      ]
    );
    return jsonReply({ ok: true, id }, 201);
  }

  if (input.action === 'queue_distribution') {
    const id = newId('dst');
    const channel = String(input.channel || 'x');
    await db.run(
      'INSERT INTO distribution_jobs (id, article_slug, channel, status, payload_json, scheduled_at_utc, published_at_utc, external_post_id, error_message, created_at, updated_at) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)',
      [id, String(input.slug || ''), channel, 'EXPORT_READY', JSON.stringify(input.payload || {}), null, null, '', '', now, now]
    );
    await logActivity(db, { action: 'distribution.queue', targetType: 'article', targetId: input.slug, details: { channel } });
    return jsonReply({ ok: true, id, status: 'EXPORT_READY' }, 201);
  }

  if (input.action === 'save_profile') {
    const id = input.id || newId('prf');
    await db.run(
      'INSERT OR REPLACE INTO editorial_profiles (id, name, description, style_characteristics_json, sample_slugs_json, is_default, created_at, updated_at) VALUES (?, ?, ?, ?, ?, ?, ?, ?)',
      [id, String(input.name || 'Nitish Kumar Voice').slice(0, 100), String(input.description || '').slice(0, 400), JSON.stringify(input.characteristics || {}), JSON.stringify(input.sampleSlugs || []), input.isDefault ? 1 : 0, now, now]
    );
    return jsonReply({ ok: true, id }, 201);
  }

  if (input.action === 'save_setting') {
    if (!input.key) return jsonReply({ error: 'Missing setting key.' }, 400);
    await db.run(
      'INSERT OR REPLACE INTO settings (key, value_json, updated_by, updated_at) VALUES (?, ?, ?, ?)',
      [String(input.key).slice(0, 80), JSON.stringify(input.value ?? null), 'editor', now]
    );
    return jsonReply({ ok: true, key: input.key });
  }

  return jsonReply({ error: 'Unknown workflow action.' }, 400);
}
