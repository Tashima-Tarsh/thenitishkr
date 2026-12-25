'use client'
import React, { useState } from 'react'
import { useAllFormFields } from '@payloadcms/ui'

type AuditResult = {
  score: number
  wordCount: number
  checks: Array<{ pillar: 'SEO' | 'AEO' | 'GEO'; label: string; passed: boolean; detail: string; weight: number }>
  keywords: string[]
  hashtags: string[]
  llmsTxtEntry: string
  jsonLd: string
}

type TrendsResult = {
  items: Array<{ source: string; title: string; link: string }>
  keywords: string[]
  hashtags: string[]
}

type InspectionResult = {
  url: string
  title: string
  metaDesc: string
  canonical: string
  hasJsonLd: boolean
  wordCount: number
  h1s: string[]
  h2s: string[]
  outboundDomains: string[]
}

export const EditorialAssistant: React.FC = () => {
  const [fields] = useAllFormFields()
  const [busy, setBusy] = useState(false)
  const [status, setStatus] = useState('')
  const [competitorUrl, setCompetitorUrl] = useState('')
  const [audit, setAudit] = useState<AuditResult | null>(null)
  const [trends, setTrends] = useState<TrendsResult | null>(null)
  const [inspection, setInspection] = useState<InspectionResult | null>(null)
  const [viral, setViral] = useState<{
    viralScore: number
    sentiment: { label: string; compound: number }
    signals: string[]
    xTip: string
  } | null>(null)
  const [kit, setKit] = useState<{
    canonical?: string
    linkedinPost?: string
    linkedinShareUrl?: string
    xPost?: string
    xThread?: string
    instagramKit?: string
    facebookPost?: string
    xShareUrl?: string
    substackPost?: string
    substackPublishUrl?: string
    aiOutput?: string
  } | null>(null)

  const readArrayRows = (prefix: string) => {
    const rows: Array<Record<string, string>> = []
    if (!fields) return rows
    const indices = new Set<number>()
    for (const key of Object.keys(fields)) {
      const m = key.match(new RegExp(`^${prefix}\\.(\\d+)\\.`))
      if (m) indices.add(Number(m[1]))
    }
    for (const idx of [...indices].sort((a, b) => a - b)) {
      const row: Record<string, string> = {}
      for (const [k, v] of Object.entries(fields)) {
        const m = k.match(new RegExp(`^${prefix}\\.${idx}\\.(.+)$`))
        if (m && v?.value !== undefined) row[m[1]] = String(v.value)
      }
      rows.push(row)
    }
    return rows
  }

  const readArticle = () => ({
    title: String(fields?.title?.value || ''),
    slug: String(fields?.slug?.value || ''),
    excerpt: String(fields?.excerpt?.value || ''),
    quickAnswer: String(fields?.quickAnswer?.value || ''),
    articleType: String(fields?.articleType?.value || 'NewsArticle'),
    language: String(fields?.language?.value || 'en-IN'),
    content: fields?.content?.value,
    takeaways: readArrayRows('takeaways') as Array<{ point?: string }>,
    faqs: readArrayRows('faqs') as Array<{ question?: string; answer?: string }>,
    sources: readArrayRows('sources') as Array<{ title?: string; url?: string; organization?: string }>,
  })

  const runTool = async (
    action: 'humanise' | 'translate' | 'distribution' | 'audit' | 'trends' | 'inspect_url' | 'viral_score',
    targetLang?: 'en-IN' | 'hi-IN',
  ) => {
    setBusy(true)
    setStatus('Running…')
    try {
      const res = await fetch('/api/editorial-tools', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          action,
          targetLang,
          targetUrl: action === 'inspect_url' ? competitorUrl.trim() : undefined,
          article: readArticle(),
        }),
      })
      const rawText = await res.text()
      let data: Record<string, unknown> = {}
      try {
        data = JSON.parse(rawText) as Record<string, unknown>
      } catch {
        setStatus(`Server returned HTTP ${res.status} (non-JSON): ${rawText.replace(/<[^>]+>/g, ' ').replace(/\s+/g, ' ').trim().slice(0, 180)}`)
        return
      }
      if (!res.ok) {
        setStatus(String(data.error || `Error ${res.status}`))
      } else if (action === 'audit') {
        const a = data.audit as AuditResult
        setAudit(a)
        setStatus(`SEO/AEO/GEO Audit complete: ${a.score}/100 (${a.wordCount} words).`)
      } else if (action === 'trends') {
        const t = data.trends as TrendsResult
        setTrends(t)
        setStatus(`Loaded ${t.items.length} live India trends & hashtags.`)
      } else if (action === 'inspect_url') {
        const insp = data.inspection as InspectionResult
        setInspection(insp)
        setStatus(`Inspected ${insp.url} (${insp.wordCount} words).`)
      } else if (action === 'viral_score') {
        const v = data.viral as { viralScore: number; sentiment: { label: string; compound: number }; signals: string[]; xTip: string }
        setViral(v)
        setStatus(`Viral & X-Algorithm Score: ${v.viralScore}/100 (VADER: ${v.sentiment.label}, ${v.sentiment.compound}).`)
      } else if (action === 'distribution') {
        setKit((prev) => ({
          ...(prev || {}),
          canonical: String(data.canonical || ''),
          linkedinPost: String(data.linkedinPost || ''),
          linkedinShareUrl: String(data.linkedinShareUrl || ''),
          xPost: String(data.xPost || ''),
          xThread: String(data.xThread || ''),
          instagramKit: String(data.instagramKit || ''),
          facebookPost: String(data.facebookPost || ''),
          xShareUrl: String(data.xShareUrl || ''),
          substackPost: String(data.substackPost || ''),
          substackPublishUrl: String(data.substackPublishUrl || ''),
        }))
        setStatus('Substack, LinkedIn & X distribution kit ready.')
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
        Newsroom Growth Suite (SEO/AEO/GEO · Live Trends · Competitor Inspector · AI · Distribution)
      </p>
      <div style={{ display: 'flex', flexWrap: 'wrap', gap: 8 }}>
        <a href="/studio" target="_blank" rel="noopener noreferrer" style={{ ...btnStyle, textDecoration: 'none', display: 'inline-block' }}>
          Open Draft Studio (/studio) ↗
        </a>
        <button type="button" disabled={busy} onClick={() => runTool('audit')} style={btnStyle}>
          Run SEO / AEO / GEO Audit
        </button>
        <button type="button" disabled={busy} onClick={() => runTool('viral_score')} style={btnSecStyle}>
          Viral &amp; X-Algo Score
        </button>
        <button type="button" disabled={busy} onClick={() => runTool('trends')} style={btnSecStyle}>
          Live Trends &amp; Hashtags (IN)
        </button>
        <button type="button" disabled={busy} onClick={() => runTool('distribution')} style={btnSecStyle}>
          Substack, LinkedIn &amp; X Kit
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

      <div style={{ display: 'flex', gap: 8, marginTop: 10 }}>
        <input
          type="url"
          value={competitorUrl}
          onChange={(e) => setCompetitorUrl(e.target.value)}
          placeholder="https://example.com/competitor-article (inspect SEO, headings & outbound links)"
          style={{
            flex: 1,
            padding: '6px 10px',
            borderRadius: 6,
            border: '1px solid var(--theme-elevation-200)',
            background: 'var(--theme-input-bg)',
            color: 'var(--theme-text)',
            fontSize: 12,
          }}
        />
        <button
          type="button"
          disabled={busy || !competitorUrl.trim()}
          onClick={() => runTool('inspect_url')}
          style={btnSecStyle}
        >
          Inspect URL
        </button>
      </div>

      {status ? <p style={{ margin: '10px 0 0', fontSize: 12, color: 'var(--theme-elevation-600)' }}>{status}</p> : null}

      {audit ? (
        <div style={{ marginTop: 12, borderTop: '1px solid var(--theme-elevation-150)', paddingTop: 10 }}>
          <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: 6 }}>
            <strong style={{ fontSize: 12 }}>
              SEO / AEO / GEO Score: {audit.score}/100 · {audit.wordCount} words
            </strong>
            <div style={{ display: 'flex', gap: 8 }}>
              <button type="button" onClick={() => copyText(audit.jsonLd, 'JSON-LD schema')} style={btnMiniStyle}>
                Copy JSON-LD
              </button>
              <button type="button" onClick={() => copyText(audit.llmsTxtEntry, 'llms.txt entry')} style={btnMiniStyle}>
                Copy llms.txt
              </button>
            </div>
          </div>
          <div style={{ display: 'grid', gap: 4, fontSize: 12 }}>
            {audit.checks.map((c, idx) => (
              <div key={idx} style={{ display: 'flex', justifyContent: 'space-between' }}>
                <span>
                  {c.passed ? '✓' : '✗'} [{c.pillar}] {c.label}
                </span>
                <span style={{ color: 'var(--theme-elevation-600)' }}>{c.detail}</span>
              </div>
            ))}
          </div>
          {audit.hashtags.length ? (
            <p style={{ margin: '8px 0 0', fontSize: 12 }}>
              <strong>Keywords:</strong> {audit.keywords.join(', ')} · <strong>Hashtags:</strong> {audit.hashtags.join(' ')}
            </p>
          ) : null}
        </div>
      ) : null}

      {viral ? (
        <div style={{ marginTop: 12, borderTop: '1px solid var(--theme-elevation-150)', paddingTop: 10, fontSize: 12 }}>
          <strong>
            Viral &amp; X-Algorithm Score: {viral.viralScore}/100 · Sentiment: {viral.sentiment.label} ({viral.sentiment.compound})
          </strong>
          <ul style={{ margin: '4px 0', paddingLeft: 18 }}>
            {viral.signals.map((s, idx) => (
              <li key={idx}>{s}</li>
            ))}
          </ul>
          <p style={{ margin: '4px 0 0', color: 'var(--theme-elevation-600)' }}>
            <strong>X Tip:</strong> {viral.xTip}
          </p>
        </div>
      ) : null}

      {trends ? (
        <div style={{ marginTop: 12, borderTop: '1px solid var(--theme-elevation-150)', paddingTop: 10 }}>
          <strong style={{ fontSize: 12 }}>Live Trends &amp; Viral Hashtags (India)</strong>
          <p style={{ margin: '4px 0 6px', fontSize: 12 }}>{trends.hashtags.join(' ')}</p>
          <ul style={{ margin: 0, paddingLeft: 18, fontSize: 12 }}>
            {trends.items.map((item, idx) => (
              <li key={idx}>
                <span style={{ color: 'var(--theme-elevation-600)' }}>[{item.source}]</span> {item.title}
              </li>
            ))}
          </ul>
        </div>
      ) : null}

      {inspection ? (
        <div style={{ marginTop: 12, borderTop: '1px solid var(--theme-elevation-150)', paddingTop: 10, fontSize: 12 }}>
          <strong>Competitor URL Inspection: {inspection.title || inspection.url}</strong>
          <p style={{ margin: '4px 0' }}>
            Words: {inspection.wordCount} · JSON-LD: {inspection.hasJsonLd ? 'Yes' : 'No'} · Canonical:{' '}
            {inspection.canonical || 'None'}
          </p>
          {inspection.metaDesc ? <p style={{ margin: '4px 0' }}>Meta: {inspection.metaDesc}</p> : null}
          {inspection.h2s.length ? (
            <p style={{ margin: '4px 0' }}>H2s: {inspection.h2s.join(' | ')}</p>
          ) : null}
          {inspection.outboundDomains.length ? (
            <p style={{ margin: '4px 0' }}>Outbound domains: {inspection.outboundDomains.join(', ')}</p>
          ) : null}
        </div>
      ) : null}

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

          {kit.xThread ? (
            <div>
              <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: 4 }}>
                <strong style={{ fontSize: 12 }}>X / Twitter Thread (Link-in-Reply Optimized)</strong>
                <div style={{ display: 'flex', gap: 8 }}>
                  <button type="button" onClick={() => copyText(kit.xThread!, 'X thread')} style={btnMiniStyle}>
                    Copy Thread
                  </button>
                  <a href={kit.xShareUrl} target="_blank" rel="noopener noreferrer" style={btnMiniStyle}>
                    Post on X →
                  </a>
                </div>
              </div>
              <textarea readOnly rows={6} value={kit.xThread} style={taStyle} />
            </div>
          ) : null}

          {kit.instagramKit ? (
            <div>
              <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: 4 }}>
                <strong style={{ fontSize: 12 }}>Instagram Carousel &amp; 30s Reels Script</strong>
                <button type="button" onClick={() => copyText(kit.instagramKit!, 'Instagram kit')} style={btnMiniStyle}>
                  Copy
                </button>
              </div>
              <textarea readOnly rows={7} value={kit.instagramKit} style={taStyle} />
            </div>
          ) : null}

          {kit.facebookPost ? (
            <div>
              <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: 4 }}>
                <strong style={{ fontSize: 12 }}>Facebook / Meta Post</strong>
                <button type="button" onClick={() => copyText(kit.facebookPost!, 'Facebook post')} style={btnMiniStyle}>
                  Copy
                </button>
              </div>
              <textarea readOnly rows={4} value={kit.facebookPost} style={taStyle} />
            </div>
          ) : null}

          {false && kit.xPost ? (
            <div>
              <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: 4 }}>
                <strong style={{ fontSize: 12 }}>X / Twitter Post</strong>
                <div style={{ display: 'flex', gap: 8 }}>
                  <button type="button" onClick={() => copyText(kit.xPost!, 'X post')} style={btnMiniStyle}>
                    Copy
                  </button>
                  <a href={kit.xShareUrl} target="_blank" rel="noopener noreferrer" style={btnMiniStyle}>
                    Post on X →
                  </a>
                </div>
              </div>
              <textarea readOnly rows={3} value={kit.xPost} style={taStyle} />
            </div>
          ) : null}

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
