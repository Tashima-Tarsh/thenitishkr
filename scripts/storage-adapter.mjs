import { newId, redactSensitive, sha256Hex } from './newsroom-utils.mjs';

/**
 * Portable Database & Object Storage Adapters for Cloudflare D1, R2, and S3-compatible storage.
 * Zero Node.js native imports — 100% compatible with Cloudflare Pages Functions.
 */

export function createDbAdapter(env) {
  const d1 = env?.NEWSROOM_DB;
  if (d1 && typeof d1.prepare === 'function') {
    return {
      isConfigured: true,
      mode: 'd1',
      async all(sql, params = []) {
        const stmt = d1.prepare(sql).bind(...params);
        const res = await stmt.all();
        return res?.results || [];
      },
      async first(sql, params = []) {
        const stmt = d1.prepare(sql).bind(...params);
        return (await stmt.first()) || null;
      },
      async run(sql, params = []) {
        const stmt = d1.prepare(sql).bind(...params);
        return stmt.run();
      },
      async batch(statements) {
        const prepared = statements.map(({ sql, params = [] }) => d1.prepare(sql).bind(...params));
        return d1.batch(prepared);
      },
    };
  }

  // Test/in-memory store if explicitly passed via env.__TEST_DB_STORE
  if (env?.__TEST_DB_STORE) {
    return env.__TEST_DB_STORE;
  }

  return {
    isConfigured: false,
    mode: 'unconfigured',
    async all() { return []; },
    async first() { return null; },
    async run() { throw new Error('Database binding NEWSROOM_DB (Cloudflare D1) is not configured.'); },
    async batch() { throw new Error('Database binding NEWSROOM_DB (Cloudflare D1) is not configured.'); },
  };
}

/**
 * Minimal in-memory relational store for automated unit/integration tests.
 */
export function createMemoryDbAdapter() {
  const tables = new Map();
  const getTable = (name) => {
    if (!tables.has(name)) tables.set(name, []);
    return tables.get(name);
  };

  return {
    isConfigured: true,
    mode: 'memory-test',
    tables,
    async all(sql, params = []) {
      const m = sql.trim().match(/^SELECT\s+(.+?)\s+FROM\s+([a-zA-Z0-9_]+)(?:\s+WHERE\s+(.+?))?(?:\s+ORDER\s+BY\s+.+?)?(?:\s+LIMIT\s+(\d+))?$/i);
      if (!m) return [];
      let rows = [...getTable(m[2])];
      if (m[3]) {
        const conds = m[3].split(/\s+AND\s+/i);
        let pIdx = 0;
        for (const cond of conds) {
          const eq = cond.trim().match(/^([a-zA-Z0-9_]+)\s*=\s*\?$/);
          if (eq) {
            const val = params[pIdx++];
            rows = rows.filter(r => r[eq[1]] === val);
          }
        }
      }
      if (m[4]) rows = rows.slice(0, Number(m[4]));
      return rows;
    },
    async first(sql, params = []) {
      const rows = await this.all(sql, params);
      return rows[0] || null;
    },
    async run(sql, params = []) {
      const s = sql.trim();
      const ins = s.match(/^INSERT\s+(?:OR\s+REPLACE\s+)?INTO\s+([a-zA-Z0-9_]+)\s*\(([^)]+)\)\s*VALUES\s*\(([^)]+)\)/i);
      if (ins) {
        const table = getTable(ins[1]);
        const cols = ins[2].split(',').map(c => c.trim());
        const row = {};
        cols.forEach((col, idx) => { row[col] = params[idx]; });
        const existingIdx = table.findIndex(r => r.id && row.id && r.id === row.id);
        if (existingIdx >= 0 && /OR\s+REPLACE/i.test(s)) table[existingIdx] = row;
        else table.push(row);
        return { success: true, meta: { changes: 1 } };
      }
      const upd = s.match(/^UPDATE\s+([a-zA-Z0-9_]+)\s+SET\s+(.+?)\s+WHERE\s+([a-zA-Z0-9_]+)\s*=\s*\?/i);
      if (upd) {
        const table = getTable(upd[1]);
        const sets = upd[2].split(',').map(part => part.split('=')[0].trim());
        const whereCol = upd[3];
        const whereVal = params[sets.length];
        let changes = 0;
        for (const row of table) {
          if (row[whereCol] === whereVal) {
            sets.forEach((col, idx) => { row[col] = params[idx]; });
            changes++;
          }
        }
        return { success: true, meta: { changes } };
      }
      const del = s.match(/^DELETE\s+FROM\s+([a-zA-Z0-9_]+)\s+WHERE\s+([a-zA-Z0-9_]+)\s*=\s*\?/i);
      if (del) {
        const table = getTable(del[1]);
        const before = table.length;
        const filtered = table.filter(r => r[del[2]] !== params[0]);
        tables.set(del[1], filtered);
        return { success: true, meta: { changes: before - filtered.length } };
      }
      return { success: true, meta: { changes: 0 } };
    },
    async batch(statements) {
      const out = [];
      for (const st of statements) out.push(await this.run(st.sql, st.params));
      return out;
    },
  };
}

// AWS Signature V4 signing for S3-compatible object storage using Web Crypto
async function hmac(key, data) {
  const k = typeof key === 'string' ? new TextEncoder().encode(key) : key;
  const cryptoKey = await crypto.subtle.importKey('raw', k, { name: 'HMAC', hash: 'SHA-256' }, false, ['sign']);
  return new Uint8Array(await crypto.subtle.sign('HMAC', cryptoKey, new TextEncoder().encode(data)));
}

async function s3SignedFetch(env, method, key, bodyBytes = null, contentType = 'application/octet-stream') {
  const endpoint = String(env.NEWSROOM_S3_ENDPOINT || '').replace(/\/$/, '');
  const bucket = env.NEWSROOM_S3_BUCKET;
  const accessKey = env.NEWSROOM_S3_ACCESS_KEY_ID;
  const secretKey = env.NEWSROOM_S3_SECRET_ACCESS_KEY;
  const region = env.NEWSROOM_S3_REGION || 'auto';
  const url = new URL(`${endpoint}/${bucket}/${key.replace(/^\/+/, '')}`);
  const now = new Date();
  const amzDate = now.toISOString().replace(/[:-]|\.\d{3}/g, '');
  const dateStamp = amzDate.slice(0, 8);
  const payloadHash = bodyBytes ? await sha256Hex(bodyBytes) : await sha256Hex('');
  const canonicalHeaders = `host:${url.host}\nx-amz-content-sha256:${payloadHash}\nx-amz-date:${amzDate}\n`;
  const signedHeaders = 'host;x-amz-content-sha256;x-amz-date';
  const canonicalRequest = `${method}\n${url.pathname}\n\n${canonicalHeaders}\n${signedHeaders}\n${payloadHash}`;
  const scope = `${dateStamp}/${region}/s3/aws4_request`;
  const stringToSign = `AWS4-HMAC-SHA256\n${amzDate}\n${scope}\n${await sha256Hex(canonicalRequest)}`;
  const kDate = await hmac(`AWS4${secretKey}`, dateStamp);
  const kRegion = await hmac(kDate, region);
  const kService = await hmac(kRegion, 's3');
  const kSigning = await hmac(kService, 'aws4_request');
  const sigBytes = await hmac(kSigning, stringToSign);
  const signature = Array.from(sigBytes, b => b.toString(16).padStart(2, '0')).join('');

  return fetch(url.href, {
    method,
    headers: {
      'x-amz-date': amzDate,
      'x-amz-content-sha256': payloadHash,
      Authorization: `AWS4-HMAC-SHA256 Credential=${accessKey}/${scope}, SignedHeaders=${signedHeaders}, Signature=${signature}`,
      ...(bodyBytes ? { 'content-type': contentType } : {}),
    },
    body: bodyBytes || undefined,
  });
}

export function createObjectStorageAdapter(env) {
  const mediaR2 = env?.NEWSROOM_MEDIA_BUCKET || env?.NEWSROOM_BUCKET;
  const evidenceR2 = env?.NEWSROOM_EVIDENCE_BUCKET || env?.NEWSROOM_BUCKET;
  const hasS3 = Boolean(env?.NEWSROOM_S3_ENDPOINT && env?.NEWSROOM_S3_BUCKET && env?.NEWSROOM_S3_ACCESS_KEY_ID && env?.NEWSROOM_S3_SECRET_ACCESS_KEY);

  const pickBucket = (scope) => (scope === 'private' ? evidenceR2 : mediaR2);
  const scopedKey = (scope, key) => `${scope === 'private' ? 'private-evidence' : 'public-media'}/${key.replace(/^\/+/, '')}`;

  if (mediaR2 || evidenceR2) {
    return {
      isConfigured: true,
      mode: 'r2',
      async put(scope, key, bytes, { contentType = 'application/octet-stream', metadata = {} } = {}) {
        const bucket = pickBucket(scope);
        const fullKey = scopedKey(scope, key);
        await bucket.put(fullKey, bytes, { httpMetadata: { contentType }, customMetadata: metadata });
        const publicUrl = scope === 'public' && env?.NEWSROOM_MEDIA_PUBLIC_URL
          ? `${String(env.NEWSROOM_MEDIA_PUBLIC_URL).replace(/\/$/, '')}/${fullKey}`
          : '';
        return { key: fullKey, publicUrl };
      },
      async get(scope, key) {
        const bucket = pickBucket(scope);
        const fullKey = key.startsWith('public-media/') || key.startsWith('private-evidence/') ? key : scopedKey(scope, key);
        const obj = await bucket.get(fullKey);
        if (!obj) return null;
        return {
          body: obj.body,
          contentType: obj.httpMetadata?.contentType || 'application/octet-stream',
          size: obj.size,
        };
      },
      async delete(scope, key) {
        const bucket = pickBucket(scope);
        const fullKey = key.startsWith('public-media/') || key.startsWith('private-evidence/') ? key : scopedKey(scope, key);
        await bucket.delete(fullKey);
      },
    };
  }

  if (hasS3) {
    return {
      isConfigured: true,
      mode: 's3',
      async put(scope, key, bytes, { contentType = 'application/octet-stream' } = {}) {
        const fullKey = scopedKey(scope, key);
        const res = await s3SignedFetch(env, 'PUT', fullKey, bytes, contentType);
        if (!res.ok) throw new Error(`S3 upload failed (${res.status}).`);
        const publicUrl = scope === 'public' && env?.NEWSROOM_MEDIA_PUBLIC_URL
          ? `${String(env.NEWSROOM_MEDIA_PUBLIC_URL).replace(/\/$/, '')}/${fullKey}`
          : '';
        return { key: fullKey, publicUrl };
      },
      async get(scope, key) {
        const fullKey = key.startsWith('public-media/') || key.startsWith('private-evidence/') ? key : scopedKey(scope, key);
        const res = await s3SignedFetch(env, 'GET', fullKey);
        if (res.status === 404) return null;
        if (!res.ok) throw new Error(`S3 read failed (${res.status}).`);
        return {
          body: res.body,
          contentType: res.headers.get('content-type') || 'application/octet-stream',
          size: Number(res.headers.get('content-length') || 0),
        };
      },
      async delete(scope, key) {
        const fullKey = key.startsWith('public-media/') || key.startsWith('private-evidence/') ? key : scopedKey(scope, key);
        const res = await s3SignedFetch(env, 'DELETE', fullKey);
        if (!res.ok && res.status !== 404) throw new Error(`S3 delete failed (${res.status}).`);
      },
    };
  }

  return {
    isConfigured: false,
    mode: 'unconfigured',
    async put() { throw new Error('Object storage (Cloudflare R2 or S3) is not configured.'); },
    async get() { return null; },
    async delete() {},
  };
}

export async function logActivity(db, { actor = 'editor', action, targetType = '', targetId = '', details = {}, ipHash = '' }) {
  if (!db?.isConfigured) return;
  try {
    await db.run(
      'INSERT INTO activity_logs (id, actor, action, target_type, target_id, details_json, ip_hash, created_at) VALUES (?, ?, ?, ?, ?, ?, ?, ?)',
      [newId('act'), actor, action, targetType, targetId, JSON.stringify(redactSensitive(details)), ipHash, new Date().toISOString()]
    );
  } catch {
    // Never fail an editorial action due to activity log write failure
  }
}
