// Static HTML first. Keep the original reporting and source links intact.
import fs from 'node:fs';
import path from 'node:path';
import { createHash } from 'node:crypto';
import { fileURLToPath } from 'node:url';
import { normalizeAnalytics } from './analytics-release.mjs';
const out = fileURLToPath(new URL('../dist/', import.meta.url));
const read = file => fs.readFileSync(path.join(out,file),'utf8');
const save = (file,text) => fs.writeFileSync(path.join(out,file),text);
const esc = s => String(s).replaceAll('&','&amp;').replaceAll('<','&lt;').replaceAll('>','&gt;').replaceAll('"','&quot;');
const origin = 'https://thenitishkr.in';
const {items} = JSON.parse(read('api/news.json'));
const feature = '/news/the-silent-citizen-price-tag-patronage/';
const articles = new Map(items.filter(a=>a.url.startsWith(origin+'/news/')).map(a=>[new URL(a.url).pathname,a]));
const latest = items[0];
const tag = (url,source,medium,campaign,placement) => {
  const u = new URL(url);
  for(const [key,value] of Object.entries({source,medium,campaign,content:placement})) u.searchParams.set('utm_'+key,value);
  return u.href;
};
function followFeed(slot,slug,label='Follow website RSS') {
  return `<a data-feed-link="${slot}" href="/feed.xml">${label} →</a>`;
}
const topics = [
  ['Digital arrest and identity fraud','/digital-arrest-data-harm/'],
  ['Loan apps and mobile data','/news/disha-6-6-taxpayer-money-misuse-adtech-sdk-loan-app-surveillance/'],
  ['MeitY and Supreme Court records','/intelligence/meity-digital-governance/'],
  ['Indian data breaches, 2016–2026',feature+'#source-index'],
  ['CERT-In and CPGRAMS','/news/indias-hidden-puppet-cpgrams-cyber-warning/'],
  ['DISHA 6.6','/disha/']
];
const topicLinks = url => topics.filter(([,p])=>p.split('#')[0]!==url).map(([title,p])=>`<a href="${p}">${title}</a>`).join(' ');
const network = {x:'https://x.com/intent/tweet?url=',linkedin:'https://www.linkedin.com/sharing/share-offsite/?url=',whatsapp:'https://wa.me/?text=',facebook:'https://www.facebook.com/sharer/sharer.php?u='};
function distribution(article,slug) {
  const headline = article.title.slice(0,165);
  const drafts = {};
  for (const channel of [...Object.keys(network),'instagram','threads','medium','youtube','email','copy']) {
    const medium = channel==='email'?'email':channel==='copy'?'referral':'social';
    const url = tag(article.url,channel,medium,slug,'article');
    drafts[channel]={url,text:headline+' '+url};
  }
  const links = Object.entries(network).map(([channel,base])=>{
    const {url,text}=drafts[channel];
    const href = base+encodeURIComponent(channel==='whatsapp'?text:url)+(channel==='x'?'&text='+encodeURIComponent(headline):'');
    return `<a data-network="${channel}" rel="noopener noreferrer" target="_blank" href="${esc(href)}">${({x:'X',linkedin:'LinkedIn',whatsapp:'WhatsApp',facebook:'Facebook'})[channel]}</a>`;
  }).join(' ');
  return {drafts,html:`<aside class="reader-tools" aria-label="Follow this investigation"><strong>Follow the next investigation</strong><p>Follow the website’s primary-source India cyber &amp; data-leak dossiers. ${followFeed('end',slug)}</p><div>Share this report · ${links} <button hidden type="button" data-reader-copy="${esc(drafts.copy.url)}">Copy link</button></div></aside>`};
}
function chronology(html) {
  const refs = new Map();
  for (const [p,num] of html.matchAll(/<p[^>]*>\s*<a [^>]*>(\d\d)\.([^]*?)<\/p>/gi)) {
    const urls = [...p.matchAll(/href="(https:\/\/[^"]+)"/g)].map(m=>m[1].replaceAll('&amp;','&'));
    if(urls.length) refs.set(Number(num),urls);
  }
  const records=fs.readFileSync(new URL('chronology.tsv',import.meta.url),'utf8').trim().split(/\r?\n/).map((line,i)=>{
    const [date,entity,sector,summary]=line.split('\t');
    return {id:i+1,date,entity,sector,summary,sources:refs.get(i+1)};
  });
  if(records.length!==49 || records.some(r=>!r.sources?.length || !r.summary)) throw Error('Chronology source mapping changed. Review before release.');
  save('api/chronology.json',JSON.stringify(records,null,2));
  const rows=records.map(r=>`<tr id="record-${r.id}"><th scope="row">${r.id}. ${esc(r.entity)}</th><td>${r.date}</td><td>${esc(r.sector)}</td><td>${esc(r.summary)} ${r.sources.map((s,i)=>`<a href="${esc(s)}" aria-label="Source ${i+1} for ${esc(r.entity)}">[${i+1}]</a>`).join(' ')}</td></tr>`).join('');
  const block=`<section class="reader-tools" id="source-index"><h2>What do the 49 entries cover?</h2><p>These records cover reported exposures, fraud, service disruptions and official responses. Counts refer to different units and may overlap. Entries 17 and 27 describe the same Air India incident.</p>
  <details><summary>Searchable mobile list: all 49 breaches &amp; sources</summary><p>Numbers follow the original image. Dates follow the cited event or disclosure and can differ from the notes. A denial or a report of a claim does not establish a breach.</p>
  <div class="reader-grid" role="region" tabindex="0" aria-label="Scrollable source notes"><table><caption>India’s data and cybersecurity records, 2016–2026</caption><thead><tr><th>Entry</th><th>Date</th><th>Sector</th><th>What the source describes</th></tr></thead><tbody>${rows}</tbody></table></div>
  <a href="/api/chronology.json" download>Download source notes (JSON)</a></details>
  <div>${followFeed('chronology','the-silent-citizen-price-tag-patronage','Follow research via RSS')} · Share chronology: <a data-network="x" rel="noopener noreferrer" target="_blank" href="${esc('https://x.com/intent/tweet?url='+encodeURIComponent(tag(origin+feature+'#source-index','x','social','chronology','table'))+'&text='+encodeURIComponent('49 India data breaches & cybersecurity records (2016–2026) with primary source links:'))}">X</a> <a data-network="linkedin" rel="noopener noreferrer" target="_blank" href="${esc('https://www.linkedin.com/sharing/share-offsite/?url='+encodeURIComponent(tag(origin+feature+'#source-index','linkedin','social','chronology','table')))}">LinkedIn</a> <a data-network="whatsapp" rel="noopener noreferrer" target="_blank" href="${esc('https://wa.me/?text='+encodeURIComponent('49 India data breaches & cybersecurity records (2016–2026): '+tag(origin+feature+'#source-index','whatsapp','social','chronology','table')))}">WhatsApp</a></div></section>`;
  const marker=/<\/figure>\s*(?=<h[23][^>]*>The (?:&#8377;|₹)3,000)/i;
  if(!marker.test(html)) throw Error('Missing chronology insertion point');
  const schema={'@context':'https://schema.org','@type':'Dataset',name:'India’s data and cybersecurity records, 2016–2026',description:'49 numbered source notes on reported data exposures (Aadhaar, CoWIN, ICMR, telecom, banks), Chinese loan apps, Pegasus surveillance, digital arrest fraud and government responses in India.',url:origin+feature+'#source-index',license:origin+'/terms/',temporalCoverage:'2016-03/2026-12',spatialCoverage:{'@type':'Place',name:'India'},keywords:['India data breaches','Aadhaar data leak','CoWIN','ICMR','Chinese loan apps','Pegasus','digital arrest','CERT-In','cybersecurity'],creator:{'@type':'Person','@id':origin+'/about/#person',name:'Nitish Kumar'},distribution:{'@type':'DataDownload',contentUrl:origin+'/api/chronology.json',encodingFormat:'application/json'}};
  return html.replace(marker,()=>'</figure>'+block).replace('</head>',()=>`<script type="application/ld+json">${JSON.stringify(schema)}</script></head>`);
}
const library=[];
for (const [url,a] of articles) {
  const file=url.slice(1)+'index.html';
  const slug=url.split('/').filter(Boolean).at(-1);
  let html=read(file);
  const {drafts,html:panel}=distribution(a,slug);
  library.push({title:a.title,published:a.pubDate,canonical:a.url,image:a.image,drafts});
  if(url===feature) html=chronology(html);
  const note=url===feature?'<aside class="reader-tools" aria-label="Editorial note"><strong>Editorial note:</strong> Entries 1–49 link to publicly cited news, parliamentary, regulatory, and company records. Allegations, court filings, and political conclusions reflect the author’s research and interpretation, not judicial findings.</aside>':'';
  const start=`<div class="reader-line">${followFeed('intro',slug,'Follow investigations via RSS')} · <a href="/authors/nitish-kumar/">Author profile</a> · <a href="/editorial-standards/">Editorial standards</a></div>`+note;
  const end=panel+`<nav class="reader-tools" aria-label="Explore Indian investigations">${topicLinks(url)}</nav>`;
  if(/<div class="archive-body/.test(html)) html=html.replace('<div class="archive-body',()=>start+'<div class="archive-body');
  else html=html.replace(/<\/h1>/i, m=>m+start);
  if(html.includes('</article>')) html=html.replace('</article>',()=>end+'</article>');
  else html=html.replace('</main>',()=>end+'</main>');
  save(file,html);
}
save('api/distribution.json',JSON.stringify(library,null,2));
save('atom.xml',`<?xml version="1.0" encoding="utf-8"?><feed xmlns="http://www.w3.org/2005/Atom"><title>THENITISHKR investigations</title><id>${origin}/news/</id><link rel="self" href="${origin}/atom.xml"/><link href="${origin}/news/"/><updated>${latest.pubDate}</updated><author><name>Nitish Kumar</name></author>${items.map(a=>`<entry><title>${esc(a.title)}</title><id>${esc(a.url)}</id><link href="${esc(a.url)}"/><updated>${a.pubDate}</updated><summary>${esc(a.description)}</summary></entry>`).join('')}</feed>`);
save('index.html',read('index.html').replace(/(<div class="hero__actions">[^]*?<\/div>)/,m=>m+`<p class="reader-lead">Latest investigation · <a href="${esc(latest.url)}">${esc(latest.title)}</a></p>`));
save('news/index.html',read('news/index.html').replace('<section class="section" id="current-records">',m=>`<nav class="reader-tools" aria-label="Explore by topic"><strong>Explore investigations in India</strong><div>${topicLinks('/news/')}</div>${followFeed('news','news')} · <a href="/atom.xml">Atom feed</a></nav>`+m));
for(const [hub,slot] of [['intelligence/meity-digital-governance/index.html','hub_meity'],['disha/index.html','hub_disha'],['digital-arrest-data-harm/index.html','hub_digital_arrest'],['books/index.html','hub_books']]) {
  const html=read(hub);
  if(html.includes(feature)) continue;
  const box=`<aside class="reader-tools" aria-label="Related investigation and updates"><strong>Explore the 2016–2026 Data Breach Chronology</strong><p>Connect this record to 49 cited incidents across Aadhaar, CoWIN, ICMR, Chinese loan apps, Pegasus and digital arrest fraud. <a href="${feature}#source-index">Open the 49-entry chronology →</a> · ${followFeed(slot,'the-silent-citizen-price-tag-patronage')}</p></aside>`;
  save(hub,html.replace('</main>',()=>box+'</main>'));
}
for(const file of fs.readdirSync(out,{recursive:true}).filter(f=>f.endsWith('index.html')&&!f.startsWith('newsroom-admin'))) {
  let page=read(file);
  if(/<meta[^>]*noindex/i.test(page)) continue;
  const aiTag = page.includes('/assets/js/ai-referral.js') ? '' : '<script defer src="/assets/js/ai-referral.js"></script>';
  page=page.replace('</head>','<link rel="alternate" type="application/atom+xml" title="Investigations" href="/atom.xml"><link rel="stylesheet" href="/styles/readers.css?v=20261230"><script defer src="/assets/js/readers.js"></script>'+aiTag+'</head>');
  // Apply exclusions before the existing Google tag, including its initial page_view.
  page=page.replace(/<head(\s[^>]*)?>/i,m=>m+`<script>
  (()=>{let internal=false;try{internal=localStorage.getItem('tnk-internal')==='1'}catch{}
  if(internal||navigator.webdriver||navigator.globalPrivacyControl||navigator.doNotTrack==='1'||location.hostname!=='thenitishkr.in')window['ga-disable-G-YJ314E1YHG']=true;})();
  </script>`);
  if(file==='privacy-policy/index.html') page=page.replace('The public website is intended to operate with minimal tracking.', 'We use Google Analytics to measure visits, reading time, scroll depth and clicks on evidence, sharing and RSS links. These clicks do not establish a completed RSS follow or share. Enable Global Privacy Control or Do Not Track to disable our Google Analytics measurement.');
  save(file,page);
}

// Bust previously immutable, non-fingerprinted script URLs without modifying
// any source article file. HTML always points to exact deployed JS bytes.
const scriptRevisions = new Map();
for (const name of fs.readdirSync(path.join(out, 'assets/js'))) {
  if (!name.endsWith('.js')) continue;
  scriptRevisions.set('/assets/js/' + name,
    createHash('sha256').update(fs.readFileSync(path.join(out, 'assets/js', name))).digest('hex').slice(0, 16));
}
// Named stylesheets cached by older releases can survive an edge/browser refresh.
// Asset paths (not just query parameters) change with the exact CSS bytes.
// Keep original names for old pages and relative references, but new HTML uses
// immutable content-addressed copies. Author-owned source HTML is untouched.
const styleRevisions = new Map();
for (const directory of ['styles', 'news']) {
  for (const name of fs.readdirSync(path.join(out, directory))) {
    if (!name.endsWith('.css')) continue;
    const file = path.join(out,directory,name);
    const digest = createHash('sha256').update(fs.readFileSync(file)).digest('hex').slice(0,16);
    const revised = name.slice(0,-4)+'.'+digest+'.css';
    fs.copyFileSync(file,path.join(out,directory,revised));
    styleRevisions.set('/'+directory+'/'+name,'/'+directory+'/'+revised);
  }
}
for (const file of fs.readdirSync(out, { recursive: true }).filter(f => f.endsWith('.html'))) {
  const page = read(file);
  let updated = normalizeAnalytics(page).replace(/(<script\b[^>]*\bsrc\s*=\s*["'])(\/assets\/js\/[a-zA-Z0-9_.-]+\.js)(?:\?[^"'#]*)?(["'])/gi,
    (all, prefix, src, suffix) => scriptRevisions.has(src) ? prefix + src + '?v=' + scriptRevisions.get(src) + suffix : all).replace(/(<link\b[^>]*\bhref\s*=\s*["'])(\/(?:styles|news)\/[a-zA-Z0-9_.-]+\.css)(?:\?[^"'#]*)?(["'])/gi,
    (all,prefix,href,suffix)=>styleRevisions.has(href)?prefix+styleRevisions.get(href)+suffix:all);
  // Only known below-fold homepage thumbnails, not hero/evidence originals,
  // logos or article content. Do not invent responsive image widths.
  if (file === 'index.html') {
    const homeThumbnails = [
      'wp-crl-163-2026-cyber-architecture-case-thumb.webp',
      'files-continue-books-thumb.webp',
      'national-security-disclosure-disha-6-6-ghost.webp',
      'disha.webp',
      'portrait-1.png'
    ];
    updated = updated.replace(/<img\b[^>]*>/gi, tag =>
      /\bloading\s*=|\bfetchpriority\s*=\s*["']high/i.test(tag) ||
      !homeThumbnails.some(name => tag.includes('/' + name)) ? tag : tag.replace(/<img/i, '<img loading="lazy"'));
  }
  if (updated !== page) save(file, updated);
}
