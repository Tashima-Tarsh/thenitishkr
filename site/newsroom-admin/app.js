'use strict';

const $ = id => document.getElementById(id);
const fields = ['title', 'seoTitle', 'slug', 'lang', 'type', 'section', 'tags', 'description', 'quickAnswer', 'takeaways', 'body', 'image', 'alt', 'imageWidth', 'imageHeight', 'translation', 'updateNote'];
const DRAFT_KEY = 'thenitishkr_newsroom_autosave_v2';
let revision = null;
let loadedSlug = null;
let slugEditedManually = false;
let autosaveTimer = null;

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
  updateStats();
  preview();
}

function slugify(value) {
  return String(value || '')
    .toLowerCase()
    .replace(/[^a-z0-9\s-]/g, '')
    .trim()
    .replace(/\s+/g, '-')
    .replace(/-+/g, '-')
    .slice(0, 80);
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
  $('wordStats').textContent = `${words} words · ${mins} min read`;
}

function preview() {
  $('previewTitle').textContent = $('seoTitle').value || $('title').value || 'Your article title';
  $('previewDescription').textContent = $('description').value || 'Your article summary';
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
    p.textContent = `${c.ok ? '✓' : 'Review:'} ${c.label}`;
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
      if (data.title || data.body) localStorage.setItem(DRAFT_KEY, JSON.stringify(data));
    } catch {}
  }, 500);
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
  updateStats();
  scheduleAutosave();
}

// Check for unsaved local draft on load.
try {
  const saved = localStorage.getItem(DRAFT_KEY);
  if (saved) $('restoreBanner').hidden = false;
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
  updateStats();
  preview();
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
    updateStats();
    preview();
    scheduleAutosave();
  });
});

$('audit').addEventListener('click', () => run($('audit'), async () => {
  const r = await api({ action: 'audit', article: article() });
  checks(r.checks);
  message('Full SEO, AEO & human-voice audit complete.');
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
  message('Draft downloaded. Nothing published.');
});

$('upload').addEventListener('change', async () => {
  try {
    const f = $('upload').files[0];
    if (!f || f.size > 1000000) throw Error('Choose a JSON draft under 1 MB.');
    load(JSON.parse(await f.text()));
    revision = null;
    loadedSlug = null;
    $('confirmed').checked = false;
    $('state').textContent = 'Draft · not published';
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
  message(`Found ${(r.slugs || []).length} folders in site/news/. Only CMS-created articles can be edited here.`);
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
  $('state').textContent = 'Editing published article';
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
    $('state').textContent = 'Committed · deployment pending';
    try { localStorage.removeItem(DRAFT_KEY); } catch {}
    $('message').replaceChildren(
      document.createTextNode('GitHub commit created. Check production release before sharing: '),
      Object.assign(document.createElement('a'), { href: r.url, textContent: r.url })
    );
  });
});

$('articlePreview').addEventListener('click', () => run($('articlePreview'), async () => {
  const r = await api({ action: 'preview', article: article() });
  $('articleFrame').srcdoc = r.html;
  $('articleDialog').showModal();
  message('Private preview ready. Nothing published.');
}));
$('closePreview').addEventListener('click', () => $('articleDialog').close());
$('articleDialog').addEventListener('close', () => { $('articleFrame').srcdoc = ''; });

updateStats();
preview();
