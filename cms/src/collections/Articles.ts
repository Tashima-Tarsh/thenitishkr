import type { CollectionConfig } from 'payload'

export const Articles: CollectionConfig = {
  slug: 'articles',
  admin: {
    useAsTitle: 'title',
    defaultColumns: ['title', 'articleType', 'language', '_status', 'publishedAt'],
    group: 'Newsroom',
    preview: (doc) => (doc?.id ? `/preview/${doc.id}` : null),
  },
  versions: {
    drafts: {
      autosave: true,
      schedulePublish: true,
    },
  },
  access: {
    read: ({ req }) => {
      if (req.user) return true
      return { _status: { equals: 'published' } }
    },
  },
  hooks: {
    beforeChange: [
      ({ data }) => {
        if (!data) return data
        const meta = (data.meta && typeof data.meta === 'object' ? { ...data.meta } : {}) as Record<string, unknown>
        if (!meta.title && data.title) {
          meta.title = `${data.title} | THENITISHKR`
        }
        if (!meta.description && data.excerpt) {
          meta.description = data.excerpt
        }
        if (!meta.image && data.coverImage) {
          meta.image = data.coverImage
        }
        return { ...data, meta }
      },
    ],
    afterChange: [
      async ({ doc, previousDoc }) => {
        if (doc._status === 'published' && previousDoc?._status !== 'published') {
          const url = `https://thenitishkr.in/news/${doc.slug}/`
          // 1. Instant IndexNow ping
          try {
            await fetch('https://api.indexnow.org/indexnow', {
              method: 'POST',
              headers: { 'Content-Type': 'application/json' },
              body: JSON.stringify({
                host: 'thenitishkr.in',
                key: 'e927842198f34a79921fdd3bf7239093',
                keyLocation: 'https://thenitishkr.in/e927842198f34a79921fdd3bf7239093.txt',
                urlList: [url],
              }),
            })
          } catch {
            // Non-blocking
          }

          // 2. Trigger static site + news-sitemap.xml + sitemap.xml + feed.xml rebuild
          const ghToken = process.env.NEWSROOM_GITHUB_TOKEN
          if (ghToken) {
            try {
              await fetch(
                'https://api.github.com/repos/Tashima-Tarsh/thenitishkr/actions/workflows/production.yml/dispatches',
                {
                  method: 'POST',
                  headers: {
                    Authorization: `Bearer ${ghToken}`,
                    Accept: 'application/vnd.github+json',
                    'X-GitHub-Api-Version': '2022-11-28',
                    'User-Agent': 'THENITISHKR-Payload-CMS',
                  },
                  body: JSON.stringify({ ref: 'main' }),
                },
              )
            } catch {
              // Non-blocking
            }
          }

          // 3. Tick-mark controlled Substack / X / LinkedIn automation webhooks
          const targets: Array<{ enabled: boolean; envKey: string; channel: string }> = [
            { enabled: Boolean(doc.publishToSubstack), envKey: 'SUBSTACK_WEBHOOK_URL', channel: 'substack' },
            { enabled: Boolean(doc.publishToX), envKey: 'X_WEBHOOK_URL', channel: 'x' },
            { enabled: Boolean(doc.publishToLinkedIn), envKey: 'LINKEDIN_WEBHOOK_URL', channel: 'linkedin' },
          ]
          for (const target of targets) {
            if (!target.enabled) continue
            const hookUrl = process.env[target.envKey]
            if (!hookUrl) continue
            try {
              await fetch(hookUrl, {
                method: 'POST',
                headers: { 'Content-Type': 'application/json' },
                body: JSON.stringify({
                  channel: target.channel,
                  title: doc.title,
                  slug: doc.slug,
                  url,
                  excerpt: doc.excerpt,
                  quickAnswer: doc.quickAnswer,
                  takeaways: doc.takeaways || [],
                  publishedAt: doc.publishedAt || doc.updatedAt,
                }),
              })
            } catch {
              // Non-blocking
            }
          }
        }
      },
    ],
  },
  fields: [
    { name: 'title', type: 'text', required: true },
    {
      name: 'slug',
      type: 'text',
      required: true,
      unique: true,
      admin: { position: 'sidebar' },
    },
    {
      name: 'articleType',
      type: 'select',
      defaultValue: 'NewsArticle',
      options: [
        { label: 'News / Investigation (NewsArticle)', value: 'NewsArticle' },
        { label: 'Analysis (AnalysisNewsArticle)', value: 'AnalysisNewsArticle' },
        { label: 'Opinion (OpinionNewsArticle)', value: 'OpinionNewsArticle' },
      ],
      admin: { position: 'sidebar' },
    },
    {
      name: 'language',
      type: 'select',
      defaultValue: 'en-IN',
      options: [
        { label: 'English (India)', value: 'en-IN' },
        { label: 'Hindi (India)', value: 'hi-IN' },
      ],
      admin: { position: 'sidebar' },
    },
    {
      name: 'category',
      type: 'relationship',
      relationTo: 'categories',
      admin: { position: 'sidebar' },
    },
    {
      name: 'author',
      type: 'relationship',
      relationTo: 'authors',
      admin: { position: 'sidebar' },
    },
    {
      name: 'publishedAt',
      type: 'date',
      admin: {
        position: 'sidebar',
        date: { pickerAppearance: 'dayAndTime' },
      },
    },
    { name: 'excerpt', type: 'textarea', required: true },
    { name: 'coverImage', type: 'upload', relationTo: 'media' },
    { name: 'content', type: 'richText', required: true },
    {
      name: 'editorialTools',
      type: 'ui',
      admin: {
        components: {
          Field: '/components/EditorialAssistant#EditorialAssistant',
        },
      },
    },
    {
      type: 'collapsible',
      label: 'AEO / GEO Optimization (Quick Answer, Takeaways & FAQs)',
      fields: [
        {
          name: 'quickAnswer',
          type: 'textarea',
          label: 'Direct Quick Answer (40-60 words)',
        },
        {
          name: 'takeaways',
          type: 'array',
          fields: [{ name: 'point', type: 'text', required: true }],
        },
        {
          name: 'faqs',
          type: 'array',
          label: 'FAQPage Schema Q&As',
          fields: [
            { name: 'question', type: 'text', required: true },
            { name: 'answer', type: 'textarea', required: true },
          ],
        },
      ],
    },
    {
      name: 'sources',
      type: 'array',
      label: 'Primary Evidence Sources',
      fields: [
        { name: 'title', type: 'text', required: true },
        { name: 'url', type: 'text', required: true },
        { name: 'organization', type: 'text' },
      ],
    },
  ],
}
