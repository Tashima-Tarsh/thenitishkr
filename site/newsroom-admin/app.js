'use strict';

const $ = id => document.getElementById(id);
const fields = ['title', 'seoTitle', 'slug', 'lang', 'type', 'section', 'tags', 'description', 'quickAnswer', 'takeaways', 'body', 'image', 'alt', 'imageWidth', 'imageHeight', 'translation', 'updateNote'];
const DRAFT_KEY = 'thenitishkr_newsroom_autosave_v2';
const THEME_KEY = 'thenitishkr_studio_theme';
const AI_TELL_RX = /\b(delve|tapestry|underscore[sd]?|pivotal|robust|leverage[sd]?|seamless(?:ly)?|multifaceted|holistic|synergy|empower[sd]?|beacon|testament|paradigm|ever-evolving|fast-paced|it is worth noting|this page (?:explains|records|presents|connects)|this analysis asks|this brief records)\b/gi;

let revision = null;
let loadedSlug = null;
let slugEditedManually = false;
let autosaveTimer = null;

function applyTheme(mode) {
  const dark = mode === 'dark';
  document.body.classList.toggle('theme-dark', dark);
  const toggle = $('themeToggle');
  if (toggle) {
    toggle.textContent = dark ? 'Paper Mode' : 'Night Desk';
    toggle.setAttribute('aria-pressed', String(dark));
  }
}

try { applyTheme(localStorage.getItem(THEME_KEY) || 'light'); } catch {}
$('themeToggle')?.addEventListener('click', () => {
  const next = document.body.classList.contains('theme-dark') ? 'light' : 'dark';
  applyTheme(next);
  try { localStorage.setItem(THEME_KEY, next); } catch {}
});

document.querySelectorAll('.tab-btn').forEach(btn => {
  btn.addEventListener('click', () => {
    const target = btn.dataset.tab;
    document.querySelectorAll('.tab-btn').forEach(b => {
      const active = b.dataset.tab === target;
      b.classList.toggle('is-active', active);
      b.setAttribute('aria-selected', String(active));
    });
    document.querySelectorAll('.tab-pane').forEach(p => {
      const active = p.dataset.pane === target;
      p.classList.toggle('is-active', active);
      p.hidden = !active;
    });
  });
});

function parseSources() {
  return $('sources').value.split('\n').filter(l => l.trim()).map(l => {
    const i = l.indexOf('|');
    return { title: i < 0 ? '' : l.slice(0, i).trim(), url: i < 0 ? l.trim() : l.slice(i + 1).trim() };
  });
}

function parseFaqs() {
  return $('faqs').value.split('\n').filter(l => l.trim()).map(l => {
    const i = l.indexOf('|');
    return i < 0 ? null : { question: l.slice(0, i).trim(), answer: l.slice(i + 1).trim() };
  }).filter(item => item && item.question && item.answer);
}

function article() {
  return {
    ...Object.fromEntries(fields.map(id => [id, $(id).value.trim()])),
    sources: parseSources(),
    faqs: parseFaqs(),
  };
}

function load(a) {
  fields.forEach(id => {
    if (!$(id)) return;
    if (id === 'tags' && Array.isArray(a[id])) $(id).value = a[id].join(', ');
    else if (id === 'takeaways' && Array.isArray(a[id])) $(id).value = a[id].join('\n');
    else $(id).value = a[id] || '';
  });
  $('sources').value = (a.sources || []).map(s => `${s.title} | ${s.url}`).join('\n');
  $('faqs').value = (a.faqs || []).map(f => `${f.question} | ${f.answer}`).join('\n');
  slugEditedManually = Boolean(a.slug);
  updateAll();
}

function slugify(value) {
  if (window.NewsroomLibs?.slugifyMultilingual) {
    return window.NewsroomLibs.slugifyMultilingual(value, 85);
  }
  return String(value || '')
    .toLowerCase()
    .replace(/[^a-z0-9\s-]/g, '')
    .trim()
    .replace(/\s+/g, '-')
    .replace(/-+/g, '-')
    .slice(0, 80);
}

function setMeter(barId, valId, score) {
  const s = Math.max(0, Math.min(100, Math.round(score)));
  const bar = $(barId);
  const val = $(valId);
  if (bar) {
    bar.style.width = `${s}%`;
    bar.dataset.level = s >= 80 ? 'good' : s >= 50 ? 'warn' : 'low';
  }
  if (val) val.textContent = String(s);
}

function updateLiveScores() {
  const title = $('title').value.trim();
  const seo = ($('seoTitle').value || title).trim();
  const desc = $('description').value.trim();
  const body = $('body').value.trim();
  const words = body ? body.split(/\s+/).filter(Boolean).length : 0;
  const h2 = (body.match(/^##\s+\S/gm) || []).length;
  const h3 = (body.match(/^###\s+\S/gm) || []).length;
  const quick = $('quickAnswer').value.trim();
  const takeaways = $('takeaways').value.split('\n').filter(l => l.trim()).length;
  const faqs = parseFaqs().length;
  const sources = parseSources().filter(s => s.url.startsWith('https://')).length;
  const img = $('image').value.trim();
  const alt = $('alt').value.trim();
  const imgW = Number($('imageWidth').value) || 0;
  const imgH = Number($('imageHeight').value) || 0;
  const inlineLink = /\[[^\]]+\]\(https:\/\/[^)]+\)/.test(body);
  const aiHits = (body.match(AI_TELL_RX) || []).length;

  let seoScore = 0;
  if (seo.length >= 30 && seo.length <= 60) seoScore += 30;
  else if (seo.length > 0) seoScore += 12;
  if (desc.length >= 80 && desc.length <= 160) seoScore += 25;
  else if (desc.length > 0) seoScore += 10;
  if (h2 >= 2) seoScore += 20;
  if (sources >= 1) seoScore += 15;
  if (inlineLink) seoScore += 10;

  let discScore = 0;
  if (/\d|why|how|who|inside|exposed|missing|court|rti|supreme|pmo|data|report|leak/i.test(title) && title.length <= 95 && title.length >= 25) discScore += 35;
  else if (title.length >= 15) discScore += 15;
  if (img.startsWith('https://') && imgW >= 1200 && imgW > imgH) discScore += 45;
  else if (img.startsWith('https://')) discScore += 20;
  if (alt.length >= 10) discScore += 20;

  let aeoScore = 0;
  if (quick.length >= 60) aeoScore += 40;
  if (takeaways >= 2) aeoScore += 30;
  if (faqs >= 2) aeoScore += 30;
  else if (faqs === 1) aeoScore += 15;

  let humanScore = 100;
  if (!words) humanScore = 0;
  else {
    humanScore -= Math.min(50, aiHits * 12);
    const longParas = body.split(/\n\s*\n/).filter(p => !p.trim().startsWith('#') && p.trim().split(/\s+/).length > 110).length;
    humanScore -= Math.min(30, longParas * 10);
    if (words >= 800 && h3 === 0) humanScore -= 15;
    if (words < 200) humanScore = Math.min(humanScore, 60);
  }
  humanScore = Math.max(0, humanScore);

  const total = Math.round((seoScore * 0.3) + (discScore * 0.25) + (aeoScore * 0.25) + (humanScore * 0.2));
  setMeter('mSeo', 'vSeo', seoScore);
  setMeter('mDisc', 'vDisc', discScore);
  setMeter('mAeo', 'vAeo', aeoScore);
  setMeter('mHuman', 'vHuman', humanScore);

  const ring = $('scoreRing');
  if (ring) {
    ring.style.setProperty('--score', String(total));
    ring.dataset.level = total >= 80 ? 'good' : total >= 50 ? 'warn' : 'low';
  }
  if ($('scoreValue')) $('scoreValue').textContent = String(total);
  if ($('heroScore')) $('heroScore').innerHTML = `${total}<small>/100</small>`;
  if ($('scoreVerdict')) {
    $('scoreVerdict').textContent =
      total >= 85 ? 'Ready to fly' :
      total >= 65 ? 'Strong draft' :
      total >= 40 ? 'Needs polish' :
      words ? 'Keep building' : 'Start writing';
  }
}

function updateStats() {
  const titleLen = $('title').value.length;
  const seoLen = ($('seoTitle').value || $('title').value).length;
  const descLen = $('description').value.length;
  const quickLen = $('quickAnswer').value.length;
  const words = $('body').value.trim().split(/\s+/).filter(Boolean).length;
  const mins = Math.max(1, Math.round(words / 210));
  $('titleCount').textContent = `${titleLen}/180`;
  $('seoTitleCount').textContent = `${seoLen}/60`;
  $('seoTitleCount').classList.toggle('over', seoLen > 60);
  $('descCount').textContent = `${descLen}/160`;
  $('descCount').classList.toggle('over', descLen > 160);
  $('quickCount').textContent = `${quickLen}/420`;
  $('wordStats').textContent = `${words} words · ${mins} min`;
  $('discoverRead').textContent = `${mins} min read`;

  const seoBar = $('seoBar');
  if (seoBar) {
    seoBar.style.width = `${Math.min(100, (seoLen / 60) * 100)}%`;
    seoBar.dataset.level = seoLen > 60 ? 'low' : seoLen >= 30 ? 'good' : 'warn';
  }
  const descBar = $('descBar');
  if (descBar) {
    descBar.style.width = `${Math.min(100, (descLen / 160) * 100)}%`;
    descBar.dataset.level = descLen > 160 ? 'low' : descLen >= 80 ? 'good' : 'warn';
  }
}

function preview() {
  const title = $('title').value.trim();
  const seo = $('seoTitle').value.trim() || title;
  const desc = $('description').value.trim();
  const section = $('section').value || 'Investigation';
  const img = $('image').value.trim();

  $('previewTitle').textContent = seo || 'Your article title';
  $('previewDescription').textContent = desc || 'Your article summary';
  $('discoverTitle').textContent = title || 'Your headline appears here';
  $('discoverBadge').textContent = section.toUpperCase();

  const media = $('discoverMedia');
  if (media) {
    if (/^https:\/\//.test(img)) {
      media.style.backgroundImage = `linear-gradient(180deg, rgba(10,18,32,0.08) 0%, rgba(10,18,32,0.68) 100%), url("${img.replace(/"/g, '%22')}")`;
      media.classList.add('has-image');
    } else {
      media.style.backgroundImage = '';
      media.classList.remove('has-image');
    }
  }
}

function updateAll() {
  updateStats();
  preview();
  updateLiveScores();
}

function message(text) { $('message').textContent = text; }

async function api(data) {
  const r = await fetch('/api/newsroom', {
    method: 'POST',
    credentials: 'same-origin',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify(data),
  });
  const result = await r.json();
  if (!r.ok) throw Error(result.error || 'Newsroom request failed.');
  return result;
}

async function run(button, action) {
  button.disabled = true;
  message('Working…');
  try {
    await action();
  } catch (e) {
    message(e.message);
  } finally {
    button.disabled = false;
  }
}

async function copy(value, label = 'Copied to clipboard.') {
  await navigator.clipboard.writeText(value);
  message(label);
}

function checks(items) {
  $('checks').replaceChildren(...items.map(c => {
    const p = document.createElement('p');
    p.className = c.ok ? 'ok' : 'review';
    p.textContent = `${c.ok ? '✓' : '•'} ${c.label}`;
    return p;
  }));
}

function localSocialKit(a) {
  const url = `https://thenitishkr.in/news/${a.slug || 'your-slug'}/`;
  const takeawayList = a.takeaways
    ? a.takeaways.split('\n').map(t => t.replace(/^[-*•]\s*/, '').trim()).filter(Boolean)
    : [];
  const bullets = takeawayList.length ? takeawayList.slice(0, 3).map(t => `• ${t}`).join('\n') : `• ${a.description}`;
  return {
    xThread: [
      `1/ ${a.title}\n\n${a.quickAnswer || a.description}\n\nFull report: ${url}`,
      ...takeawayList.slice(0, 3).map((t, i) => `${i + 2}/ ${t}`),
      `${Math.min(takeawayList.length, 3) + 2}/ Primary records & evidence trail: ${url}\n\n#India #PublicInterest`,
    ].join('\n\n---\n\n'),
    linkedin: `${a.title}\n\n${a.quickAnswer || a.description}\n\nKey findings:\n${bullets}\n\nRead the full report & records: ${url}`,
    whatsapp: `*${a.title}*\n\n${a.description}\n\n${bullets}\n\nFull report: ${url}`,
    substack: `${a.title}\n\n${a.description}\n\n${a.quickAnswer ? a.quickAnswer + '\n\n' : ''}Read the full article and evidence: ${url}\n\nTHENITISHKR`,
  };
}

function scheduleAutosave() {
  clearTimeout(autosaveTimer);
  autosaveTimer = setTimeout(() => {
    try {
      const data = article();
      if (data.title || data.body) {
        localStorage.setItem(DRAFT_KEY, JSON.stringify(data));
        if (!loadedSlug) $('state').textContent = 'Saved locally';
      }
    } catch {}
  }, 550);
}

function insertMarkdown(kind) {
  const area = $('body');
  const start = area.selectionStart ?? area.value.length;
  const end = area.selectionEnd ?? start;
  const selected = area.value.slice(start, end);
  let insert = '';
  switch (kind) {
    case 'h2': insert = `\n\n## ${selected || 'Section heading'}\n\n`; break;
    case 'h3': insert = `\n\n### ${selected || 'Subheading'}\n\n`; break;
    case 'bold': insert = `**${selected || 'key fact'}**`; break;
    case 'italic': insert = `*${selected || 'emphasis'}*`; break;
    case 'link': insert = `[${selected || 'source label'}](https://)`; break;
    case 'quote': insert = `\n\n> ${selected || 'Direct quote from record.'}\n\n`; break;
    case 'bullet': insert = `\n- ${selected || 'Point'}\n`; break;
    default: return;
  }
  area.setRangeText(insert, start, end, 'end');
  area.focus();
  updateAll();
  scheduleAutosave();
}

try {
  if (localStorage.getItem(DRAFT_KEY)) $('restoreBanner').hidden = false;
} catch {}

$('restoreLocal').addEventListener('click', () => {
  try {
    load(JSON.parse(localStorage.getItem(DRAFT_KEY)));
    $('restoreBanner').hidden = true;
    message('Local autosave restored.');
  } catch (e) {
    message(e.message);
  }
});
$('discardLocal').addEventListener('click', () => {
  try { localStorage.removeItem(DRAFT_KEY); } catch {}
  $('restoreBanner').hidden = true;
  message('Local autosave discarded.');
});

document.querySelectorAll('[data-md]').forEach(btn => {
  btn.addEventListener('click', () => insertMarkdown(btn.dataset.md));
});

$('title').addEventListener('input', () => {
  if (!slugEditedManually && !loadedSlug) $('slug').value = slugify($('title').value);
  updateAll();
  scheduleAutosave();
});
$('slug').addEventListener('input', () => {
  slugEditedManually = Boolean($('slug').value.trim());
  if ($('slug').value !== loadedSlug) revision = null;
  scheduleAutosave();
});
[...fields, 'sources', 'faqs'].forEach(id => {
  if (id === 'title' || id === 'slug' || !$(id)) return;
  $(id).addEventListener('input', () => {
    updateAll();
    scheduleAutosave();
  });
});

$('audit').addEventListener('click', () => run($('audit'), async () => {
  const r = await api({ action: 'audit', article: article() });
  checks(r.checks);
  message('Server SEO, AEO & human-voice audit complete.');
}));

$('copyX').addEventListener('click', () => run($('copyX'), () => copy(localSocialKit(article()).xThread, 'X thread copied.')));
$('copyLinkedIn').addEventListener('click', () => run($('copyLinkedIn'), () => copy(localSocialKit(article()).linkedin, 'LinkedIn post copied.')));
$('copyWhatsApp').addEventListener('click', () => run($('copyWhatsApp'), () => copy(localSocialKit(article()).whatsapp, 'WhatsApp summary copied.')));
$('newsletter').addEventListener('click', () => run($('newsletter'), () => copy(localSocialKit(article()).substack, 'Substack excerpt copied.')));

$('prompt').addEventListener('click', () => run($('prompt'), () => copy(
  `Review this original THENITISHKR article for human readability, Google Discover, and AI answer engines (AEO). Flag any robotic/LLM phrasing, passive intros, missing dates or attributions, and suggest: (1) a sharper headline, (2) a 50-word quick answer, (3) 3 key takeaways, and (4) 3 reader FAQs. Do not fabricate citations, facts, or dates.\n\n${JSON.stringify(article(), null, 2)}`,
  'AI editorial brief copied.'
)));

$('ai').addEventListener('click', () => run($('ai'), async () => {
  if (!window.confirm('Send this article and public source references to your configured AI provider for editorial suggestions?')) {
    message('AI review canceled.');
    return;
  }
  const r = await api({ action: 'ai', article: article() });
  $('aiResult').textContent = r.suggestions;
  $('aiResult').hidden = false;
  message('AI suggestions ready. Verify them manually.');
}));

$('download').addEventListener('click', () => {
  const blob = new Blob([JSON.stringify(article(), null, 2)], { type: 'application/json' });
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = `${$('slug').value || 'thenitishkr-draft'}.json`;
  a.click();
  URL.revokeObjectURL(url);
  message('Draft downloaded.');
});

$('upload').addEventListener('change', async () => {
  try {
    const f = $('upload').files[0];
    if (!f || f.size > 1000000) throw Error('Choose a JSON draft under 1 MB.');
    load(JSON.parse(await f.text()));
    revision = null;
    loadedSlug = null;
    $('confirmed').checked = false;
    $('state').textContent = 'Draft';
    message('Draft restored.');
  } catch (e) {
    message(e.message);
  }
});

$('listArticles').addEventListener('click', () => run($('listArticles'), async () => {
  const r = await api({ action: 'list' });
  const picker = $('articlePicker');
  picker.replaceChildren(
    Object.assign(document.createElement('option'), { value: '', textContent: 'Select a folder…' }),
    ...(r.slugs || []).map(slug => Object.assign(document.createElement('option'), { value: slug, textContent: slug }))
  );
  picker.hidden = false;
  message(`Found ${(r.slugs || []).length} folders in site/news/.`);
}));

$('articlePicker').addEventListener('change', () => {
  const val = $('articlePicker').value;
  if (!val) return;
  $('slug').value = val;
  slugEditedManually = true;
});

$('load').addEventListener('click', () => run($('load'), async () => {
  const r = await api({ action: 'load', slug: $('slug').value });
  load(r.article);
  revision = r.revision;
  loadedSlug = r.article.slug;
  $('confirmed').checked = false;
  $('state').textContent = 'Editing live';
  message('Current version loaded.');
}));

$('story').addEventListener('submit', e => {
  e.preventDefault();
  run($('publish'), async () => {
    if (!$('confirmed').checked) throw Error('Confirm editorial review before publishing.');
    const a = article();
    if (!window.confirm(`Release “${a.title}” publicly at /news/${a.slug}/?`)) {
      message('Release canceled.');
      return;
    }
    const r = await api({ action: 'publish', article: a, revision, confirm: true });
    revision = r.revision;
    loadedSlug = a.slug;
    $('confirmed').checked = false;
    $('state').textContent = 'Committed';
    try { localStorage.removeItem(DRAFT_KEY); } catch {}
    $('message').replaceChildren(
      document.createTextNode('Committed! Check production release before sharing: '),
      Object.assign(document.createElement('a'), { href: r.url, textContent: r.url })
    );
  });
});

$('articlePreview').addEventListener('click', () => run($('articlePreview'), async () => {
  const r = await api({ action: 'preview', article: article() });
  $('articleFrame').srcdoc = r.html;
  $('articleDialog').showModal();
  message('Private preview ready.');
}));
$('closePreview').addEventListener('click', () => $('articleDialog').close());
$('articleDialog').addEventListener('close', () => { $('articleFrame').srcdoc = ''; });

updateAll();
