import { NextResponse } from 'next/server'
import { getAwsCredentials } from '../../../lib/awsCreds'

const STOP_WORDS = new Set([
  'the', 'and', 'for', 'that', 'this', 'with', 'from', 'have', 'been', 'were', 'they', 'their', 'what', 'when',
  'where', 'which', 'while', 'about', 'after', 'before', 'under', 'over', 'into', 'than', 'then', 'them', 'these',
  'those', 'there', 'would', 'could', 'should', 'being', 'between', 'through', 'during', 'because', 'against',
  'india', 'indian', 'news', 'article', 'report', 'public', 'said', 'also', 'more', 'most', 'very', 'some', 'such',
])

function extractTextFromLexical(node: unknown): string {
  if (!node || typeof node !== 'object') return ''
  const n = node as Record<string, unknown>
  if (typeof n.text === 'string') return n.text
  if (Array.isArray(n.children)) {
    return n.children.map(extractTextFromLexical).filter(Boolean).join(n.type === 'paragraph' ? ' ' : '\n')
  }
  if (n.root) return extractTextFromLexical(n.root)
  return ''
}

function countLexicalHeadingsAndLinks(node: unknown, counts = { headings: 0, links: 0 }): { headings: number; links: number } {
  if (!node || typeof node !== 'object') return counts
  const n = node as Record<string, unknown>
  if (n.type === 'heading') counts.headings++
  if (n.type === 'link' || n.type === 'autolink') counts.links++
  if (Array.isArray(n.children)) {
    for (const child of n.children) countLexicalHeadingsAndLinks(child, counts)
  }
  if (n.root) countLexicalHeadingsAndLinks(n.root, counts)
  return counts
}

function extractKeywordsAndHashtags(text: string, limit = 8): { keywords: string[]; hashtags: string[] } {
  const freq = new Map<string, number>()
  const words = text
    .toLowerCase()
    .replace(/https?:\/\/\S+/g, ' ')
    .replace(/[^\p{L}\p{N}\s]/gu, ' ')
    .split(/\s+/)
    .filter((w) => w.length >= 4 && !STOP_WORDS.has(w) && !/^\d+$/.test(w))

  for (const w of words) {
    freq.set(w, (freq.get(w) || 0) + 1)
  }

  const keywords = [...freq.entries()]
    .sort((a, b) => b[1] - a[1])
    .slice(0, limit)
    .map(([w]) => w)

  const hashtags = keywords
    .slice(0, 5)
    .map((w) => `#${w.charAt(0).toUpperCase()}${w.slice(1)}`)

  return { keywords, hashtags }
}

function decodeXmlEntities(str: string): string {
  return str
    .replace(/<!\[CDATA\[([\s\S]*?)\]\]>/g, '$1')
    .replace(/&amp;/g, '&')
    .replace(/&lt;/g, '<')
    .replace(/&gt;/g, '>')
    .replace(/&quot;/g, '"')
    .replace(/&#39;/g, "'")
    .trim()
}

function runSeoAeoGeoAudit(article: {
  title?: string
  slug?: string
  excerpt?: string
  quickAnswer?: string
  articleType?: string
  language?: string
  takeaways?: Array<{ point?: string }>
  faqs?: Array<{ question?: string; answer?: string }>
  sources?: Array<{ title?: string; url?: string; organization?: string }>
  content?: unknown
}) {
  const title = (article.title || '').trim()
  const slug = (article.slug || '').trim()
  const excerpt = (article.excerpt || '').trim()
  const quickAnswer = (article.quickAnswer || '').trim()
  const contentText = extractTextFromLexical(article.content)
    const seoEngineUrl = (process.env.SEO_ENGINE_URL || 'https://thenitishkr-seo-engine.vercel.app').replace(/\/$/, '').trim()
  const { headings, links } = countLexicalHeadingsAndLinks(article.content)
  const wordCount = contentText ? contentText.split(/\s+/).length : 0
  const quickWords = quickAnswer ? quickAnswer.split(/\s+/).length : 0
  const takeaways = (article.takeaways || []).filter((t) => t.point?.trim())
  const faqs = (article.faqs || []).filter((f) => f.question?.trim() && f.answer?.trim())
  const sources = (article.sources || []).filter((s) => s.title?.trim() && s.url?.trim())
  const numericFacts = (contentText.match(/\b\d+(?:[.,]\d+)?%?\b/g) || []).length

  const checks: Array<{ pillar: 'SEO' | 'AEO' | 'GEO'; label: string; passed: boolean; detail: string; weight: number }> = [
    { pillar: 'SEO', label: 'Headline length (40–70 chars)', passed: title.length >= 40 && title.length <= 70, detail: `${title.length} chars`, weight: 10 },
    { pillar: 'SEO', label: 'Clean URL slug', passed: /^[a-z0-9-]+$/.test(slug) && slug.length >= 5, detail: slug || 'missing', weight: 10 },
    { pillar: 'SEO', label: 'Meta description / excerpt (110–165 chars)', passed: excerpt.length >= 110 && excerpt.length <= 165, detail: `${excerpt.length} chars`, weight: 10 },
    { pillar: 'SEO', label: 'Body depth (>= 350 words)', passed: wordCount >= 350, detail: `${wordCount} words`, weight: 10 },
    { pillar: 'SEO', label: 'Structured subheadings (>= 2)', passed: headings >= 2, detail: `${headings} headings`, weight: 10 },
    { pillar: 'AEO', label: 'Direct Quick Answer (35–65 words)', passed: quickWords >= 35 && quickWords <= 65, detail: `${quickWords} words`, weight: 15 },
    { pillar: 'AEO', label: 'Key Takeaways (>= 3)', passed: takeaways.length >= 3, detail: `${takeaways.length} takeaways`, weight: 10 },
    { pillar: 'AEO', label: 'FAQPage Q&As (>= 2)', passed: faqs.length >= 2, detail: `${faqs.length} FAQs`, weight: 10 },
    { pillar: 'GEO', label: 'Primary Evidence Sources (>= 2)', passed: sources.length >= 2, detail: `${sources.length} sources`, weight: 10 },
    { pillar: 'GEO', label: 'Verifiable numeric/link density', passed: numericFacts >= 3 || links >= 2, detail: `${numericFacts} numbers, ${links} links`, weight: 5 },
  ]

  const score = checks.reduce((sum, c) => sum + (c.passed ? c.weight : 0), 0)
  const { keywords, hashtags } = extractKeywordsAndHashtags(`${title} ${excerpt} ${contentText}`)
  const canonical = slug ? `https://thenitishkr.in/news/${slug}/` : 'https://thenitishkr.in/news/'

  const jsonLd = {
    '@context': 'https://schema.org',
    '@graph': [
      {
        '@type': article.articleType || 'NewsArticle',
        headline: title,
        description: excerpt,
        inLanguage: article.language || 'en-IN',
        mainEntityOfPage: canonical,
        keywords: keywords.join(', '),
        citation: sources.map((s) => s.url),
      },
      ...(faqs.length
        ? [
            {
              '@type': 'FAQPage',
              mainEntity: faqs.map((f) => ({
                '@type': 'Question',
                name: f.question,
                acceptedAnswer: { '@type': 'Answer', text: f.answer },
              })),
            },
          ]
        : []),
    ],
  }

  return {
    score,
    wordCount,
    checks,
    keywords,
    hashtags,
    llmsTxtEntry: `- [${title || 'Untitled'}](${canonical}): ${quickAnswer || excerpt}`,
    jsonLd: JSON.stringify(jsonLd, null, 2),
  }
}

async function fetchLiveTrends(topicText: string) {
  const feeds = [
    { name: 'Google Trends (India)', url: 'https://trends.google.com/trending/rss?geo=IN' },
    { name: 'Google News (India)', url: 'https://news.google.com/rss?hl=en-IN&gl=IN&ceid=IN:en' },
  ]

  const items: Array<{ source: string; title: string; link: string }> = []
  await Promise.all(
    feeds.map(async (feed) => {
      try {
        const res = await fetch(feed.url, {
          headers: { 'User-Agent': 'THENITISHKR-CMS/1.0' },
          signal: AbortSignal.timeout(6000),
        })
        if (!res.ok) return
        const xml = await res.text()
        const itemMatches = xml.match(/<item>[\s\S]*?<\/item>/g) || []
        for (const block of itemMatches.slice(0, 8)) {
          const tMatch = block.match(/<title>([\s\S]*?)<\/title>/)
          const lMatch = block.match(/<link>([\s\S]*?)<\/link>/)
          const title = tMatch ? decodeXmlEntities(tMatch[1]) : ''
          const link = lMatch ? decodeXmlEntities(lMatch[1]) : ''
          if (title) items.push({ source: feed.name, title, link })
        }
      } catch {
        // Non-blocking per feed
      }
    }),
  )

  const combinedText = `${topicText} ${items.map((i) => i.title).join(' ')}`
  const { keywords, hashtags } = extractKeywordsAndHashtags(combinedText, 10)
  return { items: items.slice(0, 14), keywords, hashtags }
}

async function inspectCompetitorUrl(targetUrl: string) {
  let parsed: URL
  try {
    parsed = new URL(targetUrl)
    if (!['http:', 'https:'].includes(parsed.protocol)) {
      throw new Error('Only http/https URLs are supported')
    }
  } catch {
    return { error: 'Invalid URL. Include https://...' }
  }

  const res = await fetch(parsed.toString(), {
    headers: { 'User-Agent': 'Mozilla/5.0 (compatible; THENITISHKR-Inspector/1.0)' },
    signal: AbortSignal.timeout(8000),
  })
  if (!res.ok) {
    return { error: `HTTP ${res.status} fetching ${parsed.hostname}` }
  }
  const html = await res.text()
  const title = (html.match(/<title[^>]*>([\s\S]*?)<\/title>/i)?.[1] || '').replace(/\s+/g, ' ').trim()
  const metaDesc =
    html.match(/<meta[^>]+name=["']description["'][^>]+content=["']([^"']*)["']/i)?.[1] ||
    html.match(/<meta[^>]+content=["']([^"']*)["'][^>]+name=["']description["']/i)?.[1] ||
    ''
  const canonical = html.match(/<link[^>]+rel=["']canonical["'][^>]+href=["']([^"']*)["']/i)?.[1] || ''
  const h1s = [...html.matchAll(/<h1[^>]*>([\s\S]*?)<\/h1>/gi)].map((m) => m[1].replace(/<[^>]+>/g, '').trim()).filter(Boolean)
  const h2s = [...html.matchAll(/<h2[^>]*>([\s\S]*?)<\/h2>/gi)].map((m) => m[1].replace(/<[^>]+>/g, '').trim()).filter(Boolean)
  const hasJsonLd = /application\/ld\+json/i.test(html)
  const plainText = html.replace(/<script[\s\S]*?<\/script>/gi, ' ').replace(/<style[\s\S]*?<\/style>/gi, ' ').replace(/<[^>]+>/g, ' ').replace(/\s+/g, ' ').trim()
  const wordCount = plainText ? plainText.split(/\s+/).length : 0

  const outboundDomains = new Set<string>()
  for (const m of html.matchAll(/href=["'](https?:\/\/[^"'/]+)/gi)) {
    try {
      const host = new URL(m[1]).hostname
      if (host !== parsed.hostname) outboundDomains.add(host)
    } catch {
      // ignore
    }
  }

  return {
    url: parsed.toString(),
    title,
    metaDesc,
    canonical,
    hasJsonLd,
    wordCount,
    h1s: h1s.slice(0, 3),
    h2s: h2s.slice(0, 10),
    outboundDomains: [...outboundDomains].slice(0, 15),
  }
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
  const { hashtags } = extractKeywordsAndHashtags(`${title} ${summary} ${data.contentText || ''}`)
  const tagLine = ['#DigitalGovernance', '#PublicRecords', '#India', ...hashtags].slice(0, 6).join(' ')

  const linkedinPost = [
    title,
    '',
    summary,
    ...(points.length ? ['', ...points.map((p) => `• ${p}`)] : []),
    '',
    `Read the full primary-source record: ${canonical}`,
    '',
    tagLine,
  ].join('\n')

  const xThread = [
    `1/ ${title}\n\n${summary.slice(0, 160)}`,
    ...(points.slice(0, 3).map((pt, i) => `${i + 2}/ ${pt}`)),
    `${Math.min(points.length, 3) + 2}/ Full primary-source record & evidence:\n${canonical}\n\n${tagLine}`,
  ].join('\n\n---\n\n')

  const instagramKit = [
    '=== INSTAGRAM CAROUSEL (5 SLIDES) ===',
    `Slide 1 (Hook): ${title}`,
    `Slide 2 (Context): ${summary.slice(0, 180)}`,
    ...(points.slice(0, 2).map((pt, i) => `Slide ${i + 3} (Finding): ${pt}`)),
    `Slide 5 (CTA): Read the full evidence record at thenitishkr.in (link in bio)`,
    '',
    '=== 30s REELS / SHORTS SCRIPT ===',
    `[0-4s HOOK] ${title}`,
    `[4-22s EVIDENCE] ${summary} ${points.slice(0, 2).join(' ')}`,
    `[22-30s CTA] Full primary documents are linked at thenitishkr.in. Follow for more.`,
    '',
    '=== CAPTION ===',
    `${title}\n\n${summary}\n\n${tagLine} #Journalism #IndiaNews`,
  ].join('\n')

  const facebookPost = [
    title,
    '',
    summary,
    ...(points.length ? ['', ...points.slice(0, 3).map((p) => `• ${p}`)] : []),
    '',
    'What is your view on this? Read the full primary-source report:',
    canonical,
  ].join('\n')

  const xPost = [`${title}`, '', summary.slice(0, 140), '', canonical, tagLine].filter(Boolean).join('\n')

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
    xPost,
    xShareUrl: `https://twitter.com/intent/tweet?text=${encodeURIComponent(xPost)}`,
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

  // Non-S3 AWS services (including Bedrock) require double-encoding of URI path segments in SigV4
  const canonicalUri = opts.url.pathname
    .split('/')
    .map((seg) => encodeURIComponent(seg))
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
      action?: 'humanise' | 'translate' | 'distribution' | 'audit' | 'trends' | 'inspect_url' | 'viral_score' | 'auto_build'
      targetLang?: 'en-IN' | 'hi-IN'
      targetUrl?: string
      article?: {
        title?: string
        slug?: string
        excerpt?: string
        quickAnswer?: string
        articleType?: string
        language?: string
        takeaways?: Array<{ point?: string }>
        faqs?: Array<{ question?: string; answer?: string }>
        sources?: Array<{ title?: string; url?: string; organization?: string }>
        content?: unknown
      }
    }

    const article = body.article || {}
    const contentText = extractTextFromLexical(article.content)
    const seoEngineUrl = (process.env.SEO_ENGINE_URL || 'https://thenitishkr-seo-engine.vercel.app').replace(/\/$/, '')

    if (body.action === 'audit') {
      const audit = runSeoAeoGeoAudit(article)
      try {
        const res = await fetch(`${seoEngineUrl}/api/keywords`, {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({ text: `${article.title || ''}\n${article.excerpt || ''}\n${contentText}`, lang: article.language || 'en' }),
          signal: AbortSignal.timeout(5000),
        })
        if (res.ok) {
          const py = (await res.json()) as { keywords?: Array<{ phrase: string }>; hashtags?: string[] }
          if (Array.isArray(py.keywords) && py.keywords.length) {
            audit.keywords = py.keywords.map((k) => k.phrase)
          }
          if (Array.isArray(py.hashtags) && py.hashtags.length) {
            audit.hashtags = py.hashtags
          }
        }
      } catch {
        // Fallback to built-in Worker extractor
      }
      return NextResponse.json({ ok: true, audit })
    }

    if (body.action === 'trends') {
      try {
        const q = encodeURIComponent((article.title || '').slice(0, 80))
        const res = await fetch(`${seoEngineUrl}/api/trends?geo=IN&q=${q}`, {
          signal: AbortSignal.timeout(6000),
        })
        if (res.ok) {
          const py = (await res.json()) as { items?: Array<{ source: string; title: string; link: string }>; keywords?: string[]; hashtags?: string[] }
          if (Array.isArray(py.items) && py.items.length) {
            return NextResponse.json({ ok: true, engine: 'vercel-yake', trends: py })
          }
        }
      } catch {
        // Fallback to built-in Worker trends
      }
      const trends = await fetchLiveTrends(`${article.title || ''} ${article.excerpt || ''}`)
      return NextResponse.json({ ok: true, trends })
    }

    if (body.action === 'inspect_url') {
      try {
        const res = await fetch(`${seoEngineUrl}/api/extract`, {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({ url: body.targetUrl || '' }),
          signal: AbortSignal.timeout(8000),
        })
        if (res.ok) {
          const py = await res.json()
          return NextResponse.json({ ok: true, engine: 'vercel-trafilatura', inspection: py })
        }
      } catch {
        // Fallback to built-in Worker inspector
      }
      const inspection = await inspectCompetitorUrl(body.targetUrl || '')
      if ('error' in inspection) {
        return NextResponse.json({ ok: false, error: inspection.error }, { status: 400 })
      }
      return NextResponse.json({ ok: true, inspection })
    }

    if (body.action === 'viral_score') {
      try {
        const res = await fetch(`${seoEngineUrl}/api/viral-score`, {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({
            title: article.title || '',
            excerpt: article.excerpt || '',
            quick_answer: article.quickAnswer || '',
            has_image: true,
          }),
          signal: AbortSignal.timeout(5000),
        })
        if (res.ok) {
          const viral = await res.json()
          return NextResponse.json({ ok: true, viral })
        }
      } catch {
        // Fallback below
      }
      return NextResponse.json({
        ok: true,
        viral: {
          viralScore: 65,
          sentiment: { label: 'neutral', compound: 0 },
          signals: ['Fallback scorer active — connect Vercel seo-engine for VADER sentiment'],
          xTip: 'Keep the main post link-free and place the article URL in the reply tweet.',
        },
      })
    }

    if (body.action === 'distribution') {
      return NextResponse.json({
        ok: true,
        ...buildDistributionKit({ ...article, contentText }),
      })
    }

    const isAutoBuild = body.action === 'auto_build'
    const systemPrompt = isAutoBuild
      ? `You are a senior investigative newsroom editor & SEO/AEO/GEO architect. Convert the user's raw plain text into a complete, humanised, publication-ready investigative article in ${
          body.targetLang === 'hi-IN' ? 'Hindi (Devanagari)' : 'English (India)'
        }. Return ONLY valid JSON (no markdown fences) matching this exact schema:
{"title":"45-65 char compelling headline","slug":"lowercase-kebab-case-slug","excerpt":"125-155 char Google meta description","quickAnswer":"45-60 word direct answer to the core question","metaTitle":"Title | THENITISHKR","metaDescription":"125-155 char meta description","sections":[{"heading":"H2 subheading","paragraphs":["Paragraph 1...","Paragraph 2..."]}],"takeaways":[{"point":"Takeaway 1"},{"point":"Takeaway 2"},{"point":"Takeaway 3"}],"faqs":[{"question":"Question 1?","answer":"Answer 1"},{"question":"Question 2?","answer":"Answer 2"}]}
Rules: Preserve all facts, numbers, dates, and names from the input. Write at least 3 sections and >=380 words total. Remove AI clichés.`
      : body.action === 'translate'
        ? `You are a bilingual investigative journalist. Translate the following article cleanly into ${
            body.targetLang === 'hi-IN' ? 'Hindi (Devanagari, natural editorial register)' : 'English (India, crisp editorial register)'
          }. Preserve all facts, dates, URLs, and citations.`
        : 'You are a senior investigative editor. Rewrite the text to remove AI clichés, passive filler, and repetitive transitions. Keep every fact, date, and citation exact. Output plain editorial prose.'

    const userPrompt = isAutoBuild
      ? (contentText || article.excerpt || article.title || '')
      : `${article.title || ''}\n\n${article.excerpt || ''}\n\n${contentText}`

    const region = process.env.BEDROCK_REGION || 'us-east-1'
    const modelId = process.env.BEDROCK_MODEL_ID || 'us.amazon.nova-pro-v1:0'
    const bedrockUrl = new URL(`https://bedrock-runtime.${region}.amazonaws.com/model/${encodeURIComponent(modelId)}/converse`)
    const bedrockPayload = JSON.stringify({
      system: [{ text: systemPrompt }],
      messages: [{ role: 'user', content: [{ text: userPrompt }] }],
      inferenceConfig: { maxTokens: 8192, temperature: 0.4 },
    })


    async function finalizeAiOutput(output: string, provider: string): Promise<Response> {
      if (!isAutoBuild) {
        return NextResponse.json({ ok: true, provider, output })
      }
      const cleaned = output.replace(/^\s*```(?:json)?/i, '').replace(/```\s*$/i, '').trim()
      let built: any
      try {
        built = JSON.parse(cleaned)
      } catch {
        const m = cleaned.match(/\{[\s\S]*\}/)
        if (m) {
          try {
            built = JSON.parse(m[0])
          } catch {
            built = null
          }
        }
        if (!built) {
          const lines = cleaned.split(/\r?\n/).map((l: string) => l.trim()).filter(Boolean)
          const firstHeading = (lines[0] || 'Untitled Article').replace(/^#+\s*/, '').slice(0, 120)
          const slug = firstHeading.toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '').slice(0, 80) || ('draft-' + Date.now())
          const blocks = cleaned.split(/\n{2,}/).map((b: string) => b.trim()).filter(Boolean)
          const sections: Array<{ heading: string; paragraphs: string[] }> = []
          let currentHeading = 'Key Findings'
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
          if (!sections.length) sections.push({ heading: firstHeading, paragraphs: [cleaned] })
          const firstPara = (sections[0]?.paragraphs?.[0] || cleaned).replace(/\s+/g, ' ').trim()
          built = {
            title: firstHeading,
            slug,
            excerpt: firstPara.slice(0, 155),
            quickAnswer: firstPara.slice(0, 260),
            metaTitle: firstHeading + ' | THENITISHKR',
            metaDescription: firstPara.slice(0, 155),
            sections,
            takeaways: sections.slice(0, 3).map((sec) => ({ point: sec.heading })),
            faqs: [],
          }
        }
      }
      const fullText = (built.sections || []).map((s: any) => `${s.heading}\n${(s.paragraphs || []).join('\n')}`).join('\n\n')
      const [kwRes, viralRes] = await Promise.all([
        fetch(`${seoEngineUrl}/api/keywords`, {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({ text: `${built.title || ''}\n${built.excerpt || ''}\n${fullText}`, lang: body.targetLang === 'hi-IN' ? 'hi' : 'en' }),
          signal: AbortSignal.timeout(5000),
        }).then((r): Promise<Record<string, any> | null> => (r.ok ? (r.json() as Promise<Record<string, any>>) : Promise.resolve(null))).catch((): null => null),
        fetch(`${seoEngineUrl}/api/viral-score`, {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({ title: built.title || '', excerpt: built.excerpt || '', quick_answer: built.quickAnswer || '', has_image: true }),
          signal: AbortSignal.timeout(5000),
        }).then((r): Promise<Record<string, any> | null> => (r.ok ? (r.json() as Promise<Record<string, any>>) : Promise.resolve(null))).catch((): null => null),
      ])
      return NextResponse.json({
        ok: true,
        provider,
        built,
        keywords: kwRes?.keywords || [],
        hashtags: kwRes?.hashtags || [],
        viral: viralRes || null,
      })
    }

    // 1. Native Amazon Bedrock Converse API via AWS IAM SigV4 (AWS_ACCESS_KEY_ID + AWS_SECRET_ACCESS_KEY)
    const awsCreds = await getAwsCredentials()
    if (awsCreds) {
      const headers = await signAwsV4Headers({
        method: 'POST',
        url: bedrockUrl,
        region,
        service: 'bedrock',
        accessKeyId: awsCreds.accessKeyId,
        secretAccessKey: awsCreds.secretAccessKey,
        sessionToken: awsCreds.sessionToken,
        body: bedrockPayload,
      })
      const res = await fetch(bedrockUrl.toString(), { method: 'POST', headers, body: bedrockPayload })
      if (!res.ok) {
        const errText = await res.text().catch(() => '')
        return NextResponse.json({ ok: false, error: `Bedrock HTTP ${res.status}: ${errText.slice(0, 240)}` }, { status: 502 })
      }
      const json = (await res.json()) as { output?: { message?: { content?: Array<{ text?: string }> } } }
      const output = json.output?.message?.content?.[0]?.text || ''
      return finalizeAiOutput(output, 'bedrock-sigv4')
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
      return finalizeAiOutput(output, 'bedrock-bearer')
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
    return finalizeAiOutput(output, 'openai-compatible')
  } catch (err) {
    return NextResponse.json(
      { ok: false, error: err instanceof Error ? err.message : 'Editorial tool failed' },
      { status: 500 },
    )
  }
}
