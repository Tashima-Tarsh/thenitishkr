export const SITE = 'https://thenitishkr.in';
export const MARKER = 'newsroom-record';
export const LOGO_URL = `${SITE}/assets/brand/thenitishkr-logo.png`;
export const PORTRAIT_URL = `${SITE}/assets/images/portrait-1.png`;
export const DEFAULT_OG_IMAGE = `${SITE}/assets/images/og/intelligence.png`;
export const SECTIONS = ['Investigation', 'Governance', 'Digital Rights', 'DISHA', 'Court Record', 'Analysis', 'Opinion'];

export const escape = value => String(value).replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
const json = value => JSON.stringify(value).replace(/</g, '\\u003c');
const slugPattern = /^[a-z0-9]+(?:-[a-z0-9]+)*$/;
const text = (value, name, min, max) => {
  if (typeof value !== 'string' || value.trim().length < min || value.trim().length > max) {
    throw new Error(`${name}: use ${min}–${max} characters.`);
  }
  return value.trim();
};
const optionalText = (value, name, max) => {
  if (value === undefined || value === null || String(value).trim() === '') return '';
  const trimmed = String(value).trim();
  if (trimmed.length > max) throw new Error(`${name}: max ${max} characters.`);
  return trimmed;
};

export function validateSlug(slug) {
  if (typeof slug !== 'string' || slug.length > 100 || !slugPattern.test(slug)) {
    throw new Error('Use a lowercase URL slug with letters, numbers and hyphens.');
  }
  return slug;
}

function httpsURL(value, name) {
  const url = new URL(text(value, name, 8, 2000));
  if (url.protocol !== 'https:' || url.username || url.password) {
    throw new Error(`${name}: use a public HTTPS URL.`);
  }
  return url.href;
}

export function wordCount(body) {
  return String(body || '').trim().split(/\s+/).filter(Boolean).length;
}

export function readingMinutes(body) {
  return Math.max(1, Math.round(wordCount(body) / 210));
}

export function validateArticle(input) {
  const slug = validateSlug(input.slug);
  const title = text(input.title, 'Headline', 5, 180);
  const seoTitle = text(input.seoTitle || title, 'SEO title', 5, 60);
  const description = text(input.description, 'Search summary', 20, 160);
  if (escape(seoTitle).length > 60 || escape(description).length > 160) {
    throw new Error('SEO title or summary exceeds the existing site audit limit after HTML escaping.');
  }
  const body = text(input.body, 'Article body', 80, 80000);
  if (!['en-IN', 'hi-IN'].includes(input.lang)) throw new Error('Select English or Hindi.');
  if (!['NewsArticle', 'AnalysisNewsArticle', 'OpinionNewsArticle'].includes(input.type)) throw new Error('Invalid article type.');
  if (!Array.isArray(input.sources) || !input.sources.length || input.sources.length > 30) {
    throw new Error('Provide 1–30 evidence/source URLs.');
  }
  const sources = input.sources.map((s, i) => ({
    title: text(s.title, `Source ${i + 1} label`, 2, 180),
    url: httpsURL(s.url, `Source ${i + 1}`),
  }));
  const image = input.image ? httpsURL(input.image, 'Cover') : '';
  const alt = image ? text(input.alt, 'Cover description', 5, 250) : '';
  const imageWidth = image ? Number(input.imageWidth) : 0;
  const imageHeight = image ? Number(input.imageHeight) : 0;
  if (image && ![imageWidth, imageHeight].every(n => Number.isInteger(n) && n > 0 && n <= 10000)) {
    throw Error('Enter the actual cover image width and height.');
  }
  const translation = input.translation ? validateSlug(input.translation) : '';
  if (translation === slug) throw new Error('Translation must have a different slug.');

  const section = SECTIONS.includes(input.section) ? input.section : 'Investigation';
  const tags = Array.isArray(input.tags)
    ? input.tags.map(t => String(t).trim()).filter(t => t && t.length <= 40).slice(0, 8)
    : typeof input.tags === 'string'
      ? input.tags.split(',').map(t => t.trim()).filter(t => t && t.length <= 40).slice(0, 8)
      : [];
  const quickAnswer = optionalText(input.quickAnswer, 'Quick answer', 420);
  const takeaways = Array.isArray(input.takeaways)
    ? input.takeaways.map(t => String(t).trim()).filter(t => t && t.length <= 240).slice(0, 6)
    : typeof input.takeaways === 'string'
      ? input.takeaways.split('\n').map(t => t.replace(/^[-*•]\s*/, '').trim()).filter(t => t && t.length <= 240).slice(0, 6)
      : [];
  const faqs = Array.isArray(input.faqs)
    ? input.faqs
        .map(item => ({
          question: String(item?.question || '').trim().slice(0, 220),
          answer: String(item?.answer || '').trim().slice(0, 700),
        }))
        .filter(item => item.question && item.answer)
        .slice(0, 8)
    : [];
  const updateNote = optionalText(input.updateNote, 'Update or correction note', 500);

  return {
    slug, title, seoTitle, description, body, lang: input.lang, type: input.type,
    sources, image, alt, imageWidth, imageHeight, translation,
    section, tags, quickAnswer, takeaways, faqs, updateNote,
  };
}

const AI_TELL_PATTERNS = [
  { rx: /\b(delve|tapestry|underscore[sd]?|pivotal|robust|leverage[sd]?|seamless(?:ly)?|multifaceted|holistic|synergy|empower[sd]?|beacon|testament|paradigm|ever-evolving|fast-paced|it is worth noting|in today's)\b/gi, label: 'AI-style buzzword' },
  { rx: /\b(this page (?:explains|records|presents|connects)|this analysis asks|this brief records)\b/gi, label: 'meta-framing opener' },
  { rx: /\bnot only\b[\s\S]{0,80}\bbut also\b/gi, label: 'template "not only... but also"' },
];

export function auditArticle(input) {
  const a = validateArticle(input);
  const words = wordCount(a.body);
  const h2Count = (a.body.match(/^##\s+\S/gm) || []).length;
  const h3Count = (a.body.match(/^###\s+\S/gm) || []).length;
  const paragraphs = a.body.split(/\n\s*\n/).map(b => b.trim()).filter(b => b && !b.startsWith('#') && !b.startsWith('>'));
  const longParas = paragraphs.filter(p => p.split(/\s+/).length > 110).length;
  const buzzwordHits = [];
  for (const { rx } of AI_TELL_PATTERNS) {
    const matches = a.body.match(rx) || [];
    for (const m of matches) {
      const lower = m.toLowerCase();
      if (!buzzwordHits.includes(lower)) buzzwordHits.push(lower);
    }
  }
  const hasStrongHook = /\d|why|how|who|inside|exposed|missing|unanswered|court|rti|supreme|pmo|data|report|leak/i.test(a.title);
  const discoverImageOk = Boolean(a.image && a.alt && a.imageWidth >= 1200 && a.imageWidth > a.imageHeight);
  const hasInlineLink = /\[[^\]]+\]\(https:\/\/[^)]+\)/.test(a.body);

  return [
    { label: `SEO title length (${a.seoTitle.length}/60; target 30–60)`, ok: a.seoTitle.length >= 30 && a.seoTitle.length <= 60 },
    { label: `Search summary length (${a.description.length}/160; target 80–160)`, ok: a.description.length >= 80 && a.description.length <= 160 },
    { label: `Headline hook (specific fact, number, question or conflict; ${a.title.length} chars)`, ok: hasStrongHook && a.title.length <= 95 },
    { label: `Depth (${words} words · ${readingMinutes(a.body)} min read; target 600+)`, ok: words >= 600 },
    { label: `Structure (${h2Count} H2, ${h3Count} H3; use H2 sections & H3 breaks for long reads)`, ok: h2Count >= 2 && (words < 1200 || h3Count >= 1) },
    { label: `Discover cover image (${a.image ? `${a.imageWidth}×${a.imageHeight}` : 'missing'}; target ≥ 1200px wide landscape)`, ok: discoverImageOk },
    { label: 'AEO Quick Answer or Key Takeaways included', ok: Boolean(a.quickAnswer || a.takeaways.length >= 2) },
    { label: `AEO FAQs (${a.faqs.length}; 2+ Q&As enable FAQPage schema)`, ok: a.faqs.length >= 2 },
    { label: 'Inline HTTPS source or internal links inside article body', ok: hasInlineLink },
    { label: `Human voice check${buzzwordHits.length ? ` (replace: ${buzzwordHits.slice(0, 4).join(', ')})` : ' (no LLM tell-phrases detected)'}`, ok: buzzwordHits.length === 0 },
    { label: `Paragraph pacing (${longParas} paragraphs over 110 words)`, ok: longParas === 0 },
    { label: `Primary sources attached (${a.sources.length}; verify accuracy manually)`, ok: a.sources.length > 0 },
  ];
}

function inlineMarkdown(raw) {
  let out = escape(raw);
  // Inline code first (no formatting inside code).
  const codes = [];
  out = out.replace(/`([^`]+)`/g, (_, code) => {
    const idx = codes.push(`<code>${code}</code>`) - 1;
    return `\u0000CODE${idx}\u0000`;
  });
  // Safe HTTPS links & internal root-relative links only.
  out = out.replace(/\[([^\]]+)\]\((https:\/\/[^\s)]+|\/[^\s)]*)\)/g, (_, label, href) => {
    const external = href.startsWith('https://') && !href.startsWith(SITE);
    const attrs = external ? ' target="_blank" rel="noopener noreferrer"' : '';
    return `<a href="${href}"${attrs}>${label}</a>`;
  });
  // Bold then italic.
  out = out.replace(/\*\*([^*]+)\*\*/g, '<strong>$1</strong>');
  out = out.replace(/(^|[^*])\*([^*\n]+)\*/g, '$1<em>$2</em>');
  // Restore inline code.
  out = out.replace(/\u0000CODE(\d+)\u0000/g, (_, idx) => codes[Number(idx)]);
  return out;
}

export function bodyHTML(body) {
  const blocks = body.replace(/\r\n/g, '\n').split(/\n\s*\n/);
  return blocks.map(rawBlock => {
    const block = rawBlock.trim();
    if (!block) return '';
    if (/^---+$/.test(block)) return '<hr>';
    const lines = block.split('\n').map(l => l.trimEnd());

    if (lines.every(l => /^[-*]\s+/.test(l))) {
      return `<ul>\n${lines.map(l => `<li>${inlineMarkdown(l.replace(/^[-*]\s+/, ''))}</li>`).join('\n')}\n</ul>`;
    }
    if (lines.every(l => /^\d+\.\s+/.test(l))) {
      return `<ol>\n${lines.map(l => `<li>${inlineMarkdown(l.replace(/^\d+\.\s+/, ''))}</li>`).join('\n')}\n</ol>`;
    }
    if (lines.every(l => /^>\s?/.test(l))) {
      const inner = lines.map(l => inlineMarkdown(l.replace(/^>\s?/, ''))).join('<br>');
      return `<blockquote class="editorial-quote"><p>${inner}</p></blockquote>`;
    }

    return lines.map(line => {
      const h = line.match(/^(#{2,3})\s+(.+)$/);
      if (h) return `<h${h[1].length}>${inlineMarkdown(h[2])}</h${h[1].length}>`;
      if (/^[-*]\s+/.test(line)) return `<p>• ${inlineMarkdown(line.replace(/^[-*]\s+/, ''))}</p>`;
      return `<p>${inlineMarkdown(line)}</p>`;
    }).join('\n');
  }).filter(Boolean).join('\n');
}

export function parseRecord(html) {
  const record = html.match(/<script type="application\/json" id="newsroom-record">([^<]+)<\/script>/);
  return record ? JSON.parse(record[1]) : null;
}

export function socialKit(input) {
  const a = validateArticle(input);
  const url = `${SITE}/news/${a.slug}/`;
  const bullets = a.takeaways.length
    ? a.takeaways.slice(0, 3).map(t => `• ${t}`).join('\n')
    : `• ${a.description}`;
  const xThread = [
    `1/ ${a.title}\n\n${a.quickAnswer || a.description}\n\nRead with sources: ${url}`,
    ...a.takeaways.slice(0, 3).map((t, i) => `${i + 2}/ ${t}`),
    `${Math.min(a.takeaways.length, 3) + 2}/ Primary records & full evidence trail (${a.sources.length} source${a.sources.length === 1 ? '' : 's'}): ${url}\n\n#India #PublicInterest #Accountability`,
  ].join('\n\n---\n\n');
  const linkedin = `${a.title}\n\n${a.quickAnswer || a.description}\n\nKey findings:\n${bullets}\n\nFull report & cited records: ${url}`;
  const whatsapp = `*${a.title}*\n\n${a.description}\n\n${bullets}\n\nFull report: ${url}`;
  const substack = `${a.title}\n\n${a.description}\n\n${a.quickAnswer ? a.quickAnswer + '\n\n' : ''}Read the full article and evidence: ${url}\n\nTHENITISHKR`;
  return { xThread, linkedin, whatsapp, substack };
}

export function newsletter(input) {
  const a = validateArticle(input);
  return `${a.title}\n\n${a.description}\n\nRead the full article and evidence: ${SITE}/news/${a.slug}/\n\nTHENITISHKR`;
}

export function renderArticle(input, now, previous = null, { preview = false } = {}) {
  const a = validateArticle(input);
  const date = new Date(now).toISOString();
  const published = previous?.published || date;
  const canonical = `${SITE}/news/${a.slug}/`;
  const image = a.image || DEFAULT_OG_IMAGE;
  const imageW = a.image ? a.imageWidth : 1200;
  const imageH = a.image ? a.imageHeight : 630;
  const imageAlt = a.image ? a.alt : a.title;
  const readMins = readingMinutes(a.body);
  const words = wordCount(a.body);
  const isHindi = a.lang === 'hi-IN';

  const personNode = {
    '@type': 'Person',
    '@id': `${SITE}/about/#person`,
    name: 'Nitish Kumar',
    url: `${SITE}/about/`,
    image: PORTRAIT_URL,
    sameAs: [
      'https://orcid.org/0009-0004-6840-4463',
      'https://www.wikidata.org/wiki/Q140001166',
      'https://www.linkedin.com/in/thenitishkr',
      'https://x.com/thenitishkr',
    ],
  };
  const publisherNode = {
    '@type': 'Organization',
    '@id': `${SITE}/#organization`,
    name: 'THENITISHKR',
    url: SITE,
    logo: {
      '@type': 'ImageObject',
      url: LOGO_URL,
      width: 512,
      height: 512,
    },
  };
  const articleNode = {
    '@type': a.type,
    '@id': `${canonical}#article`,
    headline: a.title,
    description: a.description,
    mainEntityOfPage: { '@type': 'WebPage', '@id': canonical },
    url: canonical,
    datePublished: published,
    dateModified: date,
    inLanguage: a.lang,
    isAccessibleForFree: true,
    articleSection: a.section,
    wordCount: words,
    ...(a.tags.length ? { keywords: a.tags.join(', ') } : {}),
    author: { '@id': `${SITE}/about/#person` },
    publisher: { '@id': `${SITE}/#organization` },
    image: [{
      '@type': 'ImageObject',
      url: image,
      width: imageW,
      height: imageH,
      caption: imageAlt,
    }],
    citation: a.sources.map(s => s.url),
    speakable: {
      '@type': 'SpeakableSpecification',
      cssSelector: ['h1', '.article-quick-answer', '.lead'],
    },
  };
  const breadcrumbNode = {
    '@type': 'BreadcrumbList',
    itemListElement: [
      { '@type': 'ListItem', position: 1, name: 'Home', item: `${SITE}/` },
      { '@type': 'ListItem', position: 2, name: 'Newsroom', item: `${SITE}/news/` },
      { '@type': 'ListItem', position: 3, name: a.title, item: canonical },
    ],
  };
  const graph = [personNode, publisherNode, articleNode, breadcrumbNode];
  if (a.faqs.length) {
    graph.push({
      '@type': 'FAQPage',
      mainEntity: a.faqs.map(item => ({
        '@type': 'Question',
        name: item.question,
        acceptedAnswer: { '@type': 'Answer', text: item.answer },
      })),
    });
  }
  const schema = { '@context': 'https://schema.org', '@graph': graph };
  const record = { ...a, published, modified: date };
  const encodedUrl = encodeURIComponent(canonical);
  const encodedTitle = encodeURIComponent(a.title);

  const shareBar = (label) => `<div class="article-share" aria-label="${escape(label)}">
    <a class="button secondary" href="https://x.com/intent/tweet?url=${encodedUrl}&text=${encodedTitle}" target="_blank" rel="noopener noreferrer">${isHindi ? 'X पर शेयर' : 'Share on X'}</a>
    <a class="button secondary" href="https://api.whatsapp.com/send?text=${encodedTitle}%20${encodedUrl}" target="_blank" rel="noopener noreferrer">WhatsApp</a>
    <a class="button secondary" href="https://www.linkedin.com/sharing/share-offsite/?url=${encodedUrl}" target="_blank" rel="noopener noreferrer">LinkedIn</a>
  </div>`;

  const quickAnswerBlock = a.quickAnswer
    ? `<aside class="article-quick-answer" aria-label="${isHindi ? 'संक्षिप्त उत्तर' : 'Quick answer'}">
        <p class="eyebrow">${isHindi ? 'संक्षिप्त उत्तर' : 'In brief'}</p>
        <p>${escape(a.quickAnswer)}</p>
      </aside>`
    : '';

  const takeawaysBlock = a.takeaways.length
    ? `<section class="article-takeaways" aria-labelledby="takeaways-heading">
        <h2 id="takeaways-heading">${isHindi ? 'मुख्य बिंदु' : 'Key takeaways'}</h2>
        <ul>${a.takeaways.map(t => `<li>${escape(t)}</li>`).join('')}</ul>
      </section>`
    : '';

  const faqBlock = a.faqs.length
    ? `<section class="article-faq" aria-labelledby="faq-heading">
        <h2 id="faq-heading">${isHindi ? 'अक्सर पूछे जाने वाले प्रश्न' : 'Questions readers ask'}</h2>
        ${a.faqs.map(item => `<details><summary>${escape(item.question)}</summary><p>${escape(item.answer)}</p></details>`).join('\n')}
      </section>`
    : '';

  const updateBlock = a.updateNote
    ? `<aside class="article-update-note" role="note"><strong>${isHindi ? 'अपडेट / संशोधन' : 'Update / correction'}:</strong> ${escape(a.updateNote)}</aside>`
    : '';

  const tagLinks = a.tags.length
    ? `<p class="article-tags">${a.tags.map(t => `<span>#${escape(t.replace(/\s+/g, ''))}</span>`).join(' ')}</p>`
    : '';

  const ogLocale = isHindi ? 'hi_IN' : 'en_IN';
  const stylePrefix = preview ? SITE : '';

  return `<!doctype html>
<html lang="${a.lang}">
<head>
  <meta charset="utf-8">
  <meta name="viewport" content="width=device-width, initial-scale=1">
  <title>${escape(a.seoTitle)}</title>
  <meta name="description" content="${escape(a.description)}">
  <meta name="robots" content="${preview ? 'noindex, nofollow' : 'index, follow, max-snippet:-1, max-image-preview:large, max-video-preview:-1'}">
  <link rel="canonical" href="${canonical}">
  <link rel="alternate" type="application/rss+xml" href="${SITE}/feed.xml">
  <link rel="stylesheet" href="${stylePrefix}/styles/site.css">
  <link rel="stylesheet" href="${stylePrefix}/styles/editorial.css">
  <meta property="og:type" content="article">
  <meta property="og:site_name" content="THENITISHKR">
  <meta property="og:locale" content="${ogLocale}">
  <meta property="og:title" content="${escape(a.seoTitle)}">
  <meta property="og:description" content="${escape(a.description)}">
  <meta property="og:url" content="${canonical}">
  <meta property="og:image" content="${escape(image)}">
  <meta property="og:image:width" content="${imageW}">
  <meta property="og:image:height" content="${imageH}">
  <meta property="og:image:alt" content="${escape(imageAlt)}">
  <meta property="article:published_time" content="${published}">
  <meta property="article:modified_time" content="${date}">
  <meta property="article:section" content="${escape(a.section)}">
  <meta property="article:author" content="Nitish Kumar">
  ${a.tags.map(t => `<meta property="article:tag" content="${escape(t)}">`).join('\n  ')}
  <meta name="twitter:card" content="summary_large_image">
  <meta name="twitter:site" content="@thenitishkr">
  <meta name="twitter:creator" content="@thenitishkr">
  <meta name="twitter:title" content="${escape(a.seoTitle)}">
  <meta name="twitter:description" content="${escape(a.description)}">
  <meta name="twitter:image" content="${escape(image)}">
  <meta name="twitter:image:alt" content="${escape(imageAlt)}">
  <style>
    .reading-progress{position:fixed;top:0;left:0;right:0;height:3px;z-index:99;background:linear-gradient(90deg,#c98f3f,#f0c678,#1d4878);transform-origin:0 50%;transform:scaleX(0)}
    @supports (animation-timeline:scroll()){.reading-progress{animation:rp linear both;animation-timeline:scroll()}}
    @keyframes rp{from{transform:scaleX(0)}to{transform:scaleX(1)}}
    .article-hero-band{background:radial-gradient(640px 260px at 85% 15%,rgba(229,178,98,.24),transparent 62%),linear-gradient(135deg,#0d1b2f 0%,#163456 58%,#1c426a 100%);color:#fff;padding:42px 24px 36px;border-bottom:3px solid #c98f3f}
    .article-hero-inner{max-width:820px;margin:auto}
    .article-hero-band .eyebrow{color:#f0c678!important;letter-spacing:.18em;font-weight:700;font-size:.74rem;text-transform:uppercase;margin:0 0 10px}
    .article-hero-band h1{color:#fff!important;margin:0 0 14px;font-size:clamp(2rem,4.5vw,3.1rem)!important;line-height:1.12}
    .article-hero-band .lead{color:rgba(241,245,249,.88)!important;font-size:1.12rem;line-height:1.58;margin:0 0 18px}
    .article-hero-band .article-byline{color:rgba(226,232,240,.84);font-size:.9rem;margin:0 0 18px}
    .article-hero-band .article-byline a{color:#f3cd86;text-decoration:none}
    .article-share{display:flex;gap:10px;flex-wrap:wrap;margin:12px 0}
    .article-hero-band .article-share .button{background:rgba(255,255,255,.12);color:#fff;border:1px solid rgba(255,255,255,.28);border-radius:999px;padding:8px 16px;font-size:.82rem;text-decoration:none}
    .article-hero-band .article-share .button:hover{background:rgba(240,198,120,.24);border-color:#f0c678}
    .article-quick-answer{margin:24px 0;padding:20px 22px;border-radius:12px;border:1px solid rgba(201,143,63,.42);background:linear-gradient(135deg,#fffaf0 0%,#f5f0e6 100%);box-shadow:0 8px 24px rgba(13,27,46,.06)}
    .article-takeaways{margin:24px 0;padding:20px 22px;border-radius:12px;border-left:4px solid #c98f3f;background:linear-gradient(135deg,#f8fafc 0%,#eef3f8 100%)}
    .article-takeaways h2{margin:0 0 10px;font-size:1.3rem!important}
    .editorial-quote{margin:24px 0;padding:18px 22px;border-left:4px solid #c98f3f;background:linear-gradient(135deg,#fffaf0 0%,#ffffff 100%);font:italic 1.15rem/1.6 Georgia,serif;color:#142033;border-radius:0 10px 10px 0}
    .article-update-note{margin:22px 0;padding:14px 18px;border-radius:8px;background:#fff3df;border:1px solid #ebc893;font-size:.92rem}
    .article-faq details{padding:14px 16px;margin:10px 0;border:1px solid #dce3eb;border-radius:10px;background:#fff}
    .article-faq summary{font-weight:700;cursor:pointer}
    .article-body > p:first-of-type::first-letter{float:left;font:700 3.2rem/0.86 Georgia,serif;padding:4px 10px 0 0;color:#132f50}
    .article-related{margin:28px 0;padding:20px;border-radius:12px;border:1px solid #e2ddd2;background:linear-gradient(135deg,#faf8f4 0%,#f2efe9 100%)}
    .article-tags span{display:inline-block;margin:0 6px 6px 0;padding:4px 10px;border-radius:999px;background:#eef3f8;color:#153a5a;font-size:.8rem;font-weight:600}
  </style>
  ${preview ? '' : `<script async src="https://www.googletagmanager.com/gtag/js?id=G-YJ314E1YHG"></script><script>window.dataLayer=window.dataLayer||[];function gtag(){dataLayer.push(arguments)}gtag('consent','default',{ad_storage:'denied',ad_user_data:'denied',ad_personalization:'denied',analytics_storage:'granted'});gtag('set','ads_data_redaction',true);gtag('js',new Date());gtag('config','G-YJ314E1YHG',{allow_google_signals:false,allow_ad_personalization_signals:false});</script>
  <script type="application/ld+json">${json(schema)}</script>
  <script type="application/json" id="${MARKER}">${json(record)}</script>`}
</head>
<body>
  <div class="reading-progress" aria-hidden="true"></div>
  <header class="site-header">
    <nav class="nav" aria-label="Primary navigation">
      <a class="brand" href="/">THENITISHKR<span>INDIA | RESEARCH - EVIDENCE - INTELLIGENCE</span></a>
      <div class="nav-links">
        <a href="/start-here/">Start Here</a>
        <a href="/intelligence/">Intelligence</a>
        <a href="/disha/">DISHA 6.6</a>
        <a href="/news/">News</a>
        <a href="/about/">About</a>
      </div>
    </nav>
  </header>
  <nav class="breadcrumb-nav" aria-label="Breadcrumb">
    <div class="breadcrumb">
      <a href="/">Home</a><span class="breadcrumb-sep">/</span>
      <a href="/news/">Newsroom</a><span class="breadcrumb-sep">/</span>
      <span aria-current="page">${escape(a.section)}</span>
    </div>
  </nav>
  <main id="main-content">
    <section class="article-hero-band">
      <div class="article-hero-inner">
        <p class="eyebrow">${escape(a.section)} · ${isHindi ? 'जनहित रिपोर्ट' : 'Public-interest reporting'}</p>
        <h1>${escape(a.title)}</h1>
        <p class="lead">${escape(a.description)}</p>
        <p class="article-byline">
          <a href="/about/"><strong>Nitish Kumar</strong></a> ·
          ${preview ? '<span>Unpublished preview</span>' : `<time datetime="${published}">${published.slice(0, 10)}</time>`}${published !== date ? ` · Updated <time datetime="${date}">${date.slice(0, 10)}</time>` : ''} ·
          <span>${readMins} min read</span>
        </p>
        ${shareBar('Share this article')}
      </div>
    </section>
    <article class="editorial-article section" style="max-width:820px;margin:auto;padding:28px 24px">
      ${a.image ? `<figure style="margin:0 0 28px"><img src="${escape(a.image)}" alt="${escape(a.alt)}" width="${a.imageWidth}" height="${a.imageHeight}" loading="eager" fetchpriority="high" style="width:100%;height:auto;border-radius:10px;box-shadow:0 14px 36px rgba(13,27,46,.12)"><figcaption>${escape(a.alt)}</figcaption></figure>` : ''}
      ${quickAnswerBlock}
      ${takeawaysBlock}
      <div class="article-body">
        ${bodyHTML(a.body)}
      </div>
      ${updateBlock}
      ${faqBlock}
      <h2>${isHindi ? 'स्रोत और संदर्भ' : 'Sources and references'}</h2>
      <ul>${a.sources.map(s => `<li><a href="${escape(s.url)}" target="_blank" rel="noopener noreferrer">${escape(s.title)}</a></li>`).join('\n')}</ul>
      ${tagLinks}
      <!-- newsroom-translation -->
      ${shareBar('Share again')}
      <section class="article-author-box" aria-label="About the author" style="display:flex;gap:16px;align-items:center;margin:28px 0;padding:18px;border:1px solid #d9cbb7;border-radius:6px;background:#fffdf7">
        <img src="${stylePrefix}/assets/images/portrait-1.png" alt="Nitish Kumar" width="64" height="64" loading="lazy" style="border-radius:50%;object-fit:cover;flex-shrink:0">
        <div>
          <p style="margin:0 0 4px"><strong><a href="/about/">Nitish Kumar</a></strong> — Independent researcher &amp; creator of DISHA 6.6</p>
          <p style="margin:0;color:#625b52;font-size:0.92rem">Reports from court filings, RTI disclosures, and primary government records. <a href="/editorial-standards/">Editorial standards</a> · <a href="/corrections-policy/">Corrections</a></p>
        </div>
      </section>
      <!-- newsroom-related -->
      <p><a href="https://thenitishkr.substack.com/" target="_blank" rel="noopener noreferrer">${isHindi ? 'Substack पर जुड़ें' : 'Get new reports on Substack'}</a> · <a href="/news/">${isHindi ? 'और रिपोर्ट पढ़ें' : 'More reporting'}</a></p>
    </article>
  </main>
  <footer class="site-footer">
    <div class="section">
      <div>
        <p class="footer-logo">THENITISHKR</p>
        <p class="muted">&copy; 2026 Nitish Kumar (thenitishkr). All Rights Reserved.</p>
      </div>
      <div class="footer-links">
        <a href="/intelligence/">Intelligence</a>
        <a href="/news/">Newsroom</a>
        <a href="/editorial-standards/">Editorial Standards</a>
        <a href="/corrections-policy/">Corrections</a>
        <a href="/privacy-policy/">Privacy</a>
      </div>
    </div>
  </footer>
</body>
</html>\n`;
}
