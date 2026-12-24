'use client'
import React, { useEffect } from 'react'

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

export const ClerkSessionProvider: React.FC<{ children: React.ReactNode }> = ({ children }) => {
  useEffect(() => {
    const pk = 'pk_live_Y2xlcmsuYXV0aC50aGVuaXRpc2hrci5pbiQ'
    const fapi = 'clerk.auth.thenitishkr.in'
    let cancelled = false
    let timer: ReturnType<typeof setInterval> | undefined

    const ensureClerk = async () => {
      if (!window.Clerk) {
        const existing = document.querySelector('script[data-clerk-publishable-key]') as HTMLScriptElement | null
        if (existing) {
          await new Promise<void>((resolve) => {
            if (window.Clerk) return resolve()
            existing.addEventListener('load', () => resolve(), { once: true })
            setTimeout(resolve, 4000)
          })
        } else {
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
      }
      if (cancelled || !window.Clerk) return
      await window.Clerk.load()
      if (cancelled) return

      const refresh = () => {
        window.Clerk?.session?.getToken({ skipCache: true }).catch(() => {})
      }
      refresh()
      timer = setInterval(refresh, 45_000)
    }

    ensureClerk().catch(() => {})

    return () => {
      cancelled = true
      if (timer) clearInterval(timer)
    }
  }, [])

  return <>{children}</>
}
