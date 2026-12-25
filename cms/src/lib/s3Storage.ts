import { cloudStoragePlugin } from '@payloadcms/plugin-cloud-storage'
import type { Adapter } from '@payloadcms/plugin-cloud-storage/types'
import { getStorageFilePath } from '@payloadcms/plugin-cloud-storage/utilities'
import type { Config, Plugin } from 'payload'
import { getAwsCredentials } from './awsCreds'

const enc = new TextEncoder()

function toHex(buf: ArrayBuffer | Uint8Array): string {
  const bytes = buf instanceof Uint8Array ? buf : new Uint8Array(buf)
  return Array.from(bytes, (b) => b.toString(16).padStart(2, '0')).join('')
}

async function sha256Hex(data: Uint8Array | string): Promise<string> {
  const bytes = typeof data === 'string' ? enc.encode(data) : data
  const copy = new Uint8Array(bytes.byteLength)
  copy.set(bytes)
  return toHex(await crypto.subtle.digest('SHA-256', copy.buffer))
}

async function hmac(key: Uint8Array | ArrayBuffer, data: string): Promise<ArrayBuffer> {
  const raw = key instanceof Uint8Array ? new Uint8Array(key).buffer : key
  const cryptoKey = await crypto.subtle.importKey('raw', raw, { name: 'HMAC', hash: 'SHA-256' }, false, ['sign'])
  return crypto.subtle.sign('HMAC', cryptoKey, enc.encode(data))
}

function encodeS3Key(key: string): string {
  return key
    .split('/')
    .map((s) => encodeURIComponent(s))
    .join('/')
}

async function signS3(opts: {
  method: 'PUT' | 'DELETE'
  host: string
  path: string
  region: string
  contentType?: string
  payload: Uint8Array
}): Promise<Record<string, string>> {
  const creds = await getAwsCredentials()
  if (!creds) throw new Error('AWS credentials unavailable for S3 upload')

  const amzDate = new Date().toISOString().replace(/[:-]|\.\d{3}/g, '')
  const dateStamp = amzDate.slice(0, 8)
  const payloadHash = await sha256Hex(opts.payload)

  const headerPairs: Array<[string, string]> = [
    ['host', opts.host],
    ['x-amz-content-sha256', payloadHash],
    ['x-amz-date', amzDate],
  ]
  if (opts.contentType) headerPairs.push(['content-type', opts.contentType])
  if (creds.sessionToken) headerPairs.push(['x-amz-security-token', creds.sessionToken])
  headerPairs.sort((a, b) => a[0].localeCompare(b[0]))

  const canonicalHeaders = headerPairs.map(([k, v]) => `${k}:${v}\n`).join('')
  const signedHeaders = headerPairs.map(([k]) => k).join(';')
  const canonicalRequest = [opts.method, opts.path, '', canonicalHeaders, signedHeaders, payloadHash].join('\n')

  const scope = `${dateStamp}/${opts.region}/s3/aws4_request`
  const stringToSign = ['AWS4-HMAC-SHA256', amzDate, scope, await sha256Hex(canonicalRequest)].join('\n')

  const kDate = await hmac(enc.encode(`AWS4${creds.secretAccessKey}`), dateStamp)
  const kRegion = await hmac(kDate, opts.region)
  const kService = await hmac(kRegion, 's3')
  const kSigning = await hmac(kService, 'aws4_request')
  const signature = toHex(await hmac(kSigning, stringToSign))

  const headers: Record<string, string> = {
    'x-amz-date': amzDate,
    'x-amz-content-sha256': payloadHash,
    Authorization: `AWS4-HMAC-SHA256 Credential=${creds.accessKeyId}/${scope}, SignedHeaders=${signedHeaders}, Signature=${signature}`,
  }
  if (opts.contentType) headers['Content-Type'] = opts.contentType
  if (creds.sessionToken) headers['x-amz-security-token'] = creds.sessionToken
  return headers
}

function createS3Adapter(opts: { bucket: string; region: string }): Adapter {
  const host = `${opts.bucket}.s3.${opts.region}.amazonaws.com`

  return ({ collection, prefix = '' }) => ({
    name: 's3',
    generateURL: ({ filename, prefix: docPrefix }) => {
      const joined = [docPrefix || prefix, filename].filter(Boolean).join('/')
      return `https://${host}/${encodeS3Key(joined)}`
    },
    handleUpload: async ({ file, storageFilePath }) => {
      const buf = Buffer.isBuffer(file.buffer) ? file.buffer : Buffer.from(file.buffer)
      const body = new Uint8Array(buf)
      const path = `/${encodeS3Key(storageFilePath)}`
      const contentType = file.mimeType || 'application/octet-stream'
      const headers = await signS3({ method: 'PUT', host, path, region: opts.region, contentType, payload: body })

      const res = await fetch(`https://${host}${path}`, { method: 'PUT', headers, body })
      if (!res.ok) {
        const msg = await res.text().catch(() => res.statusText)
        throw new Error(`Amazon S3 upload failed (${res.status}): ${msg}`)
      }
    },
    handleDelete: async ({ storageFilePath }) => {
      const path = `/${encodeS3Key(storageFilePath)}`
      const headers = await signS3({ method: 'DELETE', host, path, region: opts.region, payload: new Uint8Array(0) })
      await fetch(`https://${host}${path}`, { method: 'DELETE', headers }).catch(() => {})
    },
    staticHandler: async (req, { doc, headers: incomingHeaders, params: { clientUploadContext, filename } }) => {
      const filePath = await getStorageFilePath({
        clientUploadContext,
        collection,
        collectionPrefix: prefix,
        doc,
        filename,
        req,
      })
      const upstream = await fetch(`https://${host}/${encodeS3Key(filePath)}`)
      if (!upstream.ok) return new Response(null, { status: upstream.status })
      const headers = new Headers(incomingHeaders)
      const ct = upstream.headers.get('content-type')
      if (ct) headers.set('Content-Type', ct)
      headers.set('Cache-Control', 'public, max-age=31536000, immutable')
      return new Response(upstream.body, { status: 200, headers })
    },
  })
}

export function s3Storage(opts: { bucket: string; region: string; collections: Record<string, true> }): Plugin {
  return (incomingConfig: Config) => {
    const adapter = createS3Adapter({ bucket: opts.bucket, region: opts.region })
    const collectionsWithAdapter = Object.entries(opts.collections).reduce<Record<string, { adapter: Adapter }>>(
      (acc, [slug]) => {
        acc[slug] = { adapter }
        return acc
      },
      {},
    )
    const config: Config = {
      ...incomingConfig,
      collections: (incomingConfig.collections || []).map((collection) => {
        if (!collectionsWithAdapter[collection.slug]) return collection
        return {
          ...collection,
          upload: {
            ...(typeof collection.upload === 'object' ? collection.upload : {}),
            disableLocalStorage: true,
          },
        }
      }),
    }
    return cloudStoragePlugin({ collections: collectionsWithAdapter })(config)
  }
}
