import { requireAdminApi, jsonReply, newId, sha256Hex } from '../../../scripts/newsroom-utils.mjs';
import { createDbAdapter, createObjectStorageAdapter, logActivity } from '../../../scripts/storage-adapter.mjs';

const MAX_MEDIA_BYTES = 25 * 1024 * 1024; // 25 MB
const ALLOWED_MIME = new Set([
  'image/jpeg',
  'image/png',
  'image/webp',
  'image/avif',
  'image/gif',
  'image/svg+xml',
]);

function safeFilename(name) {
  return String(name || 'media-file')
    .replace(/[^a-zA-Z0-9._-]/g, '-')
    .replace(/-+/g, '-')
    .slice(0, 120);
}

export async function onRequest({ request, env }) {
  const url = new URL(request.url);
  const isMultipart = (request.headers.get('content-type') || '').includes('multipart/form-data');

  const auth = await requireAdminApi(request, env, {
    allowedMethods: ['GET', 'POST', 'PATCH', 'DELETE'],
    maxBody: isMultipart ? MAX_MEDIA_BYTES : 2_000_000,
    parseJson: !isMultipart,
  });
  if (!auth.ok) return auth.response;

  const db = createDbAdapter(env);
  const storage = createObjectStorageAdapter(env);

  if (request.method === 'GET') {
    const key = url.searchParams.get('key');
    if (key) {
      if (!storage.isConfigured) return jsonReply({ error: 'Object storage is not configured.' }, 503);
      const obj = await storage.get('public', key);
      if (!obj) return jsonReply({ error: 'Media asset not found.' }, 404);
      return new Response(obj.body, {
        status: 200,
        headers: {
          'content-type': obj.contentType,
          'cache-control': 'public, max-age=31536000, immutable',
          'x-content-type-options': 'nosniff',
        },
      });
    }

    if (!db.isConfigured) {
      return jsonReply({
        configured: false,
        storageConfigured: storage.isConfigured,
        storageMode: storage.mode,
        assets: [],
        message: 'Cloudflare D1 (NEWSROOM_DB) is not bound. Configure NEWSROOM_DB and R2/S3 for persistent media library.',
      });
    }

    const q = (url.searchParams.get('q') || '').trim().toLowerCase();
    const folder = (url.searchParams.get('folder') || '').trim();
    const rows = folder
      ? await db.all('SELECT * FROM media_assets WHERE folder = ? ORDER BY created_at DESC LIMIT 200', [folder])
      : await db.all('SELECT * FROM media_assets ORDER BY created_at DESC LIMIT 200');
    const filtered = q
      ? rows.filter(r =>
          String(r.filename + ' ' + r.alt_en + ' ' + r.alt_hi + ' ' + r.tags_json + ' ' + r.photographer)
            .toLowerCase()
            .includes(q)
        )
      : rows;
    return jsonReply({
      configured: true,
      storageConfigured: storage.isConfigured,
      storageMode: storage.mode,
      assets: filtered,
    });
  }

  if (request.method === 'DELETE') {
    if (!db.isConfigured) return jsonReply({ error: 'NEWSROOM_DB is not configured.' }, 503);
    const id = url.searchParams.get('id');
    if (!id) return jsonReply({ error: 'Missing media id.' }, 400);
    const asset = await db.first('SELECT * FROM media_assets WHERE id = ?', [id]);
    if (!asset) return jsonReply({ error: 'Media asset not found.' }, 404);
    if (storage.isConfigured && asset.storage_key) {
      await storage.delete('public', asset.storage_key);
    }
    await db.run('DELETE FROM media_assets WHERE id = ?', [id]);
    await logActivity(db, { action: 'media.delete', targetType: 'media', targetId: id, details: { filename: asset.filename } });
    return jsonReply({ ok: true, deleted: id });
  }

  if (request.method === 'PATCH') {
    if (!db.isConfigured) return jsonReply({ error: 'NEWSROOM_DB is not configured.' }, 503);
    const input = auth.body || {};
    if (!input.id) return jsonReply({ error: 'Missing media id.' }, 400);
    const now = new Date().toISOString();
    await db.run(
      'UPDATE media_assets SET folder = ?, tags_json = ?, photographer = ?, source_url = ?, copyright_info = ?, licence = ?, alt_en = ?, alt_hi = ?, caption_en = ?, caption_hi = ?, updated_at = ? WHERE id = ?',
      [
        String(input.folder || 'general').slice(0, 60),
        JSON.stringify(Array.isArray(input.tags) ? input.tags.slice(0, 20) : []),
        String(input.photographer || '').slice(0, 120),
        String(input.sourceUrl || '').slice(0, 500),
        String(input.copyrightInfo || '').slice(0, 200),
        String(input.licence || '').slice(0, 120),
        String(input.altEn || '').slice(0, 250),
        String(input.altHi || '').slice(0, 250),
        String(input.captionEn || '').slice(0, 400),
        String(input.captionHi || '').slice(0, 400),
        now,
        input.id,
      ]
    );
    await logActivity(db, { action: 'media.update_meta', targetType: 'media', targetId: input.id });
    return jsonReply({ ok: true, id: input.id, updatedAt: now });
  }

  // POST multipart upload
  if (!isMultipart) {
    return jsonReply({ error: 'Use multipart/form-data to upload media files.' }, 415);
  }
  if (!storage.isConfigured || !db.isConfigured) {
    return jsonReply({
      error: 'Media upload requires NEWSROOM_DB (D1) and object storage (NEWSROOM_MEDIA_BUCKET R2 or S3 env vars).',
      code: 'STORAGE_NOT_CONFIGURED',
    }, 503);
  }

  const form = await request.formData();
  const file = form.get('file');
  if (!file || typeof file.arrayBuffer !== 'function') {
    return jsonReply({ error: 'Missing file field.' }, 400);
  }
  if (!ALLOWED_MIME.has(file.type)) {
    return jsonReply({ error: `Unsupported media type: ${file.type || 'unknown'}. Allowed: JPEG, PNG, WebP, AVIF, GIF, SVG.` }, 415);
  }
  const bytes = new Uint8Array(await file.arrayBuffer());
  if (bytes.byteLength === 0 || bytes.byteLength > MAX_MEDIA_BYTES) {
    return jsonReply({ error: `File size must be between 1 byte and ${MAX_MEDIA_BYTES / (1024 * 1024)} MB.` }, 413);
  }

  const hash = await sha256Hex(bytes);
  const replaceId = String(form.get('replaceId') || '').trim();
  if (!replaceId) {
    const duplicate = await db.first('SELECT id, filename, public_url FROM media_assets WHERE sha256 = ?', [hash]);
    if (duplicate) {
      return jsonReply({
        ok: true,
        duplicate: true,
        asset: duplicate,
        message: 'Identical file already exists in Media Library.',
      }, 200);
    }
  }

  const id = replaceId || newId('med');
  const filename = safeFilename(file.name);
  const folder = String(form.get('folder') || 'general').replace(/[^a-zA-Z0-9_-]/g, '').slice(0, 40) || 'general';
  const key = `${folder}/${id}-${filename}`;
  const putRes = await storage.put('public', key, bytes, { contentType: file.type });
  const publicUrl = putRes.publicUrl || `${url.origin}/api/newsroom/media?key=${encodeURIComponent(putRes.key)}`;
  const now = new Date().toISOString();
  const width = Math.max(0, Number(form.get('width') || 0) | 0);
  const height = Math.max(0, Number(form.get('height') || 0) | 0);

  if (replaceId) {
    const existing = await db.first('SELECT version FROM media_assets WHERE id = ?', [replaceId]);
    const nextVer = (existing?.version || 0) + 1;
    await db.run(
      'UPDATE media_assets SET filename = ?, storage_key = ?, public_url = ?, mime_type = ?, size_bytes = ?, width = ?, height = ?, sha256 = ?, version = ?, updated_at = ? WHERE id = ?',
      [filename, putRes.key, publicUrl, file.type, bytes.byteLength, width, height, hash, nextVer, now, replaceId]
    );
    await logActivity(db, { action: 'media.replace', targetType: 'media', targetId: replaceId, details: { version: nextVer } });
    return jsonReply({ ok: true, id: replaceId, publicUrl, storageKey: putRes.key, sha256: hash, version: nextVer });
  }

  await db.run(
    'INSERT INTO media_assets (id, filename, storage_key, public_url, mime_type, size_bytes, width, height, sha256, folder, tags_json, photographer, source_url, copyright_info, licence, alt_en, alt_hi, caption_en, caption_hi, provenance, is_ai_generated, exif_stripped, version, created_by, created_at, updated_at) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)',
    [
      id,
      filename,
      putRes.key,
      publicUrl,
      file.type,
      bytes.byteLength,
      width,
      height,
      hash,
      folder,
      JSON.stringify(String(form.get('tags') || '').split(',').map(s => s.trim()).filter(Boolean).slice(0, 15)),
      String(form.get('photographer') || '').slice(0, 120),
      String(form.get('sourceUrl') || '').slice(0, 500),
      String(form.get('copyrightInfo') || '').slice(0, 200),
      String(form.get('licence') || '').slice(0, 120),
      String(form.get('altEn') || '').slice(0, 250),
      String(form.get('altHi') || '').slice(0, 250),
      String(form.get('captionEn') || '').slice(0, 400),
      String(form.get('captionHi') || '').slice(0, 400),
      String(form.get('provenance') || 'original').slice(0, 40),
      form.get('isAiGenerated') === 'true' ? 1 : 0,
      form.get('exifStripped') === 'false' ? 0 : 1,
      1,
      'editor',
      now,
      now,
    ]
  );
  await logActivity(db, { action: 'media.upload', targetType: 'media', targetId: id, details: { filename, size: bytes.byteLength } });
  return jsonReply({ ok: true, id, publicUrl, storageKey: putRes.key, sha256: hash, width, height, sizeBytes: bytes.byteLength }, 201);
}
