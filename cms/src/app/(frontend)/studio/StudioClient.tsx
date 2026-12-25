'use client'
import React, { useState } from 'react'

type BuiltArticle = {
  title: string
  slug: string
  excerpt: string
  quickAnswer: string
  metaTitle: string
  metaDescription: string
  sections: Array<{ heading: string; paragraphs: string[] }>
  takeaways: Array<{ point: string }>
  faqs: Array<{ question: string; answer: string }>
}

export const StudioClient: React.FC = () => {
  const [rawText, setRawText] = useState('')
  const [lang, setLang] = useState<'en-IN' | 'hi-IN'>('en-IN')
  const [busy, setBusy] = useState(false)
  const [status, setStatus] = useState('')
  const [built, setBuilt] = useState<BuiltArticle | null>(null)
  const [keywords, setKeywords] = useState<string[]>([])
  const [hashtags, setHashtags] = useState<string[]>([])
  const [viral, setViral] = useState<{ viralScore: number; sentiment?: { label: string; compound: number }; xTip?: string } | null>(null)
  const [publishToSubstack, setPublishToSubstack] = useState(true)
  const [publishToX, setPublishToX] = useState(true)
  const [publishToLinkedIn, setPublishToLinkedIn] = useState(true)
  const [savedLinks, setSavedLinks] = useState<{ id: number | string; editorUrl: string; previewUrl: string } | null>(null)

  const handleAutoBuild = async () => {
    if (!rawText.trim()) return
    setBusy(true)
    setStatus('Running AWS Bedrock (Humanise + SEO/AEO/GEO) & Vercel (YAKE + VADER)…')
    setSavedLinks(null)
    try {
      const res = await fetch('/api/editorial-tools', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          action: 'auto_build',
          targetLang: lang,
          article: {
            content: {
              root: {
                type: 'root',
                children: [{ type: 'paragraph', children: [{ type: 'text', text: rawText }] }],
              },
            },
          },
        }),
      })
      const data = (await res.json()) as any
      if (!res.ok || !data.ok) {
        setStatus(data.error || `Error ${res.status}`)
        return
      }
      setBuilt(data.built)
      setKeywords((data.keywords || []).map((k: any) => k.phrase || k))
      setHashtags(data.hashtags || [])
      setViral(data.viral || null)
      setStatus(`Ready (${data.provider}). Review below and click "Send to CMS as Draft".`)
    } catch (err) {
      setStatus((err as Error).message)
    } finally {
      setBusy(false)
    }
  }

  const handleSendToCms = async (publish: boolean) => {
    if (!built) return
    setBusy(true)
    setStatus(publish ? 'Publishing directly to CMS…' : 'Saving structured Draft to CMS…')
    try {
      const res = await fetch('/api/studio/create-draft', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          publish,
          language: lang,
          ...built,
          publishToSubstack,
          publishToX,
          publishToLinkedIn,
        }),
      })
      const data = (await res.json()) as any
      if (!res.ok || !data.ok) {
        setStatus(data.error || `Error ${res.status}`)
        return
      }
      setSavedLinks({ id: data.id, editorUrl: data.editorUrl, previewUrl: data.previewUrl })
      setStatus(publish ? `Published as Article #${data.id}!` : `Saved as Draft #${data.id} in CMS!`)
    } catch (err) {
      setStatus((err as Error).message)
    } finally {
      setBusy(false)
    }
  }

  return (
    <div style={{ maxWidth: 960, margin: '0 auto', padding: '28px 20px 80px', fontFamily: 'system-ui, sans-serif', color: '#0f172a' }}>
      <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: 16 }}>
        <div>
          <h1 style={{ margin: 0, fontSize: 24 }}>THENITISHKR All-in-One Draft Studio</h1>
          <p style={{ margin: '4px 0 0', fontSize: 13, color: '#475569' }}>
            Paste raw plain text → AWS Bedrock + Vercel SEO/AEO/GEO/Viral → Send straight to CMS Draft or Publish
          </p>
        </div>
        <a href="/admin/collections/articles" style={{ fontSize: 13, color: '#1d4ed8', fontWeight: 600, textDecoration: 'none' }}>
          ← Back to CMS Articles
        </a>
      </div>

      <div style={{ border: '1px solid #cbd5e1', borderRadius: 10, padding: 18, background: '#f8fafc', marginBottom: 20 }}>
        <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: 8 }}>
          <strong style={{ fontSize: 13 }}>1. Paste Your Raw Plain Text / Notes</strong>
          <select value={lang} onChange={(e) => setLang(e.target.value as 'en-IN' | 'hi-IN')} style={{ padding: '4px 8px', borderRadius: 6, border: '1px solid #cbd5e1', fontSize: 12 }}>
            <option value="en-IN">English (India)</option>
            <option value="hi-IN">Hindi (Devanagari)</option>
          </select>
        </div>
        <textarea
          rows={10}
          value={rawText}
          onChange={(e) => setRawText(e.target.value)}
          placeholder="Paste your rough investigation text, facts, dates, quotes, and findings here..."
          style={{ width: '100%', padding: 12, borderRadius: 8, border: '1px solid #cbd5e1', fontSize: 14, lineHeight: 1.5, boxSizing: 'border-box' }}
        />
        <div style={{ marginTop: 12, display: 'flex', gap: 10, alignItems: 'center' }}>
          <button
            type="button"
            disabled={busy || !rawText.trim()}
            onClick={handleAutoBuild}
            style={{ padding: '10px 16px', borderRadius: 8, border: 'none', background: '#181544', color: '#fff', fontWeight: 700, fontSize: 13, cursor: 'pointer' }}
          >
            {busy ? 'Working…' : '1. Humanise, Structure & Build Full SEO/AEO/GEO'}
          </button>
          {status ? <span style={{ fontSize: 13, color: '#334155' }}>{status}</span> : null}
        </div>
      </div>

      {built ? (
        <div style={{ border: '1px solid #cbd5e1', borderRadius: 10, padding: 18, background: '#fff', display: 'grid', gap: 14 }}>
          <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', flexWrap: 'wrap', gap: 8 }}>
            <strong style={{ fontSize: 15 }}>2. Generated Article &amp; Intelligence</strong>
            {viral ? (
              <span style={{ fontSize: 12, background: '#eef2ff', color: '#181544', padding: '4px 10px', borderRadius: 99, fontWeight: 600 }}>
                Viral Score: {viral.viralScore}/100 {viral.sentiment ? `· VADER: ${viral.sentiment.label}` : ''}
              </span>
            ) : null}
          </div>

          <label style={{ fontSize: 12, fontWeight: 600 }}>
            Headline
            <input value={built.title} onChange={(e) => setBuilt({ ...built, title: e.target.value })} style={inpStyle} />
          </label>
          <label style={{ fontSize: 12, fontWeight: 600 }}>
            URL Slug
            <input value={built.slug} onChange={(e) => setBuilt({ ...built, slug: e.target.value })} style={inpStyle} />
          </label>
          <label style={{ fontSize: 12, fontWeight: 600 }}>
            Excerpt / Meta Description ({built.excerpt.length} chars)
            <textarea rows={2} value={built.excerpt} onChange={(e) => setBuilt({ ...built, excerpt: e.target.value })} style={inpStyle} />
          </label>
          <label style={{ fontSize: 12, fontWeight: 600 }}>
            Direct Quick Answer (AEO)
            <textarea rows={2} value={built.quickAnswer} onChange={(e) => setBuilt({ ...built, quickAnswer: e.target.value })} style={inpStyle} />
          </label>

          <div style={{ fontSize: 12 }}>
            <strong>Key Takeaways ({built.takeaways.length}):</strong>
            <ul style={{ margin: '4px 0', paddingLeft: 18 }}>
              {built.takeaways.map((t, i) => (
                <li key={i}>{t.point}</li>
              ))}
            </ul>
          </div>

          <div style={{ fontSize: 12 }}>
            <strong>FAQs ({built.faqs.length}):</strong>
            {built.faqs.map((f, i) => (
              <div key={i} style={{ marginTop: 4 }}>
                <strong>Q:</strong> {f.question} — <span>{f.answer}</span>
              </div>
            ))}
          </div>

          {hashtags.length ? (
            <div style={{ fontSize: 12 }}>
              <strong>YAKE Keywords:</strong> {keywords.join(', ')} <br />
              <strong>Hashtags:</strong> {hashtags.join(' ')}
            </div>
          ) : null}

          <div style={{ display: 'flex', gap: 16, fontSize: 13, paddingTop: 6 }}>
            <label>
              <input type="checkbox" checked={publishToSubstack} onChange={(e) => setPublishToSubstack(e.target.checked)} /> Auto-publish Substack
            </label>
            <label>
              <input type="checkbox" checked={publishToX} onChange={(e) => setPublishToX(e.target.checked)} /> Auto-publish X
            </label>
            <label>
              <input type="checkbox" checked={publishToLinkedIn} onChange={(e) => setPublishToLinkedIn(e.target.checked)} /> Auto-publish LinkedIn
            </label>
          </div>

          <div style={{ display: 'flex', gap: 10, flexWrap: 'wrap' }}>
            <button
              type="button"
              disabled={busy}
              onClick={() => handleSendToCms(false)}
              style={{ padding: '10px 16px', borderRadius: 8, border: 'none', background: '#181544', color: '#fff', fontWeight: 700, fontSize: 13, cursor: 'pointer' }}
            >
              Send to CMS as Draft (Add Cover Image &amp; Preview)
            </button>
            <button
              type="button"
              disabled={busy}
              onClick={() => handleSendToCms(true)}
              style={{ padding: '10px 16px', borderRadius: 8, border: '1px solid #181544', background: '#fff', color: '#181544', fontWeight: 700, fontSize: 13, cursor: 'pointer' }}
            >
              Publish Directly &amp; Index
            </button>
          </div>

          {savedLinks ? (
            <div style={{ background: '#ecfdf5', border: '1px solid #10b981', borderRadius: 8, padding: 12, fontSize: 13, display: 'flex', gap: 16 }}>
              <strong>Saved Article #{savedLinks.id}!</strong>
              <a href={savedLinks.previewUrl} target="_blank" rel="noopener noreferrer" style={{ color: '#047857', fontWeight: 700 }}>
                Open Draft Preview →
              </a>
              <a href={savedLinks.editorUrl} style={{ color: '#1d4ed8', fontWeight: 700 }}>
                Open in CMS Editor (Add Cover/Charts) →
              </a>
            </div>
          ) : null}
        </div>
      ) : null}
    </div>
  )
}

const inpStyle: React.CSSProperties = {
  display: 'block',
  width: '100%',
  marginTop: 4,
  padding: '8px 10px',
  borderRadius: 6,
  border: '1px solid #cbd5e1',
  fontSize: 13,
  fontWeight: 400,
  boxSizing: 'border-box',
}
