'use client'
import React, { useState } from 'react'
import { useAllFormFields } from '@payloadcms/ui'

export const EditorialAssistant: React.FC = () => {
  const [fields] = useAllFormFields()
  const [busy, setBusy] = useState(false)
  const [status, setStatus] = useState('')
  const [kit, setKit] = useState<{
    canonical?: string
    linkedinPost?: string
    linkedinShareUrl?: string
    substackPost?: string
    substackPublishUrl?: string
    aiOutput?: string
  } | null>(null)

  const readArticle = () => ({
    title: String(fields?.title?.value || ''),
    slug: String(fields?.slug?.value || ''),
    excerpt: String(fields?.excerpt?.value || ''),
    quickAnswer: String(fields?.quickAnswer?.value || ''),
    content: fields?.content?.value,
    takeaways: [] as Array<{ point?: string }>,
  })

  const runTool = async (action: 'humanise' | 'translate' | 'distribution', targetLang?: 'en-IN' | 'hi-IN') => {
    setBusy(true)
    setStatus('Running…')
    try {
      const res = await fetch('/api/editorial-tools', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ action, targetLang, article: readArticle() }),
      })
      const data = (await res.json()) as Record<string, unknown>
      if (!res.ok) {
        setStatus(String(data.error || `Error ${res.status}`))
      } else if (action === 'distribution') {
        setKit({
          canonical: String(data.canonical || ''),
          linkedinPost: String(data.linkedinPost || ''),
          linkedinShareUrl: String(data.linkedinShareUrl || ''),
          substackPost: String(data.substackPost || ''),
          substackPublishUrl: String(data.substackPublishUrl || ''),
        })
        setStatus('Substack & LinkedIn distribution kit ready.')
      } else {
        setKit((prev) => ({ ...(prev || {}), aiOutput: String(data.output || '') }))
        setStatus(action === 'translate' ? `Translated (${targetLang}).` : 'Humanised draft ready.')
      }
    } catch (err) {
      setStatus((err as Error).message)
    } finally {
      setBusy(false)
    }
  }

  const copyText = async (text: string, label: string) => {
    await navigator.clipboard.writeText(text)
    setStatus(`Copied ${label} to clipboard.`)
  }

  return (
    <div style={{ border: '1px solid var(--theme-elevation-150)', borderRadius: 8, padding: 16, marginTop: 12 }}>
      <p style={{ margin: '0 0 10px', fontWeight: 700, fontSize: 13 }}>
        Editorial AI &amp; Distribution (Humaniser · Translator · Substack · LinkedIn)
      </p>
      <div style={{ display: 'flex', flexWrap: 'wrap', gap: 8 }}>
        <button type="button" disabled={busy} onClick={() => runTool('distribution')} style={btnStyle}>
          Generate Substack &amp; LinkedIn Kit
        </button>
        <button type="button" disabled={busy} onClick={() => runTool('humanise')} style={btnSecStyle}>
          Humanise Prose
        </button>
        <button type="button" disabled={busy} onClick={() => runTool('translate', 'hi-IN')} style={btnSecStyle}>
          Translate → Hindi
        </button>
        <button type="button" disabled={busy} onClick={() => runTool('translate', 'en-IN')} style={btnSecStyle}>
          Translate → English
        </button>
      </div>
      {status ? <p style={{ margin: '10px 0 0', fontSize: 12, color: 'var(--theme-elevation-600)' }}>{status}</p> : null}

      {kit?.linkedinPost ? (
        <div style={{ marginTop: 12, display: 'grid', gap: 10 }}>
          <div>
            <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: 4 }}>
              <strong style={{ fontSize: 12 }}>LinkedIn Post</strong>
              <div style={{ display: 'flex', gap: 8 }}>
                <button type="button" onClick={() => copyText(kit.linkedinPost!, 'LinkedIn post')} style={btnMiniStyle}>
                  Copy
                </button>
                <a href={kit.linkedinShareUrl} target="_blank" rel="noopener noreferrer" style={btnMiniStyle}>
                  Share on LinkedIn →
                </a>
              </div>
            </div>
            <textarea readOnly rows={5} value={kit.linkedinPost} style={taStyle} />
          </div>

          <div>
            <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: 4 }}>
              <strong style={{ fontSize: 12 }}>Substack Newsletter Draft (Markdown)</strong>
              <div style={{ display: 'flex', gap: 8 }}>
                <button type="button" onClick={() => copyText(kit.substackPost!, 'Substack draft')} style={btnMiniStyle}>
                  Copy
                </button>
                <a href={kit.substackPublishUrl} target="_blank" rel="noopener noreferrer" style={btnMiniStyle}>
                  Open Substack →
                </a>
              </div>
            </div>
            <textarea readOnly rows={6} value={kit.substackPost} style={taStyle} />
          </div>
        </div>
      ) : null}

      {kit?.aiOutput ? (
        <div style={{ marginTop: 12 }}>
          <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: 4 }}>
            <strong style={{ fontSize: 12 }}>AI Output</strong>
            <button type="button" onClick={() => copyText(kit.aiOutput!, 'AI output')} style={btnMiniStyle}>
              Copy
            </button>
          </div>
          <textarea readOnly rows={7} value={kit.aiOutput} style={taStyle} />
        </div>
      ) : null}
    </div>
  )
}

const btnStyle: React.CSSProperties = {
  padding: '8px 12px',
  borderRadius: 6,
  border: '1px solid #181544',
  background: '#181544',
  color: '#fff',
  fontWeight: 600,
  fontSize: 12,
  cursor: 'pointer',
}
const btnSecStyle: React.CSSProperties = {
  padding: '8px 12px',
  borderRadius: 6,
  border: '1px solid var(--theme-elevation-250)',
  background: 'var(--theme-elevation-50)',
  color: 'var(--theme-text)',
  fontWeight: 600,
  fontSize: 12,
  cursor: 'pointer',
}
const btnMiniStyle: React.CSSProperties = {
  padding: '4px 8px',
  borderRadius: 4,
  border: '1px solid var(--theme-elevation-250)',
  background: 'var(--theme-elevation-50)',
  color: 'var(--theme-text)',
  fontSize: 11,
  fontWeight: 600,
  textDecoration: 'none',
  cursor: 'pointer',
}
const taStyle: React.CSSProperties = {
  width: '100%',
  padding: 8,
  borderRadius: 6,
  border: '1px solid var(--theme-elevation-200)',
  background: 'var(--theme-input-bg)',
  color: 'var(--theme-text)',
  fontSize: 12,
  fontFamily: 'monospace',
}
