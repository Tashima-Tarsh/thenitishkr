import test from 'node:test';
import assert from 'node:assert/strict';
import vm from 'node:vm';
import fs from 'node:fs';
import { analyticsScript, normalizeAnalytics, measurement } from './analytics-release.mjs';

function simulate({ hostname='thenitishkr.in', navigator={}, internal=false, idle=true }={}) {
  const scripts=[], events={}, idleQueue=[], timers=[];
  const document = { readyState:'loading', head:{appendChild: s=>scripts.push(s)},
    querySelector:()=>scripts[0], createElement:()=>({setAttribute(k,v){this[k]=v;}}) };
  const window = {addEventListener:(name,fn)=>events[name]=fn, setTimeout:fn=>timers.push(fn)};
  if (idle) window.requestIdleCallback=fn=>idleQueue.push(fn);
  const context={window, document, navigator, location:{hostname},
    localStorage:{getItem:()=>internal?'1':null}};
  vm.runInNewContext(analyticsScript.replace(/^<script>|<\/script>$/g,''),context);
  return {window, scripts, events, idleQueue, timers, document};
}
test('GA4 retains queued page and custom events and loads once after load and idle',()=>{
  const s=simulate();
  assert.equal(s.scripts.length,0);
  assert.equal(s.idleQueue.length,0);
  assert.equal(s.window.dataLayer.length,4);
  s.window.gtag('event','rss_click');
  assert.equal(s.window.dataLayer.length,5);
  assert.deepEqual(Array.from(s.window.dataLayer[3]).slice(0,2),['config',measurement]);
  s.events.load();
  assert.equal(s.scripts.length,0);
  s.idleQueue[0](); s.idleQueue[0]();
  assert.equal(s.scripts.length,1);
  assert.equal(s.scripts[0].src,'https://www.googletagmanager.com/gtag/js?id='+measurement);
});
test('existing opt-outs never initiate third-party requests nor register GA events',()=>{
  for(const opts of [{hostname:'localhost'},{hostname:'thenitishkr-static.pages.dev'},{navigator:{webdriver:true}},{navigator:{globalPrivacyControl:true}},{navigator:{doNotTrack:'1'}},{internal:true}]){
    const s=simulate(opts);
    assert.equal(s.scripts.length,0);
    assert.equal(s.window.gtag,undefined);
    assert.equal(s.events.load,undefined);
    assert.equal(s.window['ga-disable-'+measurement],true);
  }
});
test('fallback schedules after load and a late opt-out prevents loading',()=>{
  const s=simulate({idle:false});
  s.events.load();
  assert.equal(s.scripts.length,0);
  assert.equal(s.timers.length,1);
  s.window['ga-disable-'+measurement]=true;
  s.timers[0]();
  assert.equal(s.scripts.length,0);
});
test('all instrumented generated pages use one normalised loader and no eager tag',()=>{
  let count=0;
  for(const file of fs.readdirSync('dist',{recursive:true}).filter(f=>f.endsWith('.html'))){
    const html=fs.readFileSync('dist/'+file,'utf8');
    if(!html.includes(measurement)) continue;
    count++;
    assert.doesNotMatch(html,/<script\b[^>]*src=["']https:\/\/www\.googletagmanager\.com\/gtag\/js/i,file);
    assert.equal((html.match(/data-analytics-loader="ga4"/g)||[]).length,1,file);
    assert.ok(html.includes(analyticsScript),file);
  }
  assert.ok(count>=104, String(count));
});
test('normalisation changes only the existing configuration and duplicate network tag',()=>{
  const body='<article><p>Original reporting preserved.</p></article>';
  const orig='<script async src="https://www.googletagmanager.com/gtag/js?id='+measurement+'"></script><script>gtag("config","'+measurement+'")</script>'+body;
  assert.equal(normalizeAnalytics(orig),analyticsScript+body);
  assert.equal(normalizeAnalytics(body),body);
});
