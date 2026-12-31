import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { spawn } from 'node:child_process';
import { createServer } from 'node:http';
import { fileURLToPath } from 'node:url';

const script = fileURLToPath(new URL('./check-external-links.mjs', import.meta.url));
const route = '/news/indias-digital-arrest-root-cause-what-the-modi-government-has-still-not-answered-as-of-31-december-2026/';
const old = 'https://www.ftc.gov/news-events/news/press-releases/2016/06/mobile-advertising-network-inmobi-settles-ftc-charges-it-tracked-hundreds-millions-consumers-locations';
const replacement = 'https://www.ftc.gov/news-events/news/press-releases/2016/06/mobile-advertising-network-inmobi-settles-ftc-charges-it-tracked-hundreds-millions-consumers';
const html = '<article><a href="'+old+'">Original text</a><p>'+old+'</p></article>';

test('only the exact corrected anchor on the investigation changes; source text and other routes stay intact', async () => {
  const { correctSourceLinks } = await import('./source-link-corrections.mjs');
  assert.equal(correctSourceLinks(route,html),'<article><a href="'+replacement+'">Original text</a><p>'+old+'</p></article>');
  assert.equal(correctSourceLinks('/news/unrelated/',html),html);
  assert.throws(()=>correctSourceLinks(route,html.replace('href=','data-href=')),/expected exactly one/i);
  assert.throws(()=>correctSourceLinks(route,html+html),/expected exactly one/i);
});

test('monitor exposes every inaccessible URL, retries temporary errors, and still fails on true 404', async t => {
  let retryAttempts=0;
  const server=createServer((req,res)=>{
    const status=req.url==='/missing'?404:req.url==='/forbidden'?403:req.url==='/outage'?503:req.url==='/retry'&&++retryAttempts===1?503:200;
    res.writeHead(status);res.end('result');
  });
  await new Promise(resolve=>server.listen(0,'127.0.0.1',resolve));
  t.after(()=>server.close());
  const origin='http://127.0.0.1:'+server.address().port;
  const root=fs.mkdtempSync(path.join(os.tmpdir(),'external-links-'));
  t.after(()=>fs.rmSync(root,{recursive:true,force:true}));
  function page(name,urls){
    const dir=path.join(root,'site/news',name);fs.mkdirSync(dir,{recursive:true});
    fs.writeFileSync(path.join(dir,'index.html'),urls.map(u=>'<a href="'+origin+u+'">Source</a>').join(''));
  }
  page('a',['/ok','/missing','/forbidden','/outage','/retry']);
  page('b',['/forbidden']);
  const child=spawn(process.execPath,[script],{cwd:root,stdio:['ignore','pipe','pipe']});
  let out='';child.stdout.on('data',v=>out+=v);child.stderr.on('data',v=>out+=v);
  const code=await new Promise(resolve=>child.on('close',resolve));
  assert.equal(code,1,out);
  assert.match(out,/BROKEN 404.*\/missing/);
  assert.match(out,/UNVERIFIED 403.*\/forbidden.*\/news\/a\/.*\/news\/b\//);
  assert.match(out,/UNVERIFIED 503.*\/outage/);
  assert.match(out,/2 responded normally; 2 unverified; 1 confirmed broken/);
  assert.equal(retryAttempts,2);
});
