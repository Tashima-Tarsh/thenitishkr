import { SITE } from './newsroom.mjs';
import { configured, authenticated } from './newsroom-auth.mjs';

// Devanagari to Latin transliteration map (ISO 15919 / Indian journalism convention)
const DEVANAGARI_VOWELS = {
  'अ': 'a', 'आ': 'aa', 'इ': 'i', 'ई': 'ee', 'उ': 'u', 'ऊ': 'oo',
  'ऋ': 'ri', 'ए': 'e', 'ऐ': 'ai', 'ओ': 'o', 'औ': 'au', 'अं': 'an', 'अः': 'ah',
};

const DEVANAGARI_MATRAS = {
  'ा': 'a', 'ि': 'i', 'ी': 'i', 'ु': 'u', 'ू': 'u', 'ृ': 'ri',
  'े': 'e', 'ै': 'ai', 'ो': 'o', 'ौ': 'au', 'ं': 'n', 'ः': 'h',
  'ँ': 'n', '्': '', '़': '',
};

const DEVANAGARI_CONSONANTS = {
  'क': 'k', 'ख': 'kh', 'ग': 'g', 'घ': 'gh', 'ङ': 'ng',
  'च': 'ch', 'छ': 'chh', 'ज': 'j', 'झ': 'jh', 'ञ': 'ny',
  'ट': 't', 'ठ': 'th', 'ड': 'd', 'ढ': 'dh', 'ण': 'n',
  'त': 't', 'थ': 'th', 'द': 'd', 'ध': 'dh', 'न': 'n',
  'प': 'p', 'फ': 'ph', 'ब': 'b', 'भ': 'bh', 'म': 'm',
  'य': 'y', 'र': 'r', 'ल': 'l', 'व': 'v', 'श': 'sh',
  'ष': 'sh', 'स': 's', 'ह': 'h',
  'क़': 'q', 'ख़': 'kh', 'ग़': 'gh', 'ज़': 'z', 'ड़': 'r', 'ढ़': 'rh', 'फ़': 'f',
};

const DEVANAGARI_DIGITS = {
  '०': '0', '१': '1', '२': '2', '३': '3', '४': '4',
  '५': '5', '६': '6', '७': '7', '८': '8', '९': '9',
};

// Common Hindi journalism words with standard Romanized spellings
const HINDI_WORD_OVERRIDES = {
  'भारत': 'bharat',
  'भारतीय': 'bharatiya',
  'डिजिटल': 'digital',
  'सुरक्षा': 'suraksha',
  'असली': 'asli',
  'सच': 'sach',
  'सरकार': 'sarkar',
  'सुप्रीम': 'supreme',
  'कोर्ट': 'court',
  'न्यायालय': 'nyayalay',
  'संविधान': 'samvidhan',
  'अधिकार': 'adhikar',
  'रिपोर्ट': 'report',
  'जांच': 'janch',
  'की': 'ki',
  'का': 'ka',
  'के': 'ke',
  'में': 'mein',
  'और': 'aur',
  'है': 'hai',
  'हैं': 'hain',
  'नहीं': 'nahin',
  'पर': 'par',
  'से': 'se',
  'को': 'ko',
  'ने': 'ne',
};

function transliterateDevanagariWord(word) {
  if (HINDI_WORD_OVERRIDES[word]) return HINDI_WORD_OVERRIDES[word];
  let out = '';
  const chars = Array.from(word);
  for (let i = 0; i < chars.length; i++) {
    const ch = chars[i];
    const next = chars[i + 1];
    // Handle nukta combinations like ज़, फ़
    if (next === '़' && DEVANAGARI_CONSONANTS[ch + next]) {
      const base = DEVANAGARI_CONSONANTS[ch + next];
      const after = chars[i + 2];
      out += base;
      if (after && !DEVANAGARI_MATRAS[after] && after !== '्' && i + 2 < chars.length) {
        out += 'a';
      }
      i++;
      continue;
    }
    if (DEVANAGARI_VOWELS[ch]) {
      out += DEVANAGARI_VOWELS[ch];
    } else if (DEVANAGARI_MATRAS[ch] !== undefined) {
      out += DEVANAGARI_MATRAS[ch];
    } else if (DEVANAGARI_CONSONANTS[ch]) {
      out += DEVANAGARI_CONSONANTS[ch];
      // Inherent schwa 'a' when followed by another consonant (not matra/halant/end of word)
      if (next && DEVANAGARI_CONSONANTS[next]) {
        out += 'a';
      }
    } else if (DEVANAGARI_DIGITS[ch]) {
      out += DEVANAGARI_DIGITS[ch];
    } else {
      out += ch;
    }
  }
  return out;
}

export function transliterateHindi(input) {
  return String(input || '')
    .normalize('NFC')
    .split(/(\s+)/)
    .map(token => (/[\u0900-\u097F]/.test(token) ? transliterateDevanagariWord(token) : token))
    .join('');
}

export function slugifyMultilingual(input, maxLen = 85) {
  const transliterated = transliterateHindi(input);
  return transliterated
    .toLowerCase()
    .normalize('NFKD')
    .replace(/[\u0300-\u036f]/g, '')
    .replace(/[^a-z0-9\s-]/g, ' ')
    .trim()
    .replace(/\s+/g, '-')
    .replace(/-+/g, '-')
    .replace(/^-|-$/g, '')
    .slice(0, maxLen)
    .replace(/-$/g, '');
}

export function jsonReply(data, status = 200, extraHeaders = {}) {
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

export async function requireAdminApi(request, env, options = {}) {
  const { allowedMethods = ['GET', 'POST', 'PUT', 'DELETE'], maxBody = 1_000_000, parseJson = true } = options;
  const url = new URL(request.url);
  if (url.origin !== SITE) {
    return { ok: false, response: jsonReply({ error: 'Newsroom API is available on the canonical production website only.' }, 403) };
  }
  if (!allowedMethods.includes(request.method)) {
    return { ok: false, response: jsonReply({ error: 'Method not allowed.' }, 405) };
  }
  if (request.method !== 'GET' && request.method !== 'HEAD') {
    const origin = request.headers.get('origin');
    if (origin && origin !== SITE) {
      return { ok: false, response: jsonReply({ error: 'Invalid request origin.' }, 403) };
    }
  }
  if (!configured(env)) {
    return { ok: false, response: jsonReply({ error: 'Administrator login has not been configured.' }, 503) };
  }
  if (!await authenticated(request, env)) {
    return { ok: false, response: jsonReply({ error: 'Session expired or not signed in. Save your local draft before signing in again.' }, 401) };
  }

  let body = null;
  if (parseJson && ['POST', 'PUT', 'PATCH'].includes(request.method)) {
    const ct = request.headers.get('content-type') || '';
    if (!ct.startsWith('application/json')) {
      return { ok: false, response: jsonReply({ error: 'JSON required.' }, 415) };
    }
    if (Number(request.headers.get('content-length') || 0) > maxBody) {
      return { ok: false, response: jsonReply({ error: 'Request too large.' }, 413) };
    }
    const reader = request.body?.getReader();
    if (!reader) return { ok: false, response: jsonReply({ error: 'Missing request body.' }, 400) };
    const chunks = [];
    let size = 0;
    for (;;) {
      const { value, done } = await reader.read();
      if (done) break;
      size += value.byteLength;
      if (size > maxBody) {
        await reader.cancel();
        return { ok: false, response: jsonReply({ error: 'Request too large.' }, 413) };
      }
      chunks.push(value);
    }
    try {
      body = JSON.parse(await new Blob(chunks).text());
    } catch {
      return { ok: false, response: jsonReply({ error: 'Invalid JSON.' }, 400) };
    }
  }

  return { ok: true, body, url };
}

const SENSITIVE_KEY_RX = /(password|secret|token|key|authorization|cookie|credential)/i;

export function redactSensitive(value, depth = 0) {
  if (depth > 6 || value === null || value === undefined) return value;
  if (typeof value === 'string') {
    if (/^(Bearer|Basic)\s+/i.test(value)) return '[REDACTED]';
    if (value.length > 24 && /^(sk-|pk_|ghp_|gho_|AIza|xoxb-)/.test(value)) return '[REDACTED]';
    return value;
  }
  if (Array.isArray(value)) return value.map(item => redactSensitive(item, depth + 1));
  if (typeof value === 'object') {
    const out = {};
    for (const [k, v] of Object.entries(value)) {
      out[k] = SENSITIVE_KEY_RX.test(k) ? '[REDACTED]' : redactSensitive(v, depth + 1);
    }
    return out;
  }
  return value;
}

export async function sha256Hex(input) {
  const bytes = typeof input === 'string' ? new TextEncoder().encode(input) : input;
  const digest = await crypto.subtle.digest('SHA-256', bytes);
  return Array.from(new Uint8Array(digest), b => b.toString(16).padStart(2, '0')).join('');
}

export function newId(prefix = 'id') {
  const bytes = crypto.getRandomValues(new Uint8Array(8));
  const hex = Array.from(bytes, b => b.toString(16).padStart(2, '0')).join('');
  return `${prefix}_${Date.now().toString(36)}_${hex}`;
}

export function toKolkataDisplay(isoUtc) {
  if (!isoUtc) return '';
  try {
    return new Intl.DateTimeFormat('en-IN', {
      timeZone: 'Asia/Kolkata',
      dateStyle: 'medium',
      timeStyle: 'short',
    }).format(new Date(isoUtc));
  } catch {
    return isoUtc;
  }
}

export function istInputToUtcIso(istDateTimeLocal) {
  // Input format: YYYY-MM-DDTHH:mm (interpreted as Asia/Kolkata +05:30)
  const m = String(istDateTimeLocal || '').trim().match(/^(\d{4})-(\d{2})-(\d{2})T(\d{2}):(\d{2})(?::(\d{2}))?$/);
  if (!m) throw new Error('Invalid date/time format. Use YYYY-MM-DDTHH:mm.');
  const [, y, mo, d, h, mi, s = '00'] = m;
  const utcMs = Date.UTC(Number(y), Number(mo) - 1, Number(d), Number(h), Number(mi), Number(s)) - 330 * 60 * 1000;
  return new Date(utcMs).toISOString();
}
