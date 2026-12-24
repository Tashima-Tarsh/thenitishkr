'use client'
import React, { useEffect, useRef, useState } from 'react'

declare global {
  interface Window {
    Clerk?: {
      load: () => Promise<void>
      user?: { primaryEmailAddress?: { emailAddress?: string } } | null
      session?: { getToken: (opts?: { skipCache?: boolean }) => Promise<string | null> } | null
      mountSignIn: (el: HTMLDivElement, opts?: Record<string, unknown>) => void
      signOut: () => Promise<void>
    }
  }
}

export const ClerkSignIn: React.FC = () => {
  const mountRef = useRef<HTMLDivElement>(null)
  const [status, setStatus] = useState('Loading Clerk sign-in…')

  useEffect(() => {
    const pk = 'pk_live_Y2xlcmsuYXV0aC50aGVuaXRpc2hrci5pbiQ'
    const fapi = 'clerk.auth.thenitishkr.in'
    let cancelled = false

    const init = async () => {
      if (!window.Clerk) {
        await new Promise<void>((resolve, reject) => {
          const s = document.createElement('script')
          s.src = `https://${fapi}/npm/@clerk/clerk-js@5/dist/clerk.browser.js`
          s.async = true
          s.crossOrigin = 'anonymous'
          s.dataset.clerkPublishableKey = pk
          s.onload = () => resolve()
          s.onerror = () => reject(new Error('Failed to load Clerk script'))
          document.head.appendChild(s)
        })
      }
      if (cancelled || !window.Clerk) return
      await window.Clerk.load()
      if (cancelled) return

      if (window.Clerk.user) {
        const email = window.Clerk.user.primaryEmailAddress?.emailAddress || ''
        if (email.toLowerCase() !== 'nitish@thenitishkr.in') {
          setStatus(`Signed in as ${email}, which is not authorized. Sign in with nitish@thenitishkr.in.`)
          await window.Clerk.signOut()
        } else {
          setStatus('Authenticated via Clerk. Opening studio…')
          window.location.href = '/admin'
          return
        }
      }

      if (mountRef.current) {
        setStatus('')
        window.Clerk.mountSignIn(mountRef.current, {
          forceRedirectUrl: '/admin',
        })
      }
    }

    init().catch((err) => {
      if (!cancelled) setStatus(err?.message || 'Unable to load Clerk.')
    })

    return () => {
      cancelled = true
    }
  }, [])

  return (
    <div style={{ display: 'flex', flexDirection: 'column', alignItems: 'center', gap: 12, padding: '12px 0' }}>
      {status ? <p style={{ fontSize: 13, color: '#64748b', margin: 0 }}>{status}</p> : null}
      <div ref={mountRef} />
    </div>
  )
}
