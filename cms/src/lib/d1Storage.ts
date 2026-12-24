import { cloudStoragePlugin } from '@payloadcms/plugin-cloud-storage'
import type { Adapter } from '@payloadcms/plugin-cloud-storage/types'
import { getStorageFilePath } from '@payloadcms/plugin-cloud-storage/utilities'
import type { Config, Plugin } from 'payload'

const CHUNK_SIZE = 512 * 1024 // 512 KB binary (~683 KB base64, safely under D1 1 MB row limit)

let schemaReady = false

async function ensureMediaBlobsTable(db: D1Database): Promise<void> {
  if (schemaReady) return
  await db
    .prepare(
      'CREATE TABLE IF NOT EXISTS _media_blobs (key TEXT NOT NULL, chunk_index INTEGER NOT NULL, mime_type TEXT NOT NULL, data TEXT NOT NULL, PRIMARY KEY (key, chunk_index))',
    )
    .run()
  schemaReady = true
}

function createD1Adapter(db: D1Database): Adapter {
  return ({ collection, prefix = '' }) => ({
    name: 'd1',
    handleUpload: async ({ file, storageFilePath }) => {
      await ensureMediaBlobsTable(db)
      const buf = Buffer.isBuffer(file.buffer) ? file.buffer : Buffer.from(file.buffer)
      const mimeType = file.mimeType || 'application/octet-stream'

      await db.prepare('DELETE FROM _media_blobs WHERE key = ?').bind(storageFilePath).run()

      const totalChunks = Math.max(1, Math.ceil(buf.length / CHUNK_SIZE))
      const statements: D1PreparedStatement[] = []
      for (let i = 0; i < totalChunks; i++) {
        const slice = buf.subarray(i * CHUNK_SIZE, (i + 1) * CHUNK_SIZE)
        statements.push(
          db
            .prepare('INSERT INTO _media_blobs (key, chunk_index, mime_type, data) VALUES (?, ?, ?, ?)')
            .bind(storageFilePath, i, mimeType, slice.toString('base64')),
        )
      }
      await db.batch(statements)
    },
    handleDelete: async ({ storageFilePath }) => {
      await ensureMediaBlobsTable(db)
      await db.prepare('DELETE FROM _media_blobs WHERE key = ?').bind(storageFilePath).run()
    },
    staticHandler: async (req, { doc, headers: incomingHeaders, params: { clientUploadContext, filename } }) => {
      try {
        await ensureMediaBlobsTable(db)
        const filePath = await getStorageFilePath({
          clientUploadContext,
          collection,
          collectionPrefix: prefix,
          doc,
          filename,
          req,
        })

        const result = await db
          .prepare('SELECT mime_type, data FROM _media_blobs WHERE key = ? ORDER BY chunk_index ASC')
          .bind(filePath)
          .all<{ mime_type: string; data: string }>()

        const rows = result.results || []
        if (rows.length === 0) {
          return new Response(null, { status: 404, statusText: 'Not Found' })
        }

        const mimeType = rows[0].mime_type || 'application/octet-stream'
        const buffers = rows.map((r) => Buffer.from(r.data, 'base64'))
        const body = Buffer.concat(buffers)

        const headers = new Headers(incomingHeaders)
        headers.set('Content-Type', mimeType)
        headers.set('Content-Length', String(body.length))
        headers.set('Cache-Control', 'public, max-age=31536000, immutable')

        return new Response(body, { status: 200, headers })
      } catch {
        return new Response(null, { status: 500, statusText: 'Internal Server Error' })
      }
    },
  })
}

export function d1Storage(opts: { db: D1Database; collections: Record<string, true> }): Plugin {
  return (incomingConfig: Config) => {
    const adapter = createD1Adapter(opts.db)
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
