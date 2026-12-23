'use strict';
const $=id=>document.getElementById(id);
const fields=['title','seoTitle','slug','lang','type','description','body','image','alt','imageWidth','imageHeight','translation'];
let revision=null,loadedSlug=null;
function article(){return Object.fromEntries([...fields.map(id=>[id,$(id).value.trim()]),['sources',$('sources').value.split('\n').filter(l=>l.trim()).map(l=>{const i=l.indexOf('|');return {title:i<0?'':l.slice(0,i).trim(),url:i<0?l.trim():l.slice(i+1).trim()};})]]);}
function load(a){fields.forEach(id=>{$(id).value=a[id]||'';});$('sources').value=(a.sources||[]).map(s=>`${s.title} | ${s.url}`).join('\n');preview();}
function preview(){ $('previewTitle').textContent=$('seoTitle').value||$('title').value||'Your article title';$('previewDescription').textContent=$('description').value||'Your article summary'; }
function message(text){$('message').textContent=text;}
async function api(data){const r=await fetch('/api/newsroom',{method:'POST',credentials:'same-origin',headers:{'Content-Type':'application/json'},body:JSON.stringify(data)});const result=await r.json();if(!r.ok)throw Error(result.error||'Newsroom request failed.');return result;}
async function run(button,action){button.disabled=true;message('Working…');try{await action();}catch(e){message(e.message);}finally{button.disabled=false;}}
async function copy(value){await navigator.clipboard.writeText(value);message('Copied to clipboard.');}
function checks(items){$('checks').replaceChildren(...items.map(c=>{const p=document.createElement('p');p.className=c.ok?'ok':'review';p.textContent=`${c.ok?'✓':'Review:'} ${c.label}`;return p;}));}
function exportText(a){if(!a.slug||!a.description||!a.title)throw Error('Enter headline, slug and search summary first.');return `${a.title}\n\n${a.description}\n\nRead the full article and evidence: https://thenitishkr.in/news/${a.slug}/\n\nTHENITISHKR`;}
$('title').addEventListener('input',preview);$('seoTitle').addEventListener('input',preview);$('description').addEventListener('input',preview);
$('slug').addEventListener('input',()=>{if($('slug').value!==loadedSlug)revision=null;});
$('audit').addEventListener('click',()=>run($('audit'),async()=>{const r=await api({action:'audit',article:article()});checks(r.checks);message('Editorial checks complete. Verify the evidence before release.');}));
$('prompt').addEventListener('click',()=>run($('prompt'),()=>copy(`Review this original THENITISHKR article for readers and search discoverability. Apply natural search intent, clear headlines, direct answers where relevant, relevant internal links, source verification, and Hindi/English language accuracy. Do not fabricate citations, change facts, add unsupported allegations, or create false freshness. Return suggestions separately, not an altered article.\n\n${JSON.stringify(article(),null,2)}`)));
$('ai').addEventListener('click',()=>run($('ai'),async()=>{if(!window.confirm('Send this article and public source references to your configured AI provider for editorial suggestions?')){message('AI review canceled.');return;}const r=await api({action:'ai',article:article()});$('aiResult').textContent=r.suggestions;$('aiResult').hidden=false;message('AI suggestions ready. Verify them manually.');}));
$('newsletter').addEventListener('click',()=>run($('newsletter'),()=>copy(exportText(article()))));
$('download').addEventListener('click',()=>{const blob=new Blob([JSON.stringify(article(),null,2)],{type:'application/json'});const url=URL.createObjectURL(blob);const a=document.createElement('a');a.href=url;a.download='thenitishkr-draft.json';a.click();URL.revokeObjectURL(url);message('Draft downloaded. Nothing published.');});
$('upload').addEventListener('change',async()=>{try{const f=$('upload').files[0];if(!f||f.size>1000000)throw Error('Choose a JSON draft under 1 MB.');load(JSON.parse(await f.text()));revision=null;loadedSlug=null;$('confirmed').checked=false;$('state').textContent='Draft · not published';message('Draft restored.');}catch(e){message(e.message);}});
$('load').addEventListener('click',()=>run($('load'),async()=>{const r=await api({action:'load',slug:$('slug').value});load(r.article);revision=r.revision;loadedSlug=r.article.slug;$('confirmed').checked=false;$('state').textContent='Editing published article';message('Current version loaded.');}));
$('story').addEventListener('submit',e=>{e.preventDefault();run($('publish'),async()=>{if(!$('confirmed').checked)throw Error('Confirm editorial review before publishing.');const a=article();if(!window.confirm(`Release “${a.title}” publicly at /news/${a.slug}/?`)) {message('Release canceled.');return;}const r=await api({action:'publish',article:a,revision,confirm:true});revision=r.revision;loadedSlug=a.slug;$('confirmed').checked=false;$('state').textContent='Committed · deployment pending';$('message').replaceChildren(document.createTextNode('GitHub commit created. Check production release and live page before sharing: '),Object.assign(document.createElement('a'),{href:r.url,textContent:r.url}));});});

$('articlePreview').addEventListener('click',()=>run($('articlePreview'),async()=>{
  const r=await api({action:'preview',article:article()});
  $('articleFrame').srcdoc=r.html;$('articleDialog').showModal();message('Private preview ready. Nothing published.');
}));
$('closePreview').addEventListener('click',()=>$('articleDialog').close());
$('articleDialog').addEventListener('close',()=>{$('articleFrame').srcdoc='';});
