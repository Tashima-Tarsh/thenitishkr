import type { CollectionConfig } from 'payload'

export const ContentPresets: CollectionConfig = {
  slug: 'content-presets',
  admin: {
    useAsTitle: 'name',
    group: 'Newsroom',
  },
  access: {
    read: ({ req }) => Boolean(req.user),
    create: ({ req }) => Boolean(req.user),
    update: ({ req }) => Boolean(req.user),
    delete: ({ req }) => Boolean(req.user),
  },
  fields: [
    { name: 'name', type: 'text', required: true },
    {
      name: 'articleType',
      type: 'select',
      defaultValue: 'NewsArticle',
      options: [
        { label: 'News / Investigation', value: 'NewsArticle' },
        { label: 'Analysis', value: 'AnalysisNewsArticle' },
        { label: 'Opinion', value: 'OpinionNewsArticle' },
      ],
    },
    {
      name: 'language',
      type: 'select',
      defaultValue: 'en-IN',
      options: [
        { label: 'English (India)', value: 'en-IN' },
        { label: 'Hindi (India)', value: 'hi-IN' },
      ],
    },
    { name: 'structureNotes', type: 'textarea' },
  ],
}
