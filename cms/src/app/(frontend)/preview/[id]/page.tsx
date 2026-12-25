import React from 'react'
import { headers as getHeaders } from 'next/headers'
import { getPayload } from 'payload'
import config from '@payload-config'

export const dynamic = 'force-dynamic'

function resolveMediaUrl(media: any): string {
  if (!media || typeof media !== 'object') return ''
  const u = String(media.url || '')
  if (u) return u
  if (media.filename) return `/api/media/file/${encodeURIComponent(media.filename)}`
  return ''
}

function renderLexicalNodes(nodes: any[]): React.ReactNode {
  if (!Array.isArray(nodes)) return null
  return nodes.map((node, i) => {
    if (!node || typeof node !== 'object') return null
    if (node.type === 'text') {
      let el: React.ReactNode = node.text || ''
      if (node.format & 1) el = <strong>{el}</strong>
      if (node.format & 2) el = <em>{el}</em>
      if (node.format & 16) el = <code>{el}</code>
      return <React.Fragment key={i}>{el}</React.Fragment>
    }
    if (node.type === 'linebreak') return <br key={i} />
    if (node.type === 'link' || node.type === 'autolink') {
      return (
        <a key={i} href={node.fields?.url || '#'} target="_blank" rel="noopener noreferrer" style={{ color: '#1d4ed8', textDecoration: 'underline' }}>
          {renderLexicalNodes(node.children)}
        </a>
      )
    }
    if (node.type === 'upload') {
      const url = resolveMediaUrl(node.value)
      if (!url) return null
      return (
        <figure key={i} style={{ margin: '24px 0' }}>
          <img src={url} alt={node.value?.alt || 'Article media'} style={{ width: '100%', borderRadius: 8, display: 'block' }} />
          {node.value?.alt ? (
            <figcaption style={{ fontSize: 13, color: '#64748b', marginTop: 6 }}>{node.value.alt}</figcaption>
          ) : null}
        </figure>
      )
    }
    if (node.type === 'heading') {
      const Tag = (['h1', 'h2', 'h3', 'h4'].includes(node.tag) ? node.tag : 'h2') as 'h1' | 'h2' | 'h3' | 'h4'
      return (
        <Tag key={i} style={{ marginTop: 28, marginBottom: 10, color: '#0f172a' }}>
          {renderLexicalNodes(node.children)}
        </Tag>
      )
    }
    if (node.type === 'quote') {
      return (
        <blockquote key={i} style={{ borderLeft: '4px solid #181544', paddingLeft: 16, margin: '20px 0', color: '#334155', fontStyle: 'italic' }}>
          {renderLexicalNodes(node.children)}
        </blockquote>
      )
    }
    if (node.type === 'list') {
      const Tag = node.listType === 'number' ? 'ol' : 'ul'
      return (
        <Tag key={i} style={{ paddingLeft: 24, margin: '14px 0', lineHeight: 1.7 }}>
          {renderLexicalNodes(node.children)}
        </Tag>
      )
    }
    if (node.type === 'listitem') {
      return <li key={i}>{renderLexicalNodes(node.children)}</li>
    }
    if (node.type === 'paragraph') {
      return (
        <p key={i} style={{ margin: '14px 0', lineHeight: 1.75, color: '#1e293b' }}>
          {renderLexicalNodes(node.children)}
        </p>
      )
    }
    return <React.Fragment key={i}>{renderLexicalNodes(node.children)}</React.Fragment>
  })
}

export default async function ArticleDraftPreviewPage({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params
  const hdrs = await getHeaders()
  const payload = await getPayload({ config })
  const { user } = await payload.auth({ headers: hdrs })

  if (!user) {
    return (
      <div style={{ maxWidth: 640, margin: '80px auto', padding: 24, fontFamily: 'system-ui, sans-serif' }}>
        <h2>Admin Sign-In Required</h2>
        <p>Please sign in to the CMS first to preview draft articles.</p>
        <a href="/admin" style={{ color: '#1d4ed8' }}>
          Go to Studio Sign-In →
        </a>
      </div>
    )
  }

  let doc: any = null
  try {
    doc = await payload.findByID({
      collection: 'articles',
      id,
      draft: true,
      depth: 2,
    })
  } catch {
    doc = null
  }

  if (!doc) {
    return (
      <div style={{ maxWidth: 640, margin: '80px auto', padding: 24, fontFamily: 'system-ui, sans-serif' }}>
        <h2>Draft Not Found</h2>
        <a href="/admin/collections/articles" style={{ color: '#1d4ed8' }}>
          ← Back to Articles
        </a>
      </div>
    )
  }

  const coverUrl = resolveMediaUrl(doc.coverImage)
  const authorAvatarUrl = resolveMediaUrl(doc.author?.avatar)

  return (
    <div style={{ background: '#ffffff', minHeight: '100vh', color: '#0f172a', fontFamily: 'Georgia, Cambria, serif' }}>
      <div style={{ background: '#181544', color: '#fff', padding: '10px 20px', fontFamily: 'system-ui, sans-serif', fontSize: 13, display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
        <span>
          <strong>{doc._status === 'published' ? 'PUBLISHED PREVIEW' : 'DRAFT PREVIEW'}</strong> — {doc.slug ? `thenitishkr.in/news/${doc.slug}/` : 'Slug not set yet'}
        </span>
        <a href={`/admin/collections/articles/${doc.id}`} style={{ color: '#93c5fd', textDecoration: 'none', fontWeight: 600 }}>
          ← Back to Editor
        </a>
      </div>

      <article style={{ maxWidth: 760, margin: '0 auto', padding: '36px 20px 80px' }}>
        <div style={{ fontFamily: 'system-ui, sans-serif', fontSize: 12, textTransform: 'uppercase', letterSpacing: 1, color: '#475569', marginBottom: 10 }}>
          {doc.category?.name || 'Investigation'} · {doc.articleType || 'NewsArticle'} · {doc.language || 'en-IN'}
        </div>

        <h1 style={{ fontSize: 34, lineHeight: 1.2, margin: '0 0 14px' }}>{doc.title || 'Untitled Draft'}</h1>
        {doc.excerpt ? <p style={{ fontSize: 18, lineHeight: 1.55, color: '#475569', margin: '0 0 22px' }}>{doc.excerpt}</p> : null}

        {doc.author ? (
          <div style={{ display: 'flex', alignItems: 'center', gap: 12, padding: '12px 0', borderTop: '1px solid #e2e8f0', borderBottom: '1px solid #e2e8f0', marginBottom: 24, fontFamily: 'system-ui, sans-serif' }}>
            {authorAvatarUrl ? (
              <img src={authorAvatarUrl} alt={doc.author.name} style={{ width: 48, height: 48, borderRadius: '50%', objectFit: 'cover' }} />
            ) : null}
            <div>
              <div style={{ fontWeight: 700, fontSize: 14 }}>{doc.author.name}</div>
              <div style={{ fontSize: 12, color: '#64748b' }}>{doc.author.role}</div>
            </div>
          </div>
        ) : null}

        {coverUrl ? (
          <figure style={{ margin: '0 0 28px' }}>
            <img src={coverUrl} alt={doc.coverImage?.alt || doc.title} style={{ width: '100%', borderRadius: 10, display: 'block' }} />
          </figure>
        ) : null}

        {doc.quickAnswer ? (
          <div style={{ background: '#f8fafc', border: '1px solid #cbd5e1', borderRadius: 8, padding: 16, marginBottom: 24, fontFamily: 'system-ui, sans-serif' }}>
            <strong style={{ fontSize: 12, textTransform: 'uppercase', color: '#181544' }}>Quick Answer</strong>
            <p style={{ margin: '6px 0 0', fontSize: 15, lineHeight: 1.55 }}>{doc.quickAnswer}</p>
          </div>
        ) : null}

        {Array.isArray(doc.takeaways) && doc.takeaways.length > 0 ? (
          <div style={{ background: '#f1f5f9', borderRadius: 8, padding: 16, marginBottom: 24, fontFamily: 'system-ui, sans-serif' }}>
            <strong style={{ fontSize: 13 }}>Key Takeaways</strong>
            <ul style={{ margin: '8px 0 0', paddingLeft: 20, fontSize: 14, lineHeight: 1.6 }}>
              {doc.takeaways.map((t: any, idx: number) => (
                <li key={idx}>{t.point}</li>
              ))}
            </ul>
          </div>
        ) : null}

        <div style={{ fontSize: 18 }}>{renderLexicalNodes(doc.content?.root?.children)}</div>

        {Array.isArray(doc.faqs) && doc.faqs.length > 0 ? (
          <section style={{ marginTop: 40, borderTop: '1px solid #e2e8f0', paddingTop: 24, fontFamily: 'system-ui, sans-serif' }}>
            <h2 style={{ fontSize: 20, marginBottom: 12 }}>Frequently Asked Questions</h2>
            {doc.faqs.map((f: any, idx: number) => (
              <div key={idx} style={{ marginBottom: 14 }}>
                <strong style={{ display: 'block', fontSize: 15 }}>{f.question}</strong>
                <p style={{ margin: '4px 0 0', fontSize: 14, color: '#334155' }}>{f.answer}</p>
              </div>
            ))}
          </section>
        ) : null}

        {Array.isArray(doc.sources) && doc.sources.length > 0 ? (
          <section style={{ marginTop: 32, borderTop: '1px solid #e2e8f0', paddingTop: 20, fontFamily: 'system-ui, sans-serif' }}>
            <h3 style={{ fontSize: 16, marginBottom: 10 }}>Primary Evidence Sources</h3>
            <ul style={{ margin: 0, paddingLeft: 20, fontSize: 13, lineHeight: 1.7 }}>
              {doc.sources.map((s: any, idx: number) => (
                <li key={idx}>
                  <a href={s.url} target="_blank" rel="noopener noreferrer" style={{ color: '#1d4ed8' }}>
                    {s.title}
                  </a>
                  {s.organization ? ` (${s.organization})` : ''}
                </li>
              ))}
            </ul>
          </section>
        ) : null}

        <section style={{ marginTop: 36, background: '#f8fafc', border: '1px dashed #cbd5e1', borderRadius: 8, padding: 14, fontFamily: 'system-ui, sans-serif', fontSize: 12 }}>
          <strong>SEO Meta Preview</strong>
          <div>Title: {doc.meta?.title || `${doc.title || 'Article'} | THENITISHKR`}</div>
          <div>Description: {doc.meta?.description || doc.excerpt || '—'}</div>
        </section>
      </article>
    </div>
  )
}
