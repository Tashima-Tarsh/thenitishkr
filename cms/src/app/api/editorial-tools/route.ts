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

const enc = new TextEncoder()

function toHex(buf: ArrayBuffer | Uint8Array): string {
  const bytes = buf instanceof Uint8Array ? buf : new Uint8Array(buf)
  return Array.from(bytes, (b) => b.toString(16).padStart(2, '0')).join('')
}

async function sha256Hex(data: string): Promise<string> {
  return toHex(await crypto.subtle.digest('SHA-256', enc.encode(data)))
}

async function hmac(key: Uint8Array | ArrayBuffer, data: string): Promise<ArrayBuffer> {
  const raw = key instanceof Uint8Array ? new Uint8Array(key).buffer : key
  const cryptoKey = await crypto.subtle.importKey('raw', raw, { name: 'HMAC', hash: 'SHA-256' }, false, ['sign'])
  return crypto.subtle.sign('HMAC', cryptoKey, enc.encode(data))
}

async function signAwsV4Headers(opts: {
  method: string
  url: URL
  region: string
  service: string
  accessKeyId: string
  secretAccessKey: string
  sessionToken?: string
  body: string
}): Promise<Record<string, string>> {
  const amzDate = new Date().toISOString().replace(/[:-]|\.\d{3}/g, '')
  const dateStamp = amzDate.slice(0, 8)
  const payloadHash = await sha256Hex(opts.body)

  // Path segments in URL.pathname are already percent-encoded once; SigV4 requires canonical URI
  const canonicalUri = opts.url.pathname
    .split('/')
    .map((seg) => encodeURIComponent(decodeURIComponent(seg)))
    .join('/')

  const headerPairs: Array<[string, string]> = [
    ['content-type', 'application/json'],
    ['host', opts.url.host],
    ['x-amz-content-sha256', payloadHash],
    ['x-amz-date', amzDate],
  ]
  if (opts.sessionToken) {
    headerPairs.push(['x-amz-security-token', opts.sessionToken])
  }
  headerPairs.sort((a, b) => a[0].localeCompare(b[0]))

  const canonicalHeaders = headerPairs.map(([k, v]) => `${k}:${v}\n`).join('')
  const signedHeaders = headerPairs.map(([k]) => k).join(';')
  const canonicalRequest = [opts.method, canonicalUri, '', canonicalHeaders, signedHeaders, payloadHash].join('\n')

  const scope = `${dateStamp}/${opts.region}/${opts.service}/aws4_request`
  const stringToSign = ['AWS4-HMAC-SHA256', amzDate, scope, await sha256Hex(canonicalRequest)].join('\n')

  const kDate = await hmac(enc.encode(`AWS4${opts.secretAccessKey}`), dateStamp)
  const kRegion = await hmac(kDate, opts.region)
  const kService = await hmac(kRegion, opts.service)
  const kSigning = await hmac(kService, 'aws4_request')
  const signature = toHex(await hmac(kSigning, stringToSign))

  const headers: Record<string, string> = {
    'Content-Type': 'application/json',
    'x-amz-date': amzDate,
    'x-amz-content-sha256': payloadHash,
    Authorization: `AWS4-HMAC-SHA256 Credential=${opts.accessKeyId}/${scope}, SignedHeaders=${signedHeaders}, Signature=${signature}`,
  }
  if (opts.sessionToken) {
    headers['x-amz-security-token'] = opts.sessionToken
  }
  return headers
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

    const region = process.env.BEDROCK_REGION || 'us-east-1'
    const modelId = process.env.BEDROCK_MODEL_ID || 'us.amazon.nova-pro-v1:0'
    const bedrockUrl = new URL(`https://bedrock-runtime.${region}.amazonaws.com/model/${encodeURIComponent(modelId)}/converse`)
    const bedrockPayload = JSON.stringify({
      system: [{ text: systemPrompt }],
      messages: [{ role: 'user', content: [{ text: userPrompt }] }],
    })

    // 1. Native Amazon Bedrock Converse API via AWS IAM SigV4 (AWS_ACCESS_KEY_ID + AWS_SECRET_ACCESS_KEY)
    const accessKeyId = process.env.AWS_ACCESS_KEY_ID
    const secretAccessKey = process.env.AWS_SECRET_ACCESS_KEY
    if (accessKeyId && secretAccessKey) {
      const headers = await signAwsV4Headers({
        method: 'POST',
        url: bedrockUrl,
        region,
        service: 'bedrock',
        accessKeyId,
        secretAccessKey,
        sessionToken: process.env.AWS_SESSION_TOKEN,
        body: bedrockPayload,
      })
      const res = await fetch(bedrockUrl.toString(), { method: 'POST', headers, body: bedrockPayload })
      if (!res.ok) {
        const errText = await res.text().catch(() => '')
        return NextResponse.json({ ok: false, error: `Bedrock HTTP ${res.status}: ${errText.slice(0, 240)}` }, { status: 502 })
      }
      const json = (await res.json()) as { output?: { message?: { content?: Array<{ text?: string }> } } }
      const output = json.output?.message?.content?.[0]?.text || ''
      return NextResponse.json({ ok: true, provider: 'bedrock-sigv4', modelId, output })
    }

    // 2. Native Amazon Bedrock Converse API via Bearer API Key (AWS_BEARER_TOKEN_BEDROCK)
    const bedrockToken = process.env.AWS_BEARER_TOKEN_BEDROCK
    if (bedrockToken) {
      const res = await fetch(bedrockUrl.toString(), {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          Authorization: `Bearer ${bedrockToken}`,
        },
        body: bedrockPayload,
      })
      if (!res.ok) {
        const errText = await res.text().catch(() => '')
        return NextResponse.json({ ok: false, error: `Bedrock HTTP ${res.status}: ${errText.slice(0, 240)}` }, { status: 502 })
      }
      const json = (await res.json()) as { output?: { message?: { content?: Array<{ text?: string }> } } }
      const output = json.output?.message?.content?.[0]?.text || ''
      return NextResponse.json({ ok: true, provider: 'bedrock-bearer', modelId, output })
    }

    // 3. OpenAI-compatible fallback (NEWSROOM_AI_URL + NEWSROOM_AI_KEY)
    const aiUrl = process.env.NEWSROOM_AI_URL
    const aiKey = process.env.NEWSROOM_AI_KEY
    if (!aiUrl || !aiKey) {
      return NextResponse.json(
        {
          ok: false,
          configured: false,
          error:
            'Add AWS_ACCESS_KEY_ID + AWS_SECRET_ACCESS_KEY (for Amazon Bedrock) or NEWSROOM_AI_URL + NEWSROOM_AI_KEY in Cloudflare Workers → thenitishkr-cms → Variables and Secrets.',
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
        temperature: 0.4,
      }),
    })

    if (!res.ok) {
      const errText = await res.text().catch(() => '')
      return NextResponse.json({ ok: false, error: `AI provider HTTP ${res.status}: ${errText.slice(0, 200)}` }, { status: 502 })
    }

    const json = (await res.json()) as { choices?: Array<{ message?: { content?: string } }> }
    const output = json.choices?.[0]?.message?.content || ''
    return NextResponse.json({ ok: true, provider: 'openai-compatible', output })
  } catch (err) {
    return NextResponse.json(
      { ok: false, error: err instanceof Error ? err.message : 'Editorial tool failed' },
      { status: 500 },
    )
  }
}
