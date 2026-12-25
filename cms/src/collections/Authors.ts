import type { CollectionConfig } from 'payload'

export const Authors: CollectionConfig = {
  slug: 'authors',
  admin: {
    useAsTitle: 'name',
    group: 'Editorial Taxonomy',
  },
  access: {
    read: () => true,
  },
  fields: [
    { name: 'name', type: 'text', required: true },
    { name: 'slug', type: 'text', required: true, unique: true },
    { name: 'role', type: 'text', defaultValue: 'Cybersecurity & AI Researcher | Digital Governance Auditor' },
    { name: 'orcid', type: 'text', label: 'ORCID URL' },
    { name: 'wikidataUrl', type: 'text', label: 'Wikidata URL' },
    { name: 'avatar', type: 'upload', relationTo: 'media' },
    { name: 'bio', type: 'textarea' },
  ],
}
