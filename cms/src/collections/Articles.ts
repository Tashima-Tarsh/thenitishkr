import type { CollectionConfig } from 'payload'

export const Articles: CollectionConfig = {
  slug: 'articles',
  admin: {
    useAsTitle: 'title',
    defaultColumns: ['title', 'articleType', 'language', '_status', 'publishedAt'],
    group: 'Newsroom',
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
    afterChange: [
      async ({ doc, previousDoc }) => {
        if (doc._status === 'published' && previousDoc?._status !== 'published') {
          const url = `https://thenitishkr.in/news/${doc.slug}/`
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
            // Non-blocking IndexNow ping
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
