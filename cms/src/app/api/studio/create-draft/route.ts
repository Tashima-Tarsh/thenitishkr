import { NextResponse } from 'next/server'
import { getPayload } from 'payload'
import config from '@payload-config'

function sectionsToLexical(sections: Array<{ heading?: string; paragraphs?: string[] }>, fallbackText?: string) {
  const children: Array<Record<string, unknown>> = []

  if (Array.isArray(sections) && sections.length > 0) {
    for (const sec of sections) {
      if (sec.heading?.trim()) {
        children.push({
          type: 'heading',
          version: 1,
          tag: 'h2',
          direction: 'ltr',
          format: '',
          indent: 0,
          children: [{ type: 'text', version: 1, text: sec.heading.trim(), format: 0, detail: 0, mode: 'normal', style: '' }],
        })
      }
      for (const p of sec.paragraphs || []) {
        if (!p?.trim()) continue
        children.push({
          type: 'paragraph',
          version: 1,
          direction: 'ltr',
          format: '',
          indent: 0,
          textFormat: 0,
          textStyle: '',
          children: [{ type: 'text', version: 1, text: p.trim(), format: 0, detail: 0, mode: 'normal', style: '' }],
        })
      }
    }
  } else if (fallbackText?.trim()) {
    for (const p of fallbackText.split(/\n{2,}/)) {
      if (!p.trim()) continue
      children.push({
        type: 'paragraph',
        version: 1,
        direction: 'ltr',
        format: '',
        indent: 0,
        textFormat: 0,
        textStyle: '',
        children: [{ type: 'text', version: 1, text: p.trim(), format: 0, detail: 0, mode: 'normal', style: '' }],
      })
    }
  }

  return {
    root: {
      type: 'root',
      version: 1,
      direction: 'ltr',
      format: '',
      indent: 0,
      children,
    },
  }
}

export async function POST(req: Request) {
  try {
    const payload = await getPayload({ config })
    const { user } = await payload.auth({ headers: req.headers })
    if (!user) {
      return NextResponse.json({ ok: false, error: 'Unauthorized. Sign in at /admin first.' }, { status: 401 })
    }

    const body = (await req.json()) as {
      publish?: boolean
      title?: string
      slug?: string
      excerpt?: string
      quickAnswer?: string
      language?: 'en-IN' | 'hi-IN'
      articleType?: 'NewsArticle' | 'AnalysisNewsArticle' | 'OpinionNewsArticle'
      metaTitle?: string
      metaDescription?: string
      sections?: Array<{ heading?: string; paragraphs?: string[] }>
      rawText?: string
      takeaways?: Array<{ point?: string }>
      faqs?: Array<{ question?: string; answer?: string }>
      publishToSubstack?: boolean
      publishToX?: boolean
      publishToLinkedIn?: boolean
    }

    const slug = (body.slug || body.title || `draft-${Date.now()}`)
      .toLowerCase()
      .replace(/[^a-z0-9]+/g, '-')
      .replace(/^-|-$/g, '')
      .slice(0, 80)

    const doc = await payload.create({
      collection: 'articles',
      draft: !body.publish,
      data: {
        title: body.title || 'Untitled Draft',
        slug,
        excerpt: body.excerpt || body.title || 'Draft excerpt',
        quickAnswer: body.quickAnswer || '',
        language: body.language || 'en-IN',
        articleType: body.articleType || 'NewsArticle',
        author: 1,
        category: 1,
        content: sectionsToLexical(body.sections || [], body.rawText) as any,
        takeaways: (body.takeaways || []).filter((t) => t.point?.trim()).map((t) => ({ point: t.point!.trim() })),
        faqs: (body.faqs || [])
          .filter((f) => f.question?.trim() && f.answer?.trim())
          .map((f) => ({ question: f.question!.trim(), answer: f.answer!.trim() })),
        meta: {
          title: body.metaTitle || (body.title ? `${body.title} | THENITISHKR` : ''),
          description: body.metaDescription || body.excerpt || '',
        },
        publishToSubstack: Boolean(body.publishToSubstack),
        publishToX: Boolean(body.publishToX),
        publishToLinkedIn: Boolean(body.publishToLinkedIn),
        _status: body.publish ? 'published' : 'draft',
      } as any,
    })

    return NextResponse.json({
      ok: true,
      id: doc.id,
      slug: (doc as any).slug,
      editorUrl: `/admin/collections/articles/${doc.id}`,
      previewUrl: `/preview/${doc.id}`,
    })
  } catch (err) {
    return NextResponse.json(
      { ok: false, error: err instanceof Error ? err.message : 'Failed to save draft to CMS' },
      { status: 500 },
    )
  }
}
