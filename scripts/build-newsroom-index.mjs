import fs from 'node:fs';
import path from 'node:path';
import { SITE, escape, parseRecord, validateArticle } from './newsroom.mjs';

export function buildNewsroom(root) {
  const news = path.join(root, 'news');
  const records = fs.readdirSync(news, { withFileTypes: true }).filter(e => e.isDirectory()).flatMap(e => {
    const file = path.join(news, e.name, 'index.html');
    if (!fs.existsSync(file)) return [];
    const html = fs.readFileSync(file, 'utf8');
    const r = parseRecord(html);
    if (!r) return [];
    const a = validateArticle(r);
    if (a.slug !== e.name || !Number.isFinite(Date.parse(r.published))) {
      throw Error(`Invalid newsroom record ${e.name}`);
    }
    return [{ ...a, published: r.published, file, html }];
  });

  const bySlug = new Map(records.map(r => [r.slug, r]));
  const sorted = [...records].sort((a, b) => Date.parse(b.published) - Date.parse(a.published));

  for (const r of sorted) {
    let html = r.html;
    const other = bySlug.get(r.translation);
    if (other?.translation === r.slug && other.lang !== r.lang) {
      const url = s => `${SITE}/news/${s}/`;
      const tags = [r, other].map(a => `<link rel="alternate" hreflang="${a.lang}" href="${url(a.slug)}">`).join('\n');
      const link = `<p><a href="/news/${other.slug}/" hreflang="${other.lang}">${other.lang === 'hi-IN' ? 'हिन्दी में पढ़ें' : 'Read in English'}</a></p>`;
      html = html.replace('</head>', tags + '\n</head>').replace('<!-- newsroom-translation -->', link);
    }

    const related = sorted.filter(item => item.slug !== r.slug).slice(0, 3);
    if (related.length && html.includes('<!-- newsroom-related -->')) {
      const relatedHtml = `<section class="article-related" aria-labelledby="related-heading">
        <h2 id="related-heading">${r.lang === 'hi-IN' ? 'अन्य रिपोर्ट' : 'More from the newsroom'}</h2>
        <ul>${related.map(item => `<li><a href="/news/${item.slug}/">${escape(item.title)}</a></li>`).join('\n')}</ul>
      </section>`;
      html = html.replace('<!-- newsroom-related -->', relatedHtml);
    }

    if (html !== r.html) fs.writeFileSync(r.file, html);
  }

  if (!sorted.length) return 0;
  const cards = sorted.map(r => {
    const url = `/news/${r.slug}/`;
    return `<article class="news-record-card">${r.image ? `<a class="news-record-image" href="${url}"><img src="${escape(r.image)}" alt="${escape(r.alt)}" width="${r.imageWidth}" height="${r.imageHeight}" loading="lazy" decoding="async"></a>` : ''}<div class="news-record-body"><div class="news-record-meta"><span>${escape(r.section || 'THENITISHKR')}</span><time datetime="${escape(r.published)}">${escape(r.published.slice(0, 10))}</time></div><h2><a href="${url}">${escape(r.title)}</a></h2><p>${escape(r.description)}</p><a class="record-link" href="${url}">${r.lang === 'hi-IN' ? 'पूरा लेख पढ़ें' : 'Read the article'}</a></div></article>`;
  }).join('\n');
  const index = path.join(news, 'index.html');
  const html = fs.readFileSync(index, 'utf8');
  const marker = '<!-- newsroom-native-articles -->';
  if (!html.includes(marker)) throw Error('Newsroom index marker missing');
  fs.writeFileSync(index, html.replace(marker, marker + '\n' + cards));
  return sorted.length;
}

if (process.argv[2]) console.log('Native newsroom records rendered:', buildNewsroom(process.argv[2]));
