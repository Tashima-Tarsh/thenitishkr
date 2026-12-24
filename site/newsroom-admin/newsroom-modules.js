'use strict';

(() => {
  const $ = id => document.getElementById(id);
  const VIEW_META = {
    overview: ['Newsroom Overview', 'Live inventory of drafts, published records, research documents, and service bindings.'],
    create: ['Article studio', 'Write human-first investigations, verify evidence, tune SEO/AEO/GEO live, and publish safely.'],
    'all-articles': ['All Articles', 'Unified view of published GitHub articles and saved drafts.'],
    drafts: ['Drafts & Versions', 'Multi-draft local (IndexedDB) and Cloudflare D1 persistence with revision snapshots and trash.'],
    scheduled: ['Scheduled Articles', 'Editorial scheduling in Asia/Kolkata (IST) persisted as UTC.'],
    published: ['Published Articles', 'Live records committed to site/news/ on GitHub.'],
    'ai-studio': ['AI Writing Studio', 'Generate complete investigative drafts from raw notes and authorized research documents.'],
    humaniser: ['Personalised Humaniser', 'Editorial rewriting with protected quotes/dates/numbers and word-level diffing.'],
    translator: ['Hindi-English Translator', 'Bilingual en-IN ↔ hi-IN translation with Hindi slug transliteration and hreflang pairing.'],
    'media-library': ['Central Media Library', 'Upload, measure, compress, and manage public media assets and metadata.'],
    'image-studio': ['Image Creation Studio', 'Design editorial covers, social cards, timelines, and redacted graphics with Fabric.js.'],
    'research-library': ['Research & Evidence Library', 'Private PDF/DOCX extraction and Hindi/English OCR isolated from public publishing.'],
    'source-manager': ['Source Manager', 'Verified primary records, authorities, and credibility notes.'],
    'seo-intel': ['SEO Intelligence', 'Deep technical, semantic, heading, and broken-link diagnostics.'],
    'aeo-intel': ['AEO Intelligence', 'Quick Answer, Key Takeaways, FAQPage, and entity attribution readiness.'],
    'geo-intel': ['GEO Intelligence', 'Claim-to-source mapping and citation completeness checks.'],
    'search-indexing': ['Search & Indexing Command Centre', 'Track commit, CI, live HTTP verification, sitemaps, IndexNow, and GSC status independently.'],
    analytics: ['Analytics Dashboard', 'Authorized Search Console and GA4 metrics via Apache ECharts.'],
    newsletter: ['Newsletter Composer', 'Build and export email & Substack dispatches.'],
    'social-distribution': ['Social Distribution', 'Generate and queue X, LinkedIn, WhatsApp, Facebook, Instagram, and Telegram copy.'],
    corrections: ['Corrections & Revisions', 'Compare saved snapshots and manage correction notices.'],
    settings: ['Newsroom Settings', 'Configuration status for AI models, storage, and editorial voice profiles.'],
    'system-health': ['System Health', 'Live status of Cloudflare D1, R2/S3, GitHub, AI, GSC, GA4, and Clerk.'],
    'activity-logs': ['Activity Logs', 'Audit trail of editorial actions and publication decisions.'],
  };

  let currentDraftId = localStorage.getItem('thenitishkr_current_draft_id') || null;
  let currentDraftRev = null;
  let lexicalInstance = null;
  let richMode = false;
  let fabricStudio = null;
  let uppyInstance = null;

  async function apiJson(path, { method = 'GET', body = null } = {}) {
    const res = await fetch(path, {
      method,
      headers: body ? { 'Content-Type': 'application/json' } : undefined,
      body: body ? JSON.stringify(body) : undefined,
    });
    const data = await res.json().catch(() => ({}));
    if (!res.ok) throw new Error(data.error || `Request failed (${res.status})`);
    return data;
  }

  function readEditorForm() {
    const fields = ['title', 'seoTitle', 'slug', 'lang', 'type', 'section', 'tags', 'description', 'quickAnswer', 'takeaways', 'body', 'image', 'alt', 'imageWidth', 'imageHeight', 'translation', 'updateNote'];
    const out = {};
    for (const f of fields) out[f] = ($(f)?.value || '').trim();
    out.sources = ($('sources')?.value || '').split('\n').filter(l => l.trim()).map(l => {
      const i = l.indexOf('|');
      return { title: i < 0 ? '' : l.slice(0, i).trim(), url: i < 0 ? l.trim() : l.slice(i + 1).trim() };
    });
    out.faqs = ($('faqs')?.value || '').split('\n').filter(l => l.trim()).map(l => {
      const i = l.indexOf('|');
      return i < 0 ? null : { question: l.slice(0, i).trim(), answer: l.slice(i + 1).trim() };
    }).filter(Boolean);
    return out;
  }

  function writeEditorForm(a) {
    for (const [k, v] of Object.entries(a || {})) {
      if (!$(k)) continue;
      if (k === 'tags' && Array.isArray(v)) $(k).value = v.join(', ');
      else if (k === 'takeaways' && Array.isArray(v)) $(k).value = v.join('\n');
      else if (k !== 'sources' && k !== 'faqs') $(k).value = v || '';
    }
    if (Array.isArray(a?.sources) && $('sources')) $('sources').value = a.sources.map(s => `${s.title} | ${s.url}`).join('\n');
    if (Array.isArray(a?.faqs) && $('faqs')) $('faqs').value = a.faqs.map(f => `${f.question} | ${f.answer}`).join('\n');
    if (lexicalInstance && richMode) lexicalInstance.setMarkdown($('body').value);
    $('title')?.dispatchEvent(new Event('input'));
  }

  function switchView(viewId) {
    if (!VIEW_META[viewId]) viewId = 'create';
    document.querySelectorAll('.nav-item').forEach(btn => btn.classList.toggle('is-active', btn.dataset.view === viewId));
    document.querySelectorAll('.nr-view').forEach(sec => {
      const active = sec.dataset.viewPanel === viewId;
      sec.hidden = !active;
      sec.classList.toggle('is-active', active);
    });
    const [title, sub] = VIEW_META[viewId];
    if ($('viewTitle')) $('viewTitle').textContent = title;
    if ($('viewSubtitle')) $('viewSubtitle').textContent = sub;

    if (viewId === 'overview') refreshOverview();
    if (viewId === 'drafts') refreshDrafts();
    if (viewId === 'image-studio') initImageStudio();
    if (viewId === 'media-library') initMediaLibrary();
    if (viewId === 'research-library') refreshResearchDocs();
    if (viewId === 'system-health') refreshSystemHealth();
    if (viewId === 'activity-logs') refreshActivityLogs();
    if (viewId === 'corrections') refreshRevisions();
    if (viewId === 'translator' && $('trSourcePreview')) {
      const a = readEditorForm();
      $('trSourcePreview').value = `${a.title}\n\n${a.body}`;
      $('trSlugPreview').value = window.NewsroomLibs?.slugifyMultilingual(a.title || '') || '';
    }
  }

  // Sidebar & Topbar Controls
  document.querySelectorAll('.nav-item').forEach(btn => btn.addEventListener('click', () => switchView(btn.dataset.view)));
  document.querySelectorAll('[data-goto]').forEach(btn => btn.addEventListener('click', () => switchView(btn.dataset.goto)));

  $('sidebarToggle')?.addEventListener('click', () => {
    const shell = $('newsroomShell');
    const collapsed = shell.classList.toggle('is-collapsed');
    $('sidebarToggle').setAttribute('aria-expanded', String(!collapsed));
  });

  $('focusModeBtn')?.addEventListener('click', () => {
    const active = document.body.classList.toggle('focus-mode');
    $('focusModeBtn').setAttribute('aria-pressed', String(active));
    switchView('create');
  });

  $('fullscreenBtn')?.addEventListener('click', async () => {
    if (!document.fullscreenElement) {
      await document.documentElement.requestFullscreen?.().catch(() => {});
      $('fullscreenBtn').setAttribute('aria-pressed', 'true');
    } else {
      await document.exitFullscreen?.().catch(() => {});
      $('fullscreenBtn').setAttribute('aria-pressed', 'false');
    }
  });

  // Command Palette (Ctrl+K / Cmd+K)
  function openCommandPalette() {
    const dlg = $('cmdPaletteDialog');
    if (!dlg) return;
    renderCmdResults('');
    dlg.showModal();
    $('cmdSearchInput')?.focus();
  }
  function renderCmdResults(q) {
    const box = $('cmdResults');
    if (!box) return;
    const term = q.trim().toLowerCase();
    const items = Object.entries(VIEW_META).filter(([id, [t]]) => !term || `${id.replace(/-/g, ' ')} ${t}`.toLowerCase().includes(term));
    box.replaceChildren(...items.map(([id, [t]]) => {
      const b = document.createElement('button');
      b.type = 'button';
      b.className = 'cmd-item';
      b.textContent = `${t} (${id})`;
      b.addEventListener('click', () => {
        $('cmdPaletteDialog').close();
        switchView(id);
      });
      return b;
    }));
  }
  $('cmdPaletteBtn')?.addEventListener('click', openCommandPalette);
  $('cmdSearchInput')?.addEventListener('input', e => renderCmdResults(e.target.value));
  document.addEventListener('keydown', e => {
    if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === 'k') {
      e.preventDefault();
      openCommandPalette();
    }
  });

  // Lexical Rich Text Toggle + Exports + Transliteration + Cover Dimension Auto-Measure
  $('toggleRichEditor')?.addEventListener('click', () => {
    const host = $('lexicalHost');
    const ta = $('body');
    if (!host || !ta || !window.NewsroomLibs) return;
    richMode = !richMode;
    if (richMode) {
      if (!lexicalInstance) {
        lexicalInstance = window.NewsroomLibs.mountLexicalEditor(host, {
          initialMarkdown: ta.value,
          onChange(md) {
            ta.value = md;
            ta.dispatchEvent(new Event('input'));
          },
        });
      } else {
        lexicalInstance.setMarkdown(ta.value);
      }
      host.hidden = false;
      ta.hidden = true;
      $('toggleRichEditor').textContent = 'Markdown Mode';
    } else {
      ta.value = lexicalInstance.getMarkdown();
      host.hidden = true;
      ta.hidden = false;
      $('toggleRichEditor').textContent = 'Rich Editor';
      ta.dispatchEvent(new Event('input'));
    }
  });

  document.querySelectorAll('[data-lex]').forEach(btn => btn.addEventListener('click', () => {
    if (lexicalInstance) lexicalInstance.format(btn.dataset.lex);
  }));

  $('transliterateBtn')?.addEventListener('click', () => {
    const title = $('title')?.value || '';
    if (window.NewsroomLibs) $('slug').value = window.NewsroomLibs.slugifyMultilingual(title);
  });

  $('measureCoverBtn')?.addEventListener('click', async () => {
    const url = $('image')?.value?.trim();
    if (!url || !window.NewsroomLibs) return;
    try {
      const dims = await window.NewsroomLibs.measureImageDimensions(url);
      $('imageWidth').value = dims.width;
      $('imageHeight').value = dims.height;
      $('imageWidth').dispatchEvent(new Event('input'));
      if ($('message')) $('message').textContent = `Measured cover: ${dims.width}×${dims.height}px.`;
    } catch (err) {
      if ($('message')) $('message').textContent = err.message;
    }
  });

  $('exportMdBtn')?.addEventListener('click', () => {
    const a = readEditorForm();
    const md = `# ${a.title}\n\n${a.description}\n\n${a.body}`;
    const blob = new Blob([md], { type: 'text/markdown;charset=utf-8' });
    const u = URL.createObjectURL(blob);
    Object.assign(document.createElement('a'), { href: u, download: `${a.slug || 'article'}.md` }).click();
    URL.revokeObjectURL(u);
  });

  $('exportHtmlBtn')?.addEventListener('click', () => {
    const html = lexicalInstance ? lexicalInstance.getSanitizedHtml() : (window.NewsroomLibs?.sanitizeHtml($('body').value) || '');
    const blob = new Blob([html], { type: 'text/html;charset=utf-8' });
    const u = URL.createObjectURL(blob);
    Object.assign(document.createElement('a'), { href: u, download: `${$('slug').value || 'article'}.html` }).click();
    URL.revokeObjectURL(u);
  });

  // Multi-Draft & Revision Persistence (Dexie + D1)
  async function saveDraftAndSnapshot() {
    const payload = readEditorForm();
    if (window.NewsroomLibs) {
      const saved = await window.NewsroomLibs.saveLocalDraft({
        id: currentDraftId,
        slug: payload.slug || 'untitled',
        title: payload.title || 'Untitled draft',
        lang: payload.lang || 'en-IN',
        status: 'DRAFT',
        payload,
      });
      currentDraftId = saved.id;
      localStorage.setItem('thenitishkr_current_draft_id', currentDraftId);
      await window.NewsroomLibs.saveLocalRevision(currentDraftId, `Snapshot (${new Date().toLocaleTimeString()})`, payload);
    }
    try {
      const res = await apiJson('/api/newsroom/drafts', {
        method: 'POST',
        body: { id: currentDraftId, payload, expectedRevision: currentDraftRev },
      });
      currentDraftRev = res.revision;
      if ($('message')) $('message').textContent = `Draft saved locally & to D1 (rev ${res.revision}).`;
    } catch {
      if ($('message')) $('message').textContent = 'Draft saved locally in IndexedDB.';
    }
  }
  $('saveDraftNowBtn')?.addEventListener('click', saveDraftAndSnapshot);

  async function refreshDrafts() {
    const list = $('draftsList');
    if (!list || !window.NewsroomLibs) return;
    const includeTrashed = Boolean($('showTrashedDrafts')?.checked);
    const local = await window.NewsroomLibs.listLocalDrafts({ includeTrashed });
    list.replaceChildren(...(local.length ? local.map(d => {
      const row = document.createElement('div');
      row.className = 'nr-list-item';
      const info = document.createElement('div');
      info.innerHTML = `<strong>${d.title || 'Untitled'}</strong><small>${d.slug} · ${d.lang} · ${d.updatedAt}</small>`;
      const acts = document.createElement('div');
      acts.className = 'nr-list-actions';
      const loadBtn = Object.assign(document.createElement('button'), { type: 'button', className: 'btn-primary', textContent: 'Open' });
      loadBtn.addEventListener('click', () => {
        currentDraftId = d.id;
        writeEditorForm(d.payload);
        switchView('create');
      });
      const trashBtn = Object.assign(document.createElement('button'), { type: 'button', className: 'btn-secondary', textContent: d.isTrashed ? 'Restore' : 'Trash' });
      trashBtn.addEventListener('click', async () => {
        await window.NewsroomLibs.newsroomDb.drafts.update(d.id, { isTrashed: d.isTrashed ? 0 : 1 });
        refreshDrafts();
      });
      acts.append(loadBtn, trashBtn);
      row.append(info, acts);
      return row;
    }) : [Object.assign(document.createElement('p'), { className: 'studio-hint', textContent: 'No saved drafts yet.' })]));
  }
  $('newDraftBtn')?.addEventListener('click', () => {
    currentDraftId = null;
    currentDraftRev = null;
    localStorage.removeItem('thenitishkr_current_draft_id');
    $('story')?.reset();
    switchView('create');
  });
  $('syncDraftsBtn')?.addEventListener('click', saveDraftAndSnapshot);
  $('showTrashedDrafts')?.addEventListener('change', refreshDrafts);

  // Overview
  async function refreshOverview() {
    if (window.NewsroomLibs) {
      const drafts = await window.NewsroomLibs.listLocalDrafts();
      const docs = await window.NewsroomLibs.newsroomDb.research.toArray();
      if ($('ovDraftCount')) $('ovDraftCount').textContent = String(drafts.length);
      if ($('ovDocCount')) $('ovDocCount').textContent = String(docs.length);
      const box = $('overviewRecentDrafts');
      if (box) {
        box.replaceChildren(...drafts.slice(0, 5).map(d => {
          const item = document.createElement('div');
          item.className = 'nr-list-item';
          const btn = Object.assign(document.createElement('button'), { type: 'button', className: 'btn-secondary', textContent: 'Open' });
          btn.addEventListener('click', () => { currentDraftId = d.id; writeEditorForm(d.payload); switchView('create'); });
          item.innerHTML = `<div><strong>${d.title || 'Untitled'}</strong><small>${d.slug}</small></div>`;
          item.append(btn);
          return item;
        }));
      }
    }
    try {
      const h = await apiJson('/api/newsroom/workflow?view=health');
      if ($('ovAiStatus')) $('ovAiStatus').textContent = h.integrations.ai.configured ? 'Configured' : 'Not configured';
    } catch {
      if ($('ovAiStatus')) $('ovAiStatus').textContent = 'Unavailable';
    }
  }

  // Scheduled Articles
  $('scheduleSubmitBtn')?.addEventListener('click', async () => {
    try {
      const r = await apiJson('/api/newsroom/workflow', {
        method: 'POST',
        body: { action: 'schedule_article', slug: $('schedSlug').value.trim(), istDateTime: $('schedIst').value, draftId: currentDraftId || '' },
      });
      const list = $('scheduledList');
      if (list) list.prepend(Object.assign(document.createElement('div'), { className: 'nr-list-item', textContent: `Scheduled ${$('schedSlug').value} for ${r.scheduledAtIst} (UTC: ${r.scheduledAtUtc})` }));
    } catch (err) {
      alert(err.message);
    }
  });

  // Published & All Articles
  async function loadPublishedSlugs(targetEl) {
    try {
      const res = await apiJson('/api/newsroom', { method: 'POST', body: { action: 'list' } });
      const slugs = res.slugs || [];
      if ($('ovPubCount')) $('ovPubCount').textContent = String(slugs.length);
      if (targetEl) {
        targetEl.replaceChildren(...slugs.map(slug => {
          const row = document.createElement('div');
          row.className = 'nr-list-item';
          row.innerHTML = `<div><strong>${slug}</strong><small>/news/${slug}/</small></div>`;
          const btn = Object.assign(document.createElement('button'), { type: 'button', className: 'btn-secondary', textContent: 'Load in Editor' });
          btn.addEventListener('click', () => {
            $('slug').value = slug;
            $('load')?.click();
            switchView('create');
          });
          row.append(btn);
          return row;
        }));
      }
    } catch (err) {
      if (targetEl) targetEl.textContent = err.message;
    }
  }
  $('loadPublishedBtn')?.addEventListener('click', () => loadPublishedSlugs($('publishedList')));
  $('refreshAllArticlesBtn')?.addEventListener('click', () => loadPublishedSlugs($('allArticlesList')));

  // AI Writing Studio
  $('aiTestConnBtn')?.addEventListener('click', async () => {
    const st = $('aiStudioStatus');
    try {
      const r = await apiJson('/api/newsroom/ai?test=1');
      if (st) st.textContent = `Connected to ${r.model} in ${r.durationMs}ms.`;
    } catch (err) {
      if (st) st.textContent = err.message;
    }
  });

  $('aiGenerateBtn')?.addEventListener('click', async () => {
    const st = $('aiStudioStatus');
    const out = $('aiStudioOutput');
    if (st) st.textContent = 'Generating draft from raw notes...';
    try {
      const r = await apiJson('/api/newsroom/ai', {
        method: 'POST',
        body: {
          taskType: 'generate_article',
          mode: $('aiMode').value,
          wordCount: Number($('aiWordCount').value),
          lang: $('aiLang').value,
          notes: $('aiNotes').value,
        },
      });
      if (out) { out.hidden = false; out.textContent = r.content; }
      if (r.parsed) {
        writeEditorForm({ ...r.parsed, lang: $('aiLang').value });
        if (st) st.textContent = 'Draft generated and loaded into Article Studio for editorial review.';
      } else if (st) {
        st.textContent = 'AI response received (raw text).';
      }
    } catch (err) {
      if (st) st.textContent = err.message;
    }
  });

  // Personalised Humaniser
  $('humLoadFromEditorBtn')?.addEventListener('click', () => {
    if ($('humOriginal')) $('humOriginal').value = $('body')?.value || '';
  });

  function renderDiff(orig, rev, targetEl) {
    if (!targetEl || !window.NewsroomLibs) return;
    const parts = window.NewsroomLibs.diffTextWords(orig, rev);
    targetEl.replaceChildren(...parts.map(p => {
      const span = document.createElement('span');
      if (p.added) span.className = 'diff-add';
      else if (p.removed) span.className = 'diff-del';
      span.textContent = p.value;
      return span;
    }));
  }

  $('humRunBtn')?.addEventListener('click', async () => {
    const orig = $('humOriginal')?.value || '';
    const controls = Array.from(document.querySelectorAll('#humaniseControls input:checked')).map(c => c.value);
    try {
      const r = await apiJson('/api/newsroom/ai', {
        method: 'POST',
        body: { taskType: 'humanise', text: orig, controls, lang: $('lang')?.value || 'en-IN' },
      });
      $('humRevised').value = r.content;
      renderDiff(orig, r.content, $('humDiffView'));
    } catch (err) {
      $('humDiffView').textContent = err.message;
    }
  });

  $('humApplyBtn')?.addEventListener('click', () => {
    if ($('humRevised')?.value) {
      $('body').value = $('humRevised').value;
      $('body').dispatchEvent(new Event('input'));
      switchView('create');
    }
  });

  // Hindi-English Translator
  $('trRunBtn')?.addEventListener('click', async () => {
    const dir = $('trDirection').value;
    const targetLang = dir === 'en-hi' ? 'hi-IN' : 'en-IN';
    const glossary = Object.fromEntries(($('trGlossary').value || '').split('\n').map(l => l.split('=').map(s => s.trim())).filter(p => p[0] && p[1]));
    try {
      const r = await apiJson('/api/newsroom/ai', {
        method: 'POST',
        body: { taskType: 'translate', targetLang, glossary, article: readEditorForm() },
      });
      $('trTargetOutput').value = r.parsed ? `${r.parsed.title}\n\n${r.parsed.body}` : r.content;
      if (r.parsed?.title && window.NewsroomLibs) $('trSlugPreview').value = window.NewsroomLibs.slugifyMultilingual(r.parsed.title);
    } catch (err) {
      $('trTargetOutput').value = err.message;
    }
  });

  // Media Library
  function initMediaLibrary() {
    const el = $('uppyDashboard');
    if (el && !uppyInstance && window.NewsroomLibs) {
      uppyInstance = window.NewsroomLibs.createMediaUploader(el, {
        onComplete: () => refreshMediaGrid(),
      });
    }
    refreshMediaGrid();
  }

  async function refreshMediaGrid() {
    const grid = $('mediaGrid');
    if (!grid) return;
    try {
      const q = $('mediaSearchInput')?.value || '';
      const r = await apiJson(`/api/newsroom/media?q=${encodeURIComponent(q)}`);
      if (!r.configured) {
        grid.innerHTML = `<p class="studio-hint">${r.message}</p>`;
        return;
      }
      grid.replaceChildren(...(r.assets || []).map(a => {
        const card = document.createElement('div');
        card.className = 'nr-media-card';
        card.innerHTML = `<img src="${a.public_url}" alt="${a.alt_en || a.filename}"><strong>${a.filename}</strong><small>${a.width}×${a.height}px</small>`;
        const useBtn = Object.assign(document.createElement('button'), { type: 'button', className: 'btn-secondary', textContent: 'Use as Cover' });
        useBtn.addEventListener('click', () => {
          $('image').value = a.public_url;
          $('alt').value = a.alt_en || a.alt_hi || a.filename;
          $('imageWidth').value = a.width || 1200;
          $('imageHeight').value = a.height || 675;
          switchView('create');
        });
        card.append(useBtn);
        return card;
      }));
    } catch (err) {
      grid.textContent = err.message;
    }
  }
  $('mediaRefreshBtn')?.addEventListener('click', refreshMediaGrid);

  // Image Studio (Fabric.js)
  function initImageStudio() {
    const canvasEl = $('imageStudioCanvas');
    if (!canvasEl || fabricStudio || !window.NewsroomLibs) return;
    fabricStudio = window.NewsroomLibs.createImageStudio(canvasEl, { width: 1200, height: 675 });
    fabricStudio.applyTemplate('investigation');
  }
  $('tplInvestigationBtn')?.addEventListener('click', () => fabricStudio?.applyTemplate('investigation'));
  $('tplBreakingBtn')?.addEventListener('click', () => fabricStudio?.applyTemplate('breaking'));
  $('tplSocialBtn')?.addEventListener('click', () => fabricStudio?.applyTemplate('social'));
  $('tplTimelineBtn')?.addEventListener('click', () => fabricStudio?.applyTemplate('timeline'));
  $('studioAddTextBtn')?.addEventListener('click', () => fabricStudio?.addHeadline('New Text Layer'));
  $('studioRedactBtn')?.addEventListener('click', () => fabricStudio?.addRedactionBox());
  $('studioImgInput')?.addEventListener('change', async e => {
    const f = e.target.files?.[0];
    if (f && fabricStudio) await fabricStudio.addImageFromFile(f);
  });
  $('studioExportBtn')?.addEventListener('click', () => {
    if (!fabricStudio) return;
    const url = fabricStudio.exportDataUrl('png');
    Object.assign(document.createElement('a'), { href: url, download: `thenitishkr-graphic-${Date.now()}.png` }).click();
  });

  // Research & Evidence Library (PDF.js, Mammoth, Tesseract Hindi/English OCR)
  $('resFileInput')?.addEventListener('change', async e => {
    const file = e.target.files?.[0];
    const st = $('resExtractStatus');
    if (!file || !window.NewsroomLibs) return;
    if (st) st.textContent = `Extracting text / OCR from ${file.name}...`;
    try {
      const res = await window.NewsroomLibs.extractDocument(file, {
        ocrLang: $('resOcrLang')?.value || 'eng+hin',
        onProgress: p => { if (st) st.textContent = `Processing ${file.name}: ${p}%`; },
      });
      const id = `doc_${Date.now().toString(36)}`;
      await window.NewsroomLibs.newsroomDb.research.put({
        id,
        title: file.name,
        filename: file.name,
        visibility: $('resVisibility')?.value || 'private',
        extractionMethod: res.method,
        pageCount: res.pageCount,
        createdAt: new Date().toISOString(),
      });
      for (const pg of res.pages) {
        await window.NewsroomLibs.newsroomDb.researchPages.put({
          id: `${id}_p${pg.pageNumber}`,
          documentId: id,
          pageNumber: pg.pageNumber,
          text: pg.text,
        });
      }
      let syncNote = 'Saved locally (IndexedDB).';
      try {
        const fd = new FormData();
        fd.append('file', file);
        fd.append('title', file.name);
        fd.append('visibility', $('resVisibility')?.value || 'private');
        fd.append('pagesJson', JSON.stringify(res.pages.slice(0, 120)));
        const upRes = await fetch('/api/newsroom/research', { method: 'POST', body: fd, credentials: 'same-origin' });
        if (upRes.ok) syncNote = 'Synced to Cloudflare R2 + D1.';
      } catch {}
      if (st) st.textContent = `Extracted ${res.pageCount} page(s) via ${res.method}. ${syncNote}`;
      refreshResearchDocs();
    } catch (err) {
      if (st) st.textContent = err.message;
    }
  });

  async function refreshResearchDocs() {
    const list = $('researchDocsList');
    if (!list) return;
    let serverDocs = [];
    try {
      const sr = await apiJson('/api/newsroom/research');
      if (sr.configured && Array.isArray(sr.documents)) serverDocs = sr.documents;
    } catch {}
    const localDocs = window.NewsroomLibs
      ? await window.NewsroomLibs.newsroomDb.research.orderBy('createdAt').reverse().toArray()
      : [];
    const seen = new Set(serverDocs.map(d => d.title || d.filename));
    const combined = [
      ...serverDocs.map(d => ({ title: d.title || d.filename, visibility: d.visibility || 'private', pageCount: d.page_count || 1, method: 'Cloud R2/D1' })),
      ...localDocs.filter(d => !seen.has(d.title)).map(d => ({ title: d.title, visibility: d.visibility || 'private', pageCount: d.pageCount || 1, method: d.extractionMethod || 'Local' })),
    ];
    list.replaceChildren(...combined.map(d => {
      const row = document.createElement('div');
      row.className = 'nr-list-item';
      row.innerHTML = `<div><strong>${d.title}</strong><small>${String(d.visibility).toUpperCase()} · ${d.pageCount} page(s) · ${d.method}</small></div>`;
      return row;
    }));
  }

  // SEO / AEO / GEO Intelligence
  async function runServerSeo(targetEl, pick) {
    if (!targetEl) return;
    try {
      const r = await apiJson('/api/newsroom/seo', { method: 'POST', body: { action: 'audit_full', article: readEditorForm() } });
      const items = pick === 'aeo' ? r.aeoChecks : pick === 'geo' ? r.geoChecks : r.checks;
      targetEl.replaceChildren(...items.map(c => Object.assign(document.createElement('p'), { className: c.ok ? 'ok' : 'review', textContent: `${c.ok ? '✓' : '!'} ${c.label}` })));
    } catch (err) {
      targetEl.textContent = err.message;
    }
  }
  $('runDeepSeoBtn')?.addEventListener('click', () => runServerSeo($('deepSeoResults'), 'seo'));
  $('runAeoBtn')?.addEventListener('click', () => runServerSeo($('aeoResults'), 'aeo'));
  $('runGeoBtn')?.addEventListener('click', () => runServerSeo($('geoResults'), 'geo'));

  $('checkBrokenLinksBtn')?.addEventListener('click', async () => {
    const a = readEditorForm();
    const urls = [...a.sources.map(s => s.url), ...((a.body.match(/https:\/\/[^\s)]+/g) || []))];
    const r = await apiJson('/api/newsroom/seo', { method: 'POST', body: { action: 'check_links', urls } });
    $('deepSeoResults').replaceChildren(...r.results.map(x => Object.assign(document.createElement('p'), { className: x.ok ? 'ok' : 'review', textContent: `${x.ok ? '✓' : '✗'} [${x.status}] ${x.url}` })));
  });

  // Search & Indexing Command Centre
  function targetCanonicalUrl() {
    const raw = ($('idxSlug')?.value || $('slug')?.value || '').trim();
    if (raw.startsWith('https://')) return raw;
    return `https://thenitishkr.in/news/${raw.replace(/^\/+|\/+$/g, '')}/`;
  }
  $('verifyLiveBtn')?.addEventListener('click', async () => {
    const slug = ($('idxSlug')?.value || $('slug')?.value || '').trim();
    try {
      const r = await apiJson('/api/newsroom/workflow', { method: 'POST', body: { action: 'verify_live', slug } });
      $('indexingResults').textContent = `Status: ${r.status} (HTTP ${r.httpStatus}, canonical=${r.hasCanonical})`;
    } catch (err) {
      $('indexingResults').textContent = err.message;
    }
  });
  $('submitIndexNowBtn')?.addEventListener('click', async () => {
    try {
      const r = await apiJson('/api/newsroom/seo', { method: 'POST', body: { action: 'submit_indexnow', url: targetCanonicalUrl() } });
      $('indexingResults').textContent = `IndexNow HTTP ${r.status} for ${r.submitted.join(', ')}`;
    } catch (err) {
      $('indexingResults').textContent = err.message;
    }
  });
  $('gscInspectBtn')?.addEventListener('click', async () => {
    try {
      const r = await apiJson('/api/newsroom/seo', { method: 'POST', body: { action: 'gsc_inspect', url: targetCanonicalUrl() } });
      $('indexingResults').textContent = `GSC Status: ${r.status}`;
    } catch (err) {
      $('indexingResults').textContent = err.message;
    }
  });
  $('verifyDiscoveryBtn')?.addEventListener('click', async () => {
    try {
      const r = await apiJson('/api/newsroom/seo', { method: 'POST', body: { action: 'verify_discovery' } });
      $('indexingResults').replaceChildren(...r.checks.map(c => Object.assign(document.createElement('p'), { className: c.ok ? 'ok' : 'review', textContent: `${c.ok ? '✓' : '✗'} ${c.endpoint} (HTTP ${c.status})` })));
    } catch (err) {
      $('indexingResults').textContent = err.message;
    }
  });

  // Analytics (Honest Authorized Data Only)
  $('refreshAnalyticsBtn')?.addEventListener('click', async () => {
    const notice = $('analyticsNotice');
    try {
      const h = await apiJson('/api/newsroom/workflow?view=health');
      if (!h.integrations.ga4.configured && !h.integrations.gsc.configured) {
        if (notice) notice.textContent = 'GA4 and Google Search Console API credentials are not configured. No simulated or fake analytics will be shown.';
        return;
      }
      if (notice) notice.textContent = 'Connected to authorized analytics.';
    } catch (err) {
      if (notice) notice.textContent = err.message;
    }
  });

  // Newsletter & Social Distribution
  $('buildNewsletterBtn')?.addEventListener('click', () => {
    const a = readEditorForm();
    $('newsletterComposer').value = `${a.title}\n\n${a.quickAnswer || a.description}\n\nRead the full investigation: https://thenitishkr.in/news/${a.slug}/`;
  });
  $('copyNewsletterBtn')?.addEventListener('click', () => navigator.clipboard?.writeText($('newsletterComposer').value));
  $('generateSocialKitBtn')?.addEventListener('click', () => {
    const a = readEditorForm();
    const url = `https://thenitishkr.in/news/${a.slug}/`;
    $('socialOutputArea').innerHTML = `
      <div class="nr-list-item"><div><strong>X / Twitter</strong><small>${a.title} — ${url}</small></div></div>
      <div class="nr-list-item"><div><strong>LinkedIn</strong><small>${a.title}\n${a.description}\n${url}</small></div></div>
      <div class="nr-list-item"><div><strong>WhatsApp / Telegram</strong><small>*${a.title}*\n${url}</small></div></div>
    `;
  });

  // Corrections & Revisions
  async function refreshRevisions() {
    const list = $('revisionsList');
    if (!list || !window.NewsroomLibs || !currentDraftId) return;
    const revs = await window.NewsroomLibs.newsroomDb.revisions.where('draftId').equals(currentDraftId).reverse().toArray();
    list.replaceChildren(...revs.map(r => {
      const row = document.createElement('div');
      row.className = 'nr-list-item';
      row.innerHTML = `<div><strong>${r.label}</strong><small>${r.createdAt}</small></div>`;
      const btn = Object.assign(document.createElement('button'), { type: 'button', className: 'btn-secondary', textContent: 'Compare with Current' });
      btn.addEventListener('click', () => renderDiff(r.payload?.body || '', $('body')?.value || '', $('revisionDiffBox')));
      row.append(btn);
      return row;
    }));
  }

  // System Health & Activity Logs
  async function refreshSystemHealth() {
    const box = $('healthResults');
    if (!box) return;
    try {
      const h = await apiJson('/api/newsroom/workflow?view=health');
      box.replaceChildren(...Object.entries(h.integrations).map(([k, v]) =>
        Object.assign(document.createElement('p'), { className: v.configured ? 'ok' : 'review', textContent: `${v.configured ? '✓' : '!'} ${k}: ${v.configured ? 'Configured' : 'Not configured'}${v.mode ? ` (${v.mode})` : ''}` })
      ));
    } catch (err) {
      box.textContent = err.message;
    }
  }
  $('refreshHealthBtn')?.addEventListener('click', refreshSystemHealth);

  async function refreshActivityLogs() {
    const box = $('activityLogsList');
    if (!box) return;
    try {
      const r = await apiJson('/api/newsroom/workflow?view=logs');
      box.replaceChildren(...(r.items || []).map(l => Object.assign(document.createElement('div'), { className: 'nr-list-item', textContent: `[${l.created_at}] ${l.action} (${l.target_type} ${l.target_id})` })));
    } catch (err) {
      box.textContent = err.message;
    }
  }
  $('refreshLogsBtn')?.addEventListener('click', refreshActivityLogs);
})();
