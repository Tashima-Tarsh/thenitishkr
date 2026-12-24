import { NextResponse } from 'next/server'

function extractTextFromLexical(node: unknown): string {
  if (!node || typeof node !== 'object') return ''
  const n = node as Record<string, unknown>
  if (typeof n.text === 'string') return n.text
  if (Array.isArray(n.children)) {
    const joined = n.children.map(extractTextFromLexical).filter(Boolean).join(n.type === 'paragraph' ? ' ' : '\n')
    return joined
  }
  if (n.root) return extractTextFromLexical(n.root)
  return ''
}

function buildDistributionKit(data: {
  title?: string
  slug?: string
  excerpt?: string
  quickAnswer?: string
  takeaways?: Array<{ point?: string }>
  contentText?: string
}) {
  const title = (data.title || 'Untitled Investigation').trim()
  const slug = (data.slug || '').trim()
  const canonical = slug ? `https://thenitishkr.in/news/${slug}/` : 'https://thenitishkr.in/news/'
  const summary = (data.quickAnswer || data.excerpt || '').trim()
  const points = (data.takeaways || []).map((t) => t.point).filter(Boolean) as string[]

  const linkedinPost = [
    title,
    '',
    summary,
    ...(points.length ? ['', ...points.map((p) => `• ${p}`)] : []),
    '',
    `Read the full primary-source record: ${canonical}`,
    '',
    '#DigitalGovernance #ConstitutionalAccountability #PublicRecords #India',
  ].join('\n')

  const substackPost = [
    `# ${title}`,
    '',
    summary ? `> ${summary}` : '',
    '',
    points.length ? `## Key Takeaways\n${points.map((p) => `- ${p}`).join('\n')}` : '',
    '',
    data.contentText || '',
    '',
    '---',
    `Originally published with primary evidence records at [thenitishkr.in](${canonical}).`,
  ]
    .filter(Boolean)
    .join('\n')

  return {
    canonical,
    linkedinPost,
    linkedinShareUrl: `https://www.linkedin.com/sharing/share-offsite/?url=${encodeURIComponent(canonical)}`,
    substackPost,
    substackPublishUrl: 'https://thenitishkr.substack.com/publish/post',
  }
}

export async function POST(req: Request) {
  try {
    const body = (await req.json()) as {
      action?: 'humanise' | 'translate' | 'distribution'
      targetLang?: 'en-IN' | 'hi-IN'
      article?: {
        title?: string
        slug?: string
        excerpt?: string
        quickAnswer?: string
        takeaways?: Array<{ point?: string }>
        content?: unknown
      }
    }

    const article = body.article || {}
    const contentText = extractTextFromLexical(article.content)

    if (body.action === 'distribution') {
      return NextResponse.json({
        ok: true,
        ...buildDistributionKit({ ...article, contentText }),
      })
    }

    const systemPrompt =
      body.action === 'translate'
        ? `You are a bilingual investigative journalist. Translate the following article cleanly into ${
            body.targetLang === 'hi-IN' ? 'Hindi (Devanagari, natural editorial register)' : 'English (India, crisp editorial register)'
          }. Preserve all facts, dates, URLs, and citations.`
        : 'You are a senior investigative editor. Rewrite the text to remove AI clichés, passive filler, and repetitive transitions. Keep every fact, date, and citation exact. Output plain editorial prose.'

    const userPrompt = `${article.title || ''}\n\n${article.excerpt || ''}\n\n${contentText}`

    // 1. Native Amazon Bedrock Converse API (via AWS_BEARER_TOKEN_BEDROCK)
    const bedrockToken = process.env.AWS_BEARER_TOKEN_BEDROCK
    if (bedrockToken) {
      const region = process.env.BEDROCK_REGION || 'us-east-1'
      const modelId = process.env.BEDROCK_MODEL_ID || 'us.anthropic.claude-3-5-haiku-20241022-v1:0'
      const bedrockUrl = `https://bedrock-runtime.${region}.amazonaws.com/model/${encodeURIComponent(modelId)}/converse`
      const res = await fetch(bedrockUrl, {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          Authorization: `Bearer ${bedrockToken}`,
        },
        body: JSON.stringify({
          system: [{ text: systemPrompt }],
          messages: [{ role: 'user', content: [{ text: userPrompt }] }],
        }),
      })
      if (!res.ok) {
        const errText = await res.text().catch(() => '')
        return NextResponse.json({ ok: false, error: `Bedrock HTTP ${res.status}: ${errText.slice(0, 200)}` }, { status: 502 })
      }
      const json = (await res.json()) as { output?: { message?: { content?: Array<{ text?: string }> } } }
      const output = json.output?.message?.content?.[0]?.text || ''
      return NextResponse.json({ ok: true, provider: 'bedrock', output })
    }

    // 2. OpenAI-compatible fallback (NEWSROOM_AI_URL + NEWSROOM_AI_KEY)
    const aiUrl = process.env.NEWSROOM_AI_URL
    const aiKey = process.env.NEWSROOM_AI_KEY
    if (!aiUrl || !aiKey) {
      return NextResponse.json(
        {
          ok: false,
          configured: false,
          error:
            'Add AWS_BEARER_TOKEN_BEDROCK (for Amazon Bedrock) or NEWSROOM_AI_URL + NEWSROOM_AI_KEY in Cloudflare Workers → thenitishkr-cms → Variables and Secrets.',
        },
        { status: 503 },
      )
    }

    const res = await fetch(aiUrl, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        Authorization: `Bearer ${aiKey}`,
      },
      body: JSON.stringify({
        model: process.env.NEWSROOM_AI_MODEL || 'gpt-4o-mini',
        messages: [
          { role: 'system', content: systemPrompt },
          { role: 'user', content: userPrompt },
        ],
      }),
    })

    if (!res.ok) {
      return NextResponse.json({ ok: false, error: `AI provider returned HTTP ${res.status}` }, { status: 502 })
    }

    const json = (await res.json()) as { choices?: Array<{ message?: { content?: string } }> }
    const output = json.choices?.[0]?.message?.content || ''
    return NextResponse.json({ ok: true, provider: 'openai-compatible', output })
  } catch (err) {
    return NextResponse.json({ ok: false, error: (err as Error).message }, { status: 400 })
  }
}
