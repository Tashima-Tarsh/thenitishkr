(() => {
  const article = document.querySelector('[data-reader-copy]');
  const main = document.querySelector('main');
  if (!main) return;
  function emit(event, params={}) {
    if (navigator.webdriver || document.prerendering || location.hostname !== 'thenitishkr.in' ||
        navigator.globalPrivacyControl || navigator.doNotTrack === '1') return;
    try { if (localStorage.getItem('tnk-internal') === '1') return; } catch {}
    if (typeof window.gtag === 'function') window.gtag('event', event, params);
  }
  const openRecord=()=>{
    const row = /^#record-\d+$/.test(location.hash) && document.getElementById(location.hash.slice(1));
    if(row){row.closest('details').open=true;row.scrollIntoView({block:'center'});}
  };
  openRecord();
  window.addEventListener('hashchange',openRecord);
  document.querySelector('#source-index details')?.addEventListener('toggle',e=>{
    if(e.target.open) emit('chronology_expand');
  });
  if(article && navigator.clipboard?.writeText) {
    article.hidden=false;
    article.addEventListener('click',async()=>{
      try {
        await navigator.clipboard.writeText(article.dataset.readerCopy);
        article.textContent='Link copied';
        emit('share_click',{method:'copy'});
      } catch { article.textContent='Copy unavailable'; }
    });
  }
  document.addEventListener('click',event=>{
    const a=event.target.closest('a[href]');
    if(!a) return;
    if(a.dataset.feedLink || a.pathname==='/feed.xml') emit('rss_click',{placement:a.dataset.feedLink || 'link'});
    else if(a.dataset.network || a.matches('[data-share-x],[data-share-linkedin]'))
      emit('share_click',{method:a.dataset.network || (a.hasAttribute('data-share-x')?'x':'linkedin')});
    else if(a.origin===location.origin && a.pathname==='/disha/') emit('disha_visit');
    else if(a.closest('.reader-lead')) emit('lead_click');
    else if(a.closest('#source-index') || a.pathname.endsWith('.pdf') ||
      a.pathname.startsWith('/intelligence/') || (a.closest('.archive-body') && a.origin!==location.origin))
      emit('evidence_open',{placement:a.closest('#source-index')?'chronology':'body'});
  });
  if(!article) return;
  const end=document.querySelector('.archive-body') || article.closest('article') || main;
  const seen=new Set();
  function once(name){if(!seen.has(name)){seen.add(name);emit(name);}}
  function depth(){
    if(document.hidden || !window.scrollY) return;
    const rect=end.getBoundingClientRect();
    const part=(innerHeight-rect.top)/rect.height;
    if(part>=.5) once('scroll_50');
    if(part>=.9) once('scroll_90');
  }
  window.addEventListener('scroll',depth,{passive:true});
  let last=performance.now(), active=0;
  const timer=setInterval(()=>{
    const now=performance.now();
    if(!document.hidden && document.hasFocus()) active+=Math.min(now-last,1000);
    last=now;
    if(active>=30000) once('article_read_30s');
    if(active>=120000){once('article_read_120s');clearInterval(timer);}
  },1000);
})();
