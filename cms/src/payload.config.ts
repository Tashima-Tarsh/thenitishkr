import fs from 'fs'
import path from 'path'
import { sqliteD1Adapter } from '@payloadcms/db-d1-sqlite'
import { postgresAdapter } from '@payloadcms/db-postgres'
import { lexicalEditor } from '@payloadcms/richtext-lexical'
import { seoPlugin } from '@payloadcms/plugin-seo'
import { redirectsPlugin } from '@payloadcms/plugin-redirects'
import { searchPlugin } from '@payloadcms/plugin-search'
import { buildConfig, type Plugin } from 'payload'
import { fileURLToPath } from 'url'
import { CloudflareContext, getCloudflareContext } from '@opennextjs/cloudflare'
import { GetPlatformProxyOptions } from 'wrangler'
import { r2Storage } from '@payloadcms/storage-r2'
import { d1Storage } from './lib/d1Storage'
import { supabaseStorage } from './lib/supabaseStorage'
import { s3Storage } from './lib/s3Storage'

import { Users } from './collections/Users'
import { Media } from './collections/Media'
import { Articles } from './collections/Articles'
import { Categories } from './collections/Categories'
import { Authors } from './collections/Authors'
import { ResearchDocuments } from './collections/ResearchDocuments'
import { Newsletters } from './collections/Newsletters'
import { Subscribers } from './collections/Subscribers'
import { ContentPresets } from './collections/ContentPresets'
import { AuditLogs } from './collections/AuditLogs'

const filename = fileURLToPath(import.meta.url)
const dirname = path.dirname(filename)
const realpath = (value: string) => {
  try {
    return fs.existsSync(value) ? fs.realpathSync(value) : undefined
  } catch {
    return undefined
  }
}

const isCLI = process.argv.some((value) => {
  const resolved = realpath(value)
  if (!resolved) return false
  return (
    resolved.endsWith(path.join('payload', 'bin.js')) ||
    resolved.endsWith(path.join('next', 'dist', 'bin', 'next'))
  )
})
const isProduction = process.env.NODE_ENV === 'production'

const createLog =
  (level: string, fn: typeof console.log) => (objOrMsg: object | string, msg?: string) => {
    if (typeof objOrMsg === 'string') {
      fn(JSON.stringify({ level, msg: objOrMsg }))
    } else {
      fn(JSON.stringify({ level, ...objOrMsg, msg: msg ?? (objOrMsg as { msg?: string }).msg }))
    }
  }

const cloudflareLogger = {
  level: process.env.PAYLOAD_LOG_LEVEL || 'info',
  trace: createLog('trace', console.debug),
  debug: createLog('debug', console.debug),
  info: createLog('info', console.log),
  warn: createLog('warn', console.warn),
  error: createLog('error', console.error),
  fatal: createLog('fatal', console.error),
  silent: () => {},
} as any

const usePostgres = Boolean(process.env.DATABASE_URI)
const cloudflare = usePostgres
  ? ({ env: {} } as unknown as CloudflareContext)
  : isCLI || !isProduction
    ? await getCloudflareContextFromWrangler()
    : await getCloudflareContext({ async: true })

const plugins: Plugin[] = [
  seoPlugin({
    collections: ['articles'],
    uploadsCollection: 'media',
    generateTitle: ({ doc }) => `${(doc as any)?.title || 'Article'} | THENITISHKR`,
    generateDescription: ({ doc }) => (doc as any)?.excerpt || '',
    generateURL: ({ doc }) => `https://thenitishkr.in/news/${(doc as any)?.slug || ''}/`,
  }),
  redirectsPlugin({
    collections: ['articles'],
  }),
  searchPlugin({
    collections: ['articles'],
  }),
]

const s3Bucket = process.env.S3_BUCKET || (cloudflare.env as any)?.S3_BUCKET
const s3Region = process.env.S3_REGION || (cloudflare.env as any)?.S3_REGION || 'ap-south-1'
const supabaseUrl = process.env.SUPABASE_URL || (cloudflare.env as any)?.SUPABASE_URL
const supabaseKey = process.env.SUPABASE_STORAGE_KEY || (cloudflare.env as any)?.SUPABASE_STORAGE_KEY

if (s3Bucket) {
  plugins.push(
    s3Storage({
      bucket: s3Bucket,
      region: s3Region,
      collections: { media: true },
    }),
  )
} else if ((cloudflare.env as any)?.R2) {
  plugins.push(
    r2Storage({
      bucket: (cloudflare.env as any).R2,
      collections: { media: true },
    }),
  )
} else if (supabaseUrl && supabaseKey) {
  plugins.push(
    supabaseStorage({
      url: supabaseUrl,
      key: supabaseKey,
      bucket: 'media',
      collections: { media: true },
    }),
  )
} else if (cloudflare.env?.D1) {
  plugins.push(
    d1Storage({
      db: cloudflare.env.D1,
      collections: { media: true },
    }),
  )
}

export default buildConfig({
  admin: {
    components: {
      beforeLogin: ['/components/ClerkSignIn#ClerkSignIn'],
      beforeDashboard: ['/components/StudioBanner#StudioBanner'],
      providers: ['/components/ClerkSessionProvider#ClerkSessionProvider'],
    },
    meta: { titleSuffix: ' — THENITISHKR Studio' },
    user: Users.slug,
    importMap: {
      baseDir: path.resolve(dirname),
    },
  },
  collections: [Articles, Newsletters, ContentPresets, Subscribers, Categories, Authors, Media, ResearchDocuments, AuditLogs, Users],
  editor: lexicalEditor(),
  secret: process.env.PAYLOAD_SECRET || (cloudflare.env as any)?.PAYLOAD_SECRET || '',
  typescript: {
    outputFile: path.resolve(dirname, 'payload-types.ts'),
  },
  db: usePostgres
    ? postgresAdapter({
        pool: { connectionString: process.env.DATABASE_URI },
        push: true,
      })
    : sqliteD1Adapter({
        binding: cloudflare.env.D1,
      }),
  logger: isProduction ? cloudflareLogger : undefined,
  plugins,
})

function getCloudflareContextFromWrangler(): Promise<CloudflareContext> {
  return import(/* webpackIgnore: true */ `${'__wrangler'.replaceAll('_', '')}`).then(
    ({ getPlatformProxy }) =>
      getPlatformProxy({
        environment: process.env.CLOUDFLARE_ENV,
        remoteBindings: isProduction,
      } satisfies GetPlatformProxyOptions),
  )
}
