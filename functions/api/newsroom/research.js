import { requireAdminApi, jsonReply, newId, sha256Hex } from '../../../scripts/newsroom-utils.mjs';
import { createDbAdapter, createObjectStorageAdapter, logActivity } from '../../../scripts/storage-adapter.mjs';

const MAX_RESEARCH_BYTES = 30 * 1024 * 1024; // 30 MB
const ALLOWED_MIME = new Set([
  'application/pdf',
  'application/vnd.openxmlformats-officedocument.wordprocessingml.document',
  'text/plain',
  'text/markdown',
  'text/csv',
  'application/json',
  'image/jpeg',
  'image/png',
  'image/webp',
]);

export async function onRequest({ request, env }) {
  const url = new URL(request.url);
  const isMultipart = (request.headers.get('content-type') || '').includes('multipart/form-data');

  const auth = await requireAdminApi(request, env, {
    allowedMethods: ['GET', 'POST', 'PATCH', 'DELETE'],
    maxBody: isMultipart ? MAX_RESEARCH_BYTES : 4_000_000,
    parseJson: !isMultipart,
  });
  if (!auth.ok) return auth.response;

  const db = createDbAdapter(env);
  const storage = createObjectStorageAdapter(env);

  if (request.method === 'GET') {
    const fileId = url.searchParams.get('fileId');
    if (fileId) {
      if (!db.isConfigured || !storage.isConfigured) {
        return jsonReply({ error: 'Private document storage is not configured.' }, 503);
      }
      const doc = await db.first('SELECT * FROM research_documents WHERE id = ?', [fileId]);
      if (!doc || !doc.storage_key) return jsonReply({ error: 'Research document not found.' }, 404);
      const obj = await storage.get('private', doc.storage_key);
      if (!obj) return jsonReply({ error: 'Stored file not found.' }, 404);
      return new Response(obj.body, {
        status: 200,
        headers: {
          'content-type': doc.mime_type || obj.contentType,
          'cache-control': 'no-store',
          'x-robots-tag': 'noindex, nofollow',
          'x-content-type-options': 'nosniff',
          'content-disposition': `inline; filename="${doc.filename.replace(/"/g, '')}"`,
        },
      });
    }

    if (!db.isConfigured) {
      return jsonReply({
        configured: false,
        documents: [],
        message: 'Cloudflare D1 (NEWSROOM_DB) is not bound. Research metadata is stored locally in IndexedDB.',
      });
    }

    const docId = url.searchParams.get('id');
    if (docId) {
      const doc = await db.first('SELECT * FROM research_documents WHERE id = ?', [docId]);
      if (!doc) return jsonReply({ error: 'Research document not found.' }, 404);
      const pages = await db.all('SELECT * FROM research_pages WHERE document_id = ? ORDER BY page_number ASC', [docId]);
      return jsonReply({ configured: true, document: doc, pages });
    }

    const q = (url.searchParams.get('q') || '').trim().toLowerCase();
    const docs = await db.all('SELECT * FROM research_documents ORDER BY created_at DESC LIMIT 200');
    const filtered = q
      ? docs.filter(d => String(d.title + ' ' + d.filename + ' ' + d.collection_name + ' ' + d.tags_json).toLowerCase().includes(q))
      : docs;
    return jsonReply({ configured: true, documents: filtered });
  }

  if (request.method === 'DELETE') {
    if (!db.isConfigured) return jsonReply({ error: 'NEWSROOM_DB is not configured.' }, 503);
    const id = url.searchParams.get('id');
    if (!id) return jsonReply({ error: 'Missing document id.' }, 400);
    const doc = await db.first('SELECT storage_key FROM research_documents WHERE id = ?', [id]);
    if (doc?.storage_key && storage.isConfigured) {
      await storage.delete('private', doc.storage_key);
    }
    await db.run('DELETE FROM research_documents WHERE id = ?', [id]);
    await logActivity(db, { action: 'research.delete', targetType: 'research', targetId: id });
    return jsonReply({ ok: true, deleted: id });
  }

  if (request.method === 'PATCH') {
    if (!db.isConfigured) return jsonReply({ error: 'NEWSROOM_DB is not configured.' }, 503);
    const input = auth.body || {};
    if (!input.id) return jsonReply({ error: 'Missing document id.' }, 400);
    const visibility = ['private', 'publishable', 'redacted'].includes(input.visibility) ? input.visibility : 'private';
    const now = new Date().toISOString();
    await db.run(
      'UPDATE research_documents SET title = ?, collection_name = ?, source_category = ?, credibility_rating = ?, credibility_notes = ?, visibility = ?, verification_status = ?, ai_authorized = ?, updated_at = ? WHERE id = ?',
      [
        String(input.title || 'Untitled Document').slice(0, 200),
        String(input.collectionName || 'General').slice(0, 80),
        String(input.sourceCategory || 'official_record').slice(0, 60),
        String(input.credibilityRating || 'unverified').slice(0, 40),
        String(input.credibilityNotes || '').slice(0, 1000),
        visibility,
        String(input.verificationStatus || 'pending').slice(0, 40),
        input.aiAuthorized === true ? 1 : 0,
        now,
        input.id,
      ]
    );
    await logActivity(db, { action: 'research.update', targetType: 'research', targetId: input.id, details: { visibility, aiAuthorized: Boolean(input.aiAuthorized) } });
    return jsonReply({ ok: true, id: input.id, updatedAt: now });
  }

  // POST: either JSON (extracted pages / evidence reference) or multipart binary upload
  if (!db.isConfigured) return jsonReply({ error: 'NEWSROOM_DB is not configured.' }, 503);
  const now = new Date().toISOString();

  if (!isMultipart) {
    const input = auth.body || {};
    if (input.action === 'add_evidence_ref') {
      const refId = newId('ev');
      await db.run(
        'INSERT INTO evidence_references (id, article_slug, document_id, page_number, excerpt, claim_text, source_url, extraction_method, verification_status, created_at) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?)',
        [
          refId,
          String(input.articleSlug || '').slice(0, 100),
          String(input.documentId || '').slice(0, 80),
          Math.max(1, Number(input.pageNumber || 1) | 0),
          String(input.excerpt || '').slice(0, 2000),
          String(input.claimText || '').slice(0, 1000),
          String(input.sourceUrl || '').slice(0, 500),
          String(input.extractionMethod || 'manual').slice(0, 40),
          String(input.verificationStatus || 'verified').slice(0, 40),
          now,
        ]
      );
      return jsonReply({ ok: true, id: refId }, 201);
    }

    if (input.action === 'save_pages') {
      const docId = String(input.documentId || '');
      const pages = Array.isArray(input.pages) ? input.pages.slice(0, 500) : [];
      if (!docId || !pages.length) return jsonReply({ error: 'Missing documentId or pages.' }, 400);
      for (const p of pages) {
        await db.run(
          'INSERT OR REPLACE INTO research_pages (id, document_id, page_number, extracted_text, ocr_language, ocr_confidence, created_at) VALUES (?, ?, ?, ?, ?, ?, ?)',
          [
            `${docId}_p${Number(p.pageNumber || 1)}`,
            docId,
            Math.max(1, Number(p.pageNumber || 1) | 0),
            String(p.text || '').slice(0, 100_000),
            String(p.ocrLanguage || 'eng').slice(0, 20),
            Number(p.confidence || 0),
            now,
          ]
        );
      }
      await db.run(
        'UPDATE research_documents SET page_count = ?, extraction_method = ?, updated_at = ? WHERE id = ?',
        [pages.length, String(input.extractionMethod || 'client-ocr').slice(0, 40), now, docId]
      );
      return jsonReply({ ok: true, documentId: docId, savedPages: pages.length });
    }

    return jsonReply({ error: 'Unknown research action.' }, 400);
  }

  const form = await request.formData();
  const file = form.get('file');
  if (!file || typeof file.arrayBuffer !== 'function') return jsonReply({ error: 'Missing file.' }, 400);
  if (!ALLOWED_MIME.has(file.type)) {
    return jsonReply({ error: `Unsupported document type: ${file.type || 'unknown'}` }, 415);
  }
  const bytes = new Uint8Array(await file.arrayBuffer());
  if (bytes.byteLength === 0 || bytes.byteLength > MAX_RESEARCH_BYTES) {
    return jsonReply({ error: 'Document size exceeds 30 MB limit.' }, 413);
  }
  const hash = await sha256Hex(bytes);
  const dup = await db.first('SELECT id, title, filename FROM research_documents WHERE sha256 = ?', [hash]);
  if (dup) {
    return jsonReply({ ok: true, duplicate: true, document: dup, message: 'Duplicate document detected by SHA-256.' });
  }

  const id = newId('doc');
  const filename = String(file.name || 'document').replace(/[^a-zA-Z0-9._-]/g, '-').slice(0, 120);
  let storageKey = '';
  if (storage.isConfigured) {
    const putRes = await storage.put('private', `${id}-${filename}`, bytes, { contentType: file.type });
    storageKey = putRes.key;
  }

  await db.run(
    'INSERT INTO research_documents (id, title, filename, storage_key, mime_type, size_bytes, sha256, source_url, source_category, collection_name, tags_json, visibility, credibility_rating, credibility_notes, extraction_method, verification_status, ai_authorized, document_date, page_count, version, created_by, created_at, updated_at) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)',
    [
      id,
      String(form.get('title') || filename).slice(0, 200),
      filename,
      storageKey,
      file.type,
      bytes.byteLength,
      hash,
      String(form.get('sourceUrl') || '').slice(0, 500),
      String(form.get('sourceCategory') || 'official_record').slice(0, 60),
      String(form.get('collectionName') || 'General').slice(0, 80),
      JSON.stringify(String(form.get('tags') || '').split(',').map(s => s.trim()).filter(Boolean).slice(0, 15)),
      'private',
      String(form.get('credibilityRating') || 'unverified').slice(0, 40),
      String(form.get('credibilityNotes') || '').slice(0, 1000),
      String(form.get('extractionMethod') || 'pending').slice(0, 40),
      'pending',
      form.get('aiAuthorized') === 'true' ? 1 : 0,
      String(form.get('documentDate') || '').slice(0, 30) || null,
      Math.max(0, Number(form.get('pageCount') || 0) | 0),
      1,
      'editor',
      now,
      now,
    ]
  );
  await logActivity(db, { action: 'research.upload', targetType: 'research', targetId: id, details: { filename, visibility: 'private' } });
  return jsonReply({ ok: true, id, filename, sha256: hash, storageKey, visibility: 'private' }, 201);
}
