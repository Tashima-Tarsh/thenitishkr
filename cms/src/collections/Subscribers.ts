import type { CollectionConfig } from 'payload'

export const Subscribers: CollectionConfig = {
  slug: 'subscribers',
  admin: {
    useAsTitle: 'email',
    defaultColumns: ['email', 'name', 'status', 'segment'],
    group: 'Audience',
  },
  access: {
    read: ({ req }) => Boolean(req.user),
    create: () => true,
    update: ({ req }) => Boolean(req.user),
    delete: ({ req }) => Boolean(req.user),
  },
  fields: [
    { name: 'email', type: 'email', required: true, unique: true },
    { name: 'name', type: 'text' },
    {
      name: 'status',
      type: 'select',
      defaultValue: 'subscribed',
      options: [
        { label: 'Subscribed', value: 'subscribed' },
        { label: 'Unsubscribed', value: 'unsubscribed' },
      ],
    },
    {
      name: 'segment',
      type: 'select',
      defaultValue: 'general',
      options: [
        { label: 'All Subscribers', value: 'general' },
        { label: 'Investigations', value: 'investigations' },
        { label: 'Hindi Edition', value: 'hindi' },
        { label: 'VIP / Press', value: 'vip' },
      ],
    },
  ],
}
