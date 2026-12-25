import React from 'react'
import { headers as getHeaders } from 'next/headers'
import { getPayload } from 'payload'
import config from '@payload-config'
import { StudioClient } from './StudioClient'

export const dynamic = 'force-dynamic'

export default async function StudioPage() {
  const hdrs = await getHeaders()
  const payload = await getPayload({ config })
  const { user } = await payload.auth({ headers: hdrs })

  if (!user) {
    return (
      <div style={{ maxWidth: 540, margin: '80px auto', padding: 24, fontFamily: 'system-ui, sans-serif' }}>
        <h2>Sign In Required</h2>
        <p>Please sign in via Clerk at the CMS Studio first.</p>
        <a href="/admin" style={{ color: '#1d4ed8', fontWeight: 600 }}>
          Go to Studio Sign-In →
        </a>
      </div>
    )
  }

  return <StudioClient />
}
