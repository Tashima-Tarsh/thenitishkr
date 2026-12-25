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

async function parseApiResponse(res: Response): Promise<any> {
  const text = await res.text()
  try {
    return JSON.parse(text)
  } catch {
    const snippet = text.replace(/<[^>]+>/g, ' ').replace(/\s+/g, ' ').trim().slice(0, 220)
    throw new Error(`Server returned HTTP ${res.status} (non-JSON): ${snippet || res.statusText}`)
  }
}

function sectionsToPlainText(sections: Array<{ heading?: string; paragraphs?: string[] }>): string {
  return (sections || [])
    .map((s) => {
      const head = s.heading?.trim() ? `## ${s.heading.trim()}\n\n` : ''
      const body = (s.paragraphs || []).filter(Boolean).join('\n\n')
      return `${head}${body}`.trim()
    })
    .filter(Boolean)
    .join('\n\n')
}

function plainTextToBuilt(rawText: string, customTitle?: string): BuiltArticle {
  const lines = rawText.split(/\r?\n/).map((l) => l.trim()).filter(Boolean)
  const title = (customTitle?.trim() || (lines[0] || 'Untitled Draft').replace(/^#+\s*/, '')).slice(0, 140)
  const slug =
    title
      .toLowerCase()
      .replace(/[^a-z0-9]+/g, '-')
      .replace(/^-|-$/g, '')
      .slice(0, 80) || `draft-${Date.now()}`
  const blocks = rawText.split(/\n{2,}/).map((b) => b.trim()).filter(Boolean)
  const sections: Array<{ heading: string; paragraphs: string[] }> = []
  let currentHeading = ''
  let currentParas: string[] = []
  for (const blk of blocks) {
    if (/^#{1,3}\s+/.test(blk)) {
      if (currentParas.length) {
        sections.push({ heading: currentHeading, paragraphs: currentParas })
        currentParas = []
      }
      currentHeading = blk.replace(/^#{1,3}\s+/, '').trim()
    } else {
      currentParas.push(blk)
    }
  }
  if (currentParas.length) sections.push({ heading: currentHeading, paragraphs: currentParas })
  if (!sections.length && rawText.trim()) {
    sections.push({ heading: '', paragraphs: [rawText.trim()] })
  }
  const firstPara = (sections[0]?.paragraphs?.[0] || rawText).replace(/\s+/g, ' ').trim()
  return {
    title,
    slug,
    excerpt: firstPara.slice(0, 155),
    quickAnswer: firstPara.slice(0, 260),
    metaTitle: `${title} | THENITISHKR`,
    metaDescription: firstPara.slice(0, 155),
    sections,
    takeaways: [],
    faqs: [],
  }
}

export const StudioClient: React.FC = () => {
  const [customTitle, setCustomTitle] = useState('')
  const [rawText, setRawText] = useState('')
  const [bodyText, setBodyText] = useState('')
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

  const wordCount = rawText.trim() ? rawText.trim().split(/\s+/).length : 0

  const handleAutoBuild = async () => {
    if (!rawText.trim()) return
    setBusy(true)
    setStatus('Running AWS Bedrock (Humanise + SEO/AEO/GEO) & Local SEO Engine (YAKE + VADER)…')
    setSavedLinks(null)
    try {
      const res = await fetch('/api/editorial-tools', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          action: 'auto_build',
          targetLang: lang,
          article: {
            title: customTitle.trim() || undefined,
            content: {
              root: {
                type: 'root',
                children: [{ type: 'paragraph', children: [{ type: 'text', text: rawText }] }],
              },
            },
          },
        }),
      })
      const data = await parseApiResponse(res)
      if (!res.ok || !data.ok) {
        setStatus(data.error || `Error ${res.status}`)
        return
      }
      setBuilt(data.built)
      setBodyText(sectionsToPlainText(data.built?.sections || []) || rawText)
      setKeywords((data.keywords || []).map((k: any) => k.phrase || k))
      setHashtags(data.hashtags || [])
      setViral(data.viral || null)
      setStatus(`Ready (${data.provider}). Review/edit below and click "Send to CMS as Draft".`)
    } catch (err) {
      setStatus((err as Error).message)
    } finally {
      setBusy(false)
    }
  }

  const handleDirectTextDraft = async () => {
    if (!rawText.trim()) return
    const direct = plainTextToBuilt(rawText, customTitle)
    setBuilt(direct)
    setBodyText(rawText)
    setKeywords([])
    setHashtags([])
    setViral(null)
    setBusy(true)
    setStatus('Saving plain text directly as Draft to CMS…')
    setSavedLinks(null)
    try {
      const res = await fetch('/api/studio/create-draft', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          publish: false,
          language: lang,
          ...direct,
          rawText,
          publishToSubstack,
          publishToX,
          publishToLinkedIn,
        }),
      })
      const data = await parseApiResponse(res)
      if (!res.ok || !data.ok) {
        setStatus(data.error || `Error ${res.status}`)
        return
      }
      setSavedLinks({ id: data.id, editorUrl: data.editorUrl, previewUrl: data.previewUrl })
      setStatus(`Saved Plain Text as Draft #${data.id} in CMS!`)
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
      const parsedFromBody = bodyText.trim() ? plainTextToBuilt(bodyText, built.title) : null
      const res = await fetch('/api/studio/create-draft', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          publish,
          language: lang,
          ...built,
          sections: parsedFromBody?.sections?.length ? parsedFromBody.sections : built.sections,
          rawText: bodyText || rawText,
          publishToSubstack,
          publishToX,
          publishToLinkedIn,
        }),
      })
      const data = await parseApiResponse(res)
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
            Paste any length of plain text (no character limit, plain text or AI-structured) → Preview &amp; Save Draft in AWS CMS
          </p>
        </div>
        <a href="/admin/collections/articles" style={{ fontSize: 13, color: '#1d4ed8', fontWeight: 600, textDecoration: 'none' }}>
          ← Back to CMS Articles
        </a>
      </div>

      <div style={{ border: '1px solid #cbd5e1', borderRadius: 10, padding: 18, background: '#f8fafc', marginBottom: 20 }}>
        <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: 8, flexWrap: 'wrap', gap: 8 }}>
          <strong style={{ fontSize: 13 }}>
            1. Paste Your Raw Plain Text / Article ({rawText.length.toLocaleString()} chars · {wordCount.toLocaleString()} words · No limit)
          </strong>
          <select value={lang} onChange={(e) => setLang(e.target.value as 'en-IN' | 'hi-IN')} style={{ padding: '4px 8px', borderRadius: 6, border: '1px solid #cbd5e1', fontSize: 12 }}>
            <option value="en-IN">English (India)</option>
            <option value="hi-IN">Hindi (Devanagari)</option>
          </select>
        </div>
        <input
          value={customTitle}
          onChange={(e) => setCustomTitle(e.target.value)}
          placeholder="Optional headline (auto-detected from first line if left blank)"
          style={{ ...inpStyle, marginBottom: 10, background: '#fff' }}
        />
        <textarea
          rows={12}
          value={rawText}
          onChange={(e) => setRawText(e.target.value)}
          placeholder="Paste your rough investigation text, full plain-text article, facts, dates, quotes, and findings here... (No character limit)"
          style={{ width: '100%', padding: 12, borderRadius: 8, border: '1px solid #cbd5e1', fontSize: 14, lineHeight: 1.5, boxSizing: 'border-box', background: '#fff' }}
        />
        <div style={{ marginTop: 12, display: 'flex', gap: 10, alignItems: 'center', flexWrap: 'wrap' }}>
          <button
            type="button"
            disabled={busy || !rawText.trim()}
            onClick={handleAutoBuild}
            style={{ padding: '10px 16px', borderRadius: 8, border: 'none', background: '#181544', color: '#fff', fontWeight: 700, fontSize: 13, cursor: 'pointer' }}
          >
            {busy ? 'Working…' : '1. Humanise, Structure & Build Full SEO/AEO/GEO'}
          </button>
          <button
            type="button"
            disabled={busy || !rawText.trim()}
            onClick={handleDirectTextDraft}
            style={{ padding: '10px 16px', borderRadius: 8, border: '1px solid #181544', background: '#fff', color: '#181544', fontWeight: 700, fontSize: 13, cursor: 'pointer' }}
          >
            Save Plain Text Directly as Draft (No AI / No JSON)
          </button>
          {status ? <span style={{ fontSize: 13, color: '#334155' }}>{status}</span> : null}
        </div>
      </div>

      {built ? (
        <div style={{ border: '1px solid #cbd5e1', borderRadius: 10, padding: 18, background: '#fff', display: 'grid', gap: 14 }}>
          <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', flexWrap: 'wrap', gap: 8 }}>
            <strong style={{ fontSize: 15 }}>2. Generated / Plain-Text Article &amp; Intelligence</strong>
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
          <label style={{ fontSize: 12, fontWeight: 600 }}>
            Full Article Body (Plain Text / Markdown — {bodyText.length.toLocaleString()} chars)
            <textarea rows={12} value={bodyText} onChange={(e) => setBodyText(e.target.value)} style={inpStyle} />
          </label>

          {built.takeaways.length ? (
            <div style={{ fontSize: 12 }}>
              <strong>Key Takeaways ({built.takeaways.length}):</strong>
              <ul style={{ margin: '4px 0', paddingLeft: 18 }}>
                {built.takeaways.map((t, i) => (
                  <li key={i}>{t.point}</li>
                ))}
              </ul>
            </div>
          ) : null}

          {built.faqs.length ? (
            <div style={{ fontSize: 12 }}>
              <strong>FAQs ({built.faqs.length}):</strong>
              {built.faqs.map((f, i) => (
                <div key={i} style={{ marginTop: 4 }}>
                  <strong>Q:</strong> {f.question} — <span>{f.answer}</span>
                </div>
              ))}
            </div>
          ) : null}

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
