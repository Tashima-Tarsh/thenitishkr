export const SITE = 'https://thenitishkr.in';
export const MARKER = 'newsroom-record';
export const escape = value => String(value).replace(/[&<>"']/g, c => ({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
const json = value => JSON.stringify(value).replace(/</g, '\\u003c');
const slugPattern = /^[a-z0-9]+(?:-[a-z0-9]+)*$/;
const text = (value, name, min, max) => {
  if (typeof value !== 'string' || value.trim().length < min || value.trim().length > max) throw new Error(`${name}: use ${min}–${max} characters.`);
  return value.trim();
};
export function validateSlug(slug) {
  if (typeof slug !== 'string' || slug.length > 100 || !slugPattern.test(slug)) throw new Error('Use a lowercase URL slug with letters, numbers and hyphens.');
  return slug;
}
function httpsURL(value, name) {
  const url = new URL(text(value, name, 8, 2000));
  if (url.protocol !== 'https:' || url.username || url.password) throw new Error(`${name}: use a public HTTPS URL.`);
  return url.href;
}
export function validateArticle(input) {
  const slug = validateSlug(input.slug);
  const title = text(input.title, 'Headline', 5, 180);
  const seoTitle = text(input.seoTitle || title, 'SEO title', 5, 60);
  const description = text(input.description, 'Search summary', 20, 160);
  if(escape(seoTitle).length > 60 || escape(description).length > 160) throw new Error('SEO title or summary exceeds the existing site audit limit after HTML escaping.');
  const body = text(input.body, 'Article body', 80, 80000);
  if (!['en-IN', 'hi-IN'].includes(input.lang)) throw new Error('Select English or Hindi.');
  if (!['NewsArticle','AnalysisNewsArticle','OpinionNewsArticle'].includes(input.type)) throw new Error('Invalid article type.');
  if (!Array.isArray(input.sources) || !input.sources.length || input.sources.length > 30) throw new Error('Provide 1–30 evidence/source URLs.');
  const sources = input.sources.map((s, i) => ({ title: text(s.title, `Source ${i+1} label`, 2, 180), url: httpsURL(s.url, `Source ${i+1}`) }));
  const image = input.image ? httpsURL(input.image, 'Cover') : '';
  const alt = image ? text(input.alt, 'Cover description', 5, 250) : '';
  const imageWidth=image?Number(input.imageWidth):0,imageHeight=image?Number(input.imageHeight):0;
  if(image&&![imageWidth,imageHeight].every(n=>Number.isInteger(n)&&n>0&&n<=10000))throw Error('Enter the actual cover image width and height.');
  const translation = input.translation ? validateSlug(input.translation) : '';
  if (translation === slug) throw new Error('Translation must have a different slug.');
  return { slug,title,seoTitle,description,body,lang:input.lang,type:input.type,sources,image,alt,imageWidth,imageHeight,translation };
}
export function auditArticle(input) {
  const a = validateArticle(input);
  return [
    { label: 'Concise headline (suggested 30–60 characters)', ok: a.seoTitle.length >= 30 && a.seoTitle.length <= 60 },
    { label: 'Search summary (suggested 80–160 characters)', ok: a.description.length >= 80 && a.description.length <= 160 },
    { label: 'Descriptive section heading', ok: /^##\s+\S/m.test(a.body) },
    { label: 'Cover image and descriptive alt text', ok: Boolean(a.image && a.alt) },
    { label: 'Evidence references supplied (check originality and accuracy manually)', ok: a.sources.length > 0 },
  ];
}
function bodyHTML(body) {
  return body.split(/\n\s*\n/).map(block => block.split('\n').map(line => {
    const h = line.match(/^(#{2,3})\s+(.+)$/); return h ? `<h${h[1].length}>${escape(h[2])}</h${h[1].length}>` : `<p>${escape(line)}</p>`;
  }).join('\n')).join('\n');
}
export function parseRecord(html) {
  const record = html.match(/<script type="application\/json" id="newsroom-record">([^<]+)<\/script>/);
  return record ? JSON.parse(record[1]) : null;
}
export function renderArticle(input, now, previous = null, {preview=false}={}) {
  const a = validateArticle(input);
  const date = new Date(now).toISOString();
  const published = previous?.published || date;
  const canonical = `${SITE}/news/${a.slug}/`;
  const image = a.image || `${SITE}/assets/images/og/intelligence.png`;
  const author = {'@type':'Person','@id':`${SITE}/about/#person`,name:'Nitish Kumar',url:`${SITE}/about/`};
  const publisher = {'@type':'Organization','@id':`${SITE}/#organization`,name:'THENITISHKR',url:SITE};
  const schema = {'@context':'https://schema.org','@type':a.type,headline:a.title,description:a.description,mainEntityOfPage:canonical,url:canonical,datePublished:published,dateModified:date,inLanguage:a.lang,author,publisher,image:[image],citation:a.sources.map(s=>s.url)};
  const record = {...a,published,modified:date};
  // No raw user HTML: the editor writes plain text and section headings.
  return `<!doctype html>
<html lang="${a.lang}"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width, initial-scale=1">
<title>${escape(a.seoTitle)}</title>
<meta name="description" content="${escape(a.description)}"><meta name="robots" content="${preview?"noindex, nofollow":"index, follow, max-snippet:-1, max-image-preview:large, max-video-preview:-1"}">
<link rel="canonical" href="${canonical}"><link rel="alternate" type="application/rss+xml" href="${SITE}/feed.xml"><link rel="stylesheet" href="${preview?SITE:''}/styles/site.css"><link rel="stylesheet" href="${preview?SITE:''}/styles/editorial.css">
<meta property="og:type" content="article"><meta property="og:title" content="${escape(a.seoTitle)}"><meta property="og:description" content="${escape(a.description)}"><meta property="og:url" content="${canonical}"><meta property="og:image" content="${escape(image)}"><meta property="article:published_time" content="${published}"><meta property="article:modified_time" content="${date}"><meta name="twitter:card" content="summary_large_image">
${preview?'':`<script async src="https://www.googletagmanager.com/gtag/js?id=G-YJ314E1YHG"></script><script>window.dataLayer=window.dataLayer||[];function gtag(){dataLayer.push(arguments)}gtag('consent','default',{ad_storage:'denied',ad_user_data:'denied',ad_personalization:'denied',analytics_storage:'granted'});gtag('set','ads_data_redaction',true);gtag('js',new Date());gtag('config','G-YJ314E1YHG',{allow_google_signals:false,allow_ad_personalization_signals:false});</script>
<script type="application/ld+json">${json(schema)}</script><script type="application/json" id="${MARKER}">${json(record)}</script>` }</head>
<body><header class="site-header"><nav aria-label="Main navigation"><a href="/">THENITISHKR</a> · <a href="/news/">News</a> · <a href="/about/">About</a></nav></header>
<main id="main-content" class="section"><article class="editorial-article" style="max-width:820px;margin:auto;padding:24px">
<p class="eyebrow">THENITISHKR · ${a.lang === 'hi-IN' ? 'जनहित पत्रकारिता' : 'Public-interest journalism'}</p><h1>${escape(a.title)}</h1><p class="lead">${escape(a.description)}</p>
<p><a href="/about/">Nitish Kumar</a> · ${preview?'<span>Unpublished preview</span>':`<time datetime="${published}">${published.slice(0,10)}</time>`}${published!==date?` · Updated <time datetime="${date}">${date.slice(0,10)}</time>`:''}</p>
${a.image ? `<figure><img src="${escape(a.image)}" alt="${escape(a.alt)}" width="${a.imageWidth}" height="${a.imageHeight}" style="width:100%;height:auto"><figcaption>${escape(a.alt)}</figcaption></figure>`:''}
${bodyHTML(a.body)}
<h2>${a.lang === 'hi-IN' ? 'स्रोत और संदर्भ' : 'Sources and references'}</h2><ul>${a.sources.map(s=>`<li><a href="${escape(s.url)}">${escape(s.title)}</a></li>`).join('')}</ul>
<!-- newsroom-translation -->
<p><a href="/editorial-standards/">Editorial standards</a> · <a href="/corrections-policy/">Corrections</a> · <a href="/news/">More reporting</a></p>
<p><a href="https://thenitishkr.substack.com/">Subscribe on Substack</a></p></article></main></body></html>\n`;
}
export function newsletter(input) {
  const a = validateArticle(input);
  return `${a.title}\n\n${a.description}\n\nRead the full article and evidence: ${SITE}/news/${a.slug}/\n\nTHENITISHKR`;
}
