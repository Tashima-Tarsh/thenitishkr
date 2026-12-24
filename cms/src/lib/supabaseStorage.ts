import { cloudStoragePlugin } from '@payloadcms/plugin-cloud-storage'
import type { Adapter } from '@payloadcms/plugin-cloud-storage/types'
import { getStorageFilePath } from '@payloadcms/plugin-cloud-storage/utilities'
import type { Config, Plugin } from 'payload'

function encodeStoragePath(p: string): string {
  return p
    .split('/')
    .map((seg) => encodeURIComponent(seg))
    .join('/')
}

function createSupabaseAdapter(opts: { url: string; key: string; bucket: string }): Adapter {
  const base = opts.url.replace(/\/$/, '')

  return ({ collection, prefix = '' }) => ({
    name: 'supabase',
    generateURL: ({ filename, prefix: docPrefix }) => {
      const joined = [docPrefix || prefix, filename].filter(Boolean).join('/')
      return `${base}/storage/v1/object/public/${opts.bucket}/${encodeStoragePath(joined)}`
    },
    handleUpload: async ({ file, storageFilePath }) => {
      const buf = Buffer.isBuffer(file.buffer) ? file.buffer : Buffer.from(file.buffer)
      const res = await fetch(`${base}/storage/v1/object/${opts.bucket}/${encodeStoragePath(storageFilePath)}`, {
        method: 'POST',
        headers: {
          Authorization: `Bearer ${opts.key}`,
          apikey: opts.key,
          'Content-Type': file.mimeType || 'application/octet-stream',
          'x-upsert': 'true',
        },
        body: new Uint8Array(buf),
      })
      if (!res.ok) {
        const msg = await res.text().catch(() => res.statusText)
        throw new Error(`Supabase Storage upload failed (${res.status}): ${msg}`)
      }
    },
    handleDelete: async ({ storageFilePath }) => {
      await fetch(`${base}/storage/v1/object/${opts.bucket}/${encodeStoragePath(storageFilePath)}`, {
        method: 'DELETE',
        headers: {
          Authorization: `Bearer ${opts.key}`,
          apikey: opts.key,
        },
      }).catch(() => {})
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
      const upstream = await fetch(`${base}/storage/v1/object/public/${opts.bucket}/${encodeStoragePath(filePath)}`)
      if (!upstream.ok) {
        return new Response(null, { status: upstream.status, statusText: upstream.statusText })
      }
      const headers = new Headers(incomingHeaders)
      const ct = upstream.headers.get('content-type')
      if (ct) headers.set('Content-Type', ct)
      headers.set('Cache-Control', 'public, max-age=31536000, immutable')
      return new Response(upstream.body, { status: 200, headers })
    },
  })
}

export function supabaseStorage(opts: {
  url: string
  key: string
  bucket?: string
  collections: Record<string, true>
}): Plugin {
  return (incomingConfig: Config) => {
    const adapter = createSupabaseAdapter({
      url: opts.url,
      key: opts.key,
      bucket: opts.bucket || 'media',
    })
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

    return cloudStoragePlugin({
      collections: collectionsWithAdapter,
    })(config)
  }
}
