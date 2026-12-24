import { requireAdminApi, jsonReply, newId, sha256Hex, slugifyMultilingual } from '../../../scripts/newsroom-utils.mjs';
import { createDbAdapter, logActivity } from '../../../scripts/storage-adapter.mjs';

export async function onRequest({ request, env }) {
  const auth = await requireAdminApi(request, env, { allowedMethods: ['GET', 'POST', 'DELETE'], maxBody: 2_000_000 });
  if (!auth.ok) return auth.response;

  const db = createDbAdapter(env);
  const url = auth.url;

  if (request.method === 'GET') {
    const id = url.searchParams.get('id');
    const includeTrashed = url.searchParams.get('trashed') === '1';
    if (!db.isConfigured) {
      return jsonReply({
        configured: false,
        mode: db.mode,
        drafts: [],
        message: 'Cloudflare D1 (NEWSROOM_DB) is not bound. Drafts are saved locally in IndexedDB until D1 is configured.',
      });
    }
    if (id) {
      const draft = await db.first('SELECT * FROM article_drafts WHERE id = ?', [id]);
      if (!draft) return jsonReply({ error: 'Draft not found.' }, 404);
      const versions = await db.all(
        'SELECT id, version_number, label, revision_hash, created_by, created_at FROM article_versions WHERE article_id = ? ORDER BY version_number DESC LIMIT 30',
        [id]
      );
      return jsonReply({ configured: true, draft: { ...draft, payload: JSON.parse(draft.payload_json) }, versions });
    }
    const rows = includeTrashed
      ? await db.all('SELECT id, slug, title, lang, status, schema_version, revision, is_trashed, trashed_at, last_autosaved_at, created_at, updated_at FROM article_drafts ORDER BY updated_at DESC LIMIT 100')
      : await db.all('SELECT id, slug, title, lang, status, schema_version, revision, is_trashed, trashed_at, last_autosaved_at, created_at, updated_at FROM article_drafts WHERE is_trashed = 0 ORDER BY updated_at DESC LIMIT 100');
    return jsonReply({ configured: true, drafts: rows });
  }

  if (request.method === 'DELETE') {
    if (!db.isConfigured) return jsonReply({ error: 'NEWSROOM_DB is not configured.' }, 503);
    const id = url.searchParams.get('id');
    if (!id) return jsonReply({ error: 'Missing draft id.' }, 400);
    const permanent = url.searchParams.get('permanent') === '1';
    const now = new Date().toISOString();
    if (permanent) {
      await db.run('DELETE FROM article_drafts WHERE id = ?', [id]);
      await logActivity(db, { action: 'draft.delete_permanent', targetType: 'draft', targetId: id });
      return jsonReply({ ok: true, deleted: id });
    }
    await db.run('UPDATE article_drafts SET is_trashed = 1, trashed_at = ?, updated_at = ? WHERE id = ?', [now, now, id]);
    await logActivity(db, { action: 'draft.trash', targetType: 'draft', targetId: id });
    return jsonReply({ ok: true, trashed: id });
  }

  // POST actions: save, restore, snapshot, load_version, transliterate_slug
  const input = auth.body || {};
  if (input.action === 'transliterate_slug') {
    const slug = slugifyMultilingual(input.title || '');
    return jsonReply({ slug });
  }

  if (!db.isConfigured) {
    return jsonReply({ error: 'Cloudflare D1 (NEWSROOM_DB) is not bound. Saved locally in browser IndexedDB only.' }, 503);
  }

  const now = new Date().toISOString();

  if (input.action === 'restore') {
    if (!input.id) return jsonReply({ error: 'Missing draft id.' }, 400);
    await db.run('UPDATE article_drafts SET is_trashed = 0, trashed_at = NULL, updated_at = ? WHERE id = ?', [now, now, input.id]);
    await logActivity(db, { action: 'draft.restore', targetType: 'draft', targetId: input.id });
    return jsonReply({ ok: true, restored: input.id });
  }

  if (input.action === 'load_version') {
    const ver = await db.first('SELECT * FROM article_versions WHERE id = ?', [input.versionId]);
    if (!ver) return jsonReply({ error: 'Version not found.' }, 404);
    return jsonReply({ version: ver, payload: JSON.parse(ver.content_json) });
  }

  if (input.action === 'snapshot') {
    const draft = await db.first('SELECT * FROM article_drafts WHERE id = ?', [input.id]);
    if (!draft) return jsonReply({ error: 'Draft not found.' }, 404);
    const existing = await db.all('SELECT id FROM article_versions WHERE article_id = ?', [draft.id]);
    const verId = newId('ver');
    const hash = await sha256Hex(draft.payload_json);
    await db.run(
      'INSERT INTO article_versions (id, article_id, version_number, label, content_json, content_markdown, content_html, revision_hash, created_by, created_at) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?)',
      [verId, draft.id, existing.length + 1, String(input.label || `Snapshot ${existing.length + 1}`).slice(0, 80), draft.payload_json, '', '', hash, 'editor', now]
    );
    await logActivity(db, { action: 'draft.snapshot', targetType: 'draft', targetId: draft.id, details: { versionId: verId, label: input.label || '' } });
    return jsonReply({ ok: true, versionId: verId, versionNumber: existing.length + 1 });
  }

  // Save / autosave with optimistic revision conflict detection
  const payload = input.payload || input.article;
  if (!payload || typeof payload !== 'object') return jsonReply({ error: 'Missing draft payload.' }, 400);

  const id = input.id || newId('drf');
  const slug = String(payload.slug || slugifyMultilingual(payload.title || 'untitled') || 'untitled').slice(0, 100);
  const title = String(payload.title || 'Untitled draft').slice(0, 180);
  const lang = payload.lang === 'hi-IN' ? 'hi-IN' : 'en-IN';
  const status = ['DRAFT', 'EDITORIAL_REVIEW', 'APPROVED', 'SCHEDULED', 'ARCHIVED'].includes(input.status) ? input.status : 'DRAFT';
  const payloadJson = JSON.stringify(payload);

  const existing = await db.first('SELECT id, revision FROM article_drafts WHERE id = ?', [id]);
  if (existing) {
    const expected = Number(input.expectedRevision);
    if (Number.isInteger(expected) && expected !== existing.revision) {
      return jsonReply({
        error: 'Revision conflict: this draft was updated elsewhere. Reload or compare versions before overwriting.',
        code: 'REVISION_CONFLICT',
        serverRevision: existing.revision,
      }, 409);
    }
    const nextRev = existing.revision + 1;
    await db.run(
      'UPDATE article_drafts SET slug = ?, title = ?, lang = ?, status = ?, payload_json = ?, revision = ?, last_autosaved_at = ?, updated_at = ? WHERE id = ?',
      [slug, title, lang, status, payloadJson, nextRev, now, now, id]
    );
    return jsonReply({ ok: true, id, slug, revision: nextRev, savedAt: now });
  }

  await db.run(
    'INSERT INTO article_drafts (id, slug, title, lang, status, schema_version, payload_json, revision, is_trashed, trashed_at, owner_email, last_autosaved_at, created_at, updated_at) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)',
    [id, slug, title, lang, status, 2, payloadJson, 1, 0, null, 'editor', now, now, now]
  );
  await logActivity(db, { action: 'draft.create', targetType: 'draft', targetId: id, details: { slug } });
  return jsonReply({ ok: true, id, slug, revision: 1, savedAt: now }, 201);
}
