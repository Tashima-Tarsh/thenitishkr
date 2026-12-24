import type { CollectionConfig } from 'payload'
import { clerkAuthStrategy } from '../lib/clerkStrategy'

export const Users: CollectionConfig = {
  slug: 'users',
  admin: {
    useAsTitle: 'email',
  },
  auth: {
    strategies: [clerkAuthStrategy],
  },
  fields: [],
}
