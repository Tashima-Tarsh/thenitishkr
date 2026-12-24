import type { AuthStrategy } from 'payload'

function b64UrlToUint8(str: string): Uint8Array {
  const pad = str.length % 4 === 0 ? '' : '='.repeat(4 - (str.length % 4))
  const b64 = (str + pad).replace(/-/g, '+').replace(/_/g, '/')
  const bin = atob(b64)
  const out = new Uint8Array(bin.length)
  for (let i = 0; i < bin.length; i++) out[i] = bin.charCodeAt(i)
  return out
}

function parseCookie(header: string, name: string): string | null {
  for (const part of header.split(';')) {
    const idx = part.indexOf('=')
    if (idx === -1) continue
    if (part.slice(0, idx).trim() === name) {
      return decodeURIComponent(part.slice(idx + 1).trim())
    }
  }
  return null
}

async function verifyClerkJwt(token: string, fapi: string): Promise<{ email?: string; sub?: string } | null> {
  const parts = token.split('.')
  if (parts.length !== 3) return null
  try {
    const header = JSON.parse(new TextDecoder().decode(b64UrlToUint8(parts[0])))
    const payload = JSON.parse(new TextDecoder().decode(b64UrlToUint8(parts[1])))
    if (header.alg !== 'RS256' || !header.kid) return null
    const now = Math.floor(Date.now() / 1000)
    if (typeof payload.exp === 'number' && payload.exp < now) return null
    if (typeof payload.nbf === 'number' && payload.nbf > now + 30) return null
    if (payload.iss && !String(payload.iss).includes(fapi)) return null

    const jwksRes = await fetch(`https://${fapi}/.well-known/jwks.json`)
    if (!jwksRes.ok) return null
    const { keys } = (await jwksRes.json()) as { keys?: Array<JsonWebKey & { kid?: string }> }
    const jwk = keys?.find((k) => k.kid === header.kid)
    if (!jwk) return null

    const key = await crypto.subtle.importKey(
      'jwk',
      jwk,
      { name: 'RSASSA-PKCS1-v1_5', hash: 'SHA-256' },
      false,
      ['verify'],
    )
    const data = new TextEncoder().encode(`${parts[0]}.${parts[1]}`)
    const sig = b64UrlToUint8(parts[2])
    const ok = await crypto.subtle.verify(
      'RSASSA-PKCS1-v1_5',
      key,
      sig.buffer.slice(sig.byteOffset, sig.byteOffset + sig.byteLength) as ArrayBuffer,
      data,
    )
    if (!ok) return null
    return { email: payload.email || payload.primary_email, sub: payload.sub }
  } catch {
    return null
  }
}

export const clerkAuthStrategy: AuthStrategy = {
  name: 'clerk',
  authenticate: async ({ payload, headers }) => {
    const fapi = process.env.CLERK_FRONTEND_API || 'clerk.auth.thenitishkr.in'
    const authHeader = headers.get('authorization') || ''
    const bearer = authHeader.startsWith('Bearer ') ? authHeader.slice(7).trim() : null
    const cookieToken = parseCookie(headers.get('cookie') || '', '__session')
    const token = bearer || cookieToken
    if (!token) return { user: null }

    const verified = await verifyClerkJwt(token, fapi)
    if (!verified?.email) return { user: null }

    const allowed = (process.env.NEWSROOM_ALLOWED_EMAIL || '')
      .split(',')
      .map((s) => s.trim().toLowerCase())
      .filter(Boolean)
    if (allowed.length > 0 && !allowed.includes(verified.email.toLowerCase())) {
      return { user: null }
    }

    const existing = await payload.find({
      collection: 'users',
      where: { email: { equals: verified.email.toLowerCase() } },
      limit: 1,
    })

    if (existing.docs[0]) {
      return { user: { ...existing.docs[0], collection: 'users' } }
    }

    const created = await payload.create({
      collection: 'users',
      data: {
        email: verified.email.toLowerCase(),
        password: crypto.randomUUID() + crypto.randomUUID(),
      },
    })
    return { user: { ...created, collection: 'users' } }
  },
}
