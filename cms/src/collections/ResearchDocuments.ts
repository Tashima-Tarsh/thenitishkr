import type { CollectionConfig } from 'payload'

export const ResearchDocuments: CollectionConfig = {
  slug: 'research-documents',
  admin: {
    useAsTitle: 'title',
    group: 'Evidence & Media',
  },
  access: {
    read: ({ req }) => Boolean(req.user),
  },
  fields: [
    { name: 'title', type: 'text', required: true },
    {
      name: 'visibility',
      type: 'select',
      defaultValue: 'private',
      options: [
        { label: 'Private (Editorial Only)', value: 'private' },
        { label: 'Public Exhibit', value: 'public' },
      ],
    },
    { name: 'sourceUrl', type: 'text', label: 'Primary Source URL' },
    { name: 'sha256', type: 'text', label: 'SHA-256 Digest' },
    { name: 'file', type: 'upload', relationTo: 'media' },
    { name: 'notes', type: 'textarea' },
  ],
}
