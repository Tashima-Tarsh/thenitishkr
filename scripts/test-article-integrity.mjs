import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import {spawnSync,execFileSync} from 'node:child_process';
import {createHash} from 'node:crypto';
import {fileURLToPath} from 'node:url';

const tool=fileURLToPath(new URL('./verify-article-integrity.mjs',import.meta.url));
const article='site/news/a-report/index.html', other='site/intelligence/a-case/index.html';
const content='<article><h1>Author words</h1><p>Original reporting.</p></article>\n';
const sha=s=>createHash('sha256').update(s).digest('hex');
function fixture(t) {
 const root=fs.mkdtempSync(path.join(os.tmpdir(),'article-lock-'));
 t.after(()=>fs.rmSync(root,{recursive:true,force:true}));
 const put=(name,body)=>{const f=path.join(root,name);fs.mkdirSync(path.dirname(f),{recursive:true});fs.writeFileSync(f,body);};
 const manifest=(entries)=>put('scripts/article-integrity.json',JSON.stringify({version:1,files:entries}));
 put(article,content);put(other,content);put('site/news/index.html','navigation');manifest({[article]:sha(content),[other]:sha(content)});
 const run=(...args)=>spawnSync(process.execPath,[tool,'--root',root,...args],{encoding:'utf8'});
 return {root,put,manifest,run};
}
test('an exact protected source passes; editing a navigation hub does not break lock',t=>{
 const f=fixture(t);f.put('site/news/index.html','new listing');
 const r=f.run();assert.equal(r.status,0,r.stderr);
});
test('word changes, deleted pages and unregistered new articles fail closed',t=>{
 const f=fixture(t);f.put(article,content.replace('Original','Changed'));
 let r=f.run();assert.equal(r.status,1);assert.match(r.stderr,/a-report/);
 f.put(article,content);fs.unlinkSync(path.join(f.root,other));
 r=f.run();assert.equal(r.status,1);assert.match(r.stderr,/a-case/);
 f.put(other,content);f.put('site/news/new-entry/index.html',content);
 r=f.run();assert.equal(r.status,1);assert.match(r.stderr,/new-entry/);
});
test('append-new records only new sources and refuses existing content edits',t=>{
 const f=fixture(t);const next='site/news/new-entry/index.html';f.put(next,content);
 let r=f.run('--append-new');assert.equal(r.status,0,r.stderr);
 let manifest=JSON.parse(fs.readFileSync(path.join(f.root,'scripts/article-integrity.json')));
 assert.equal(manifest.files[next],sha(content));
 assert.equal(manifest.files[article],sha(content));
 assert.equal(f.run().status,0);
 f.put(article,'changed');r=f.run('--append-new');assert.equal(r.status,1);
 assert.equal(JSON.parse(fs.readFileSync(path.join(f.root,'scripts/article-integrity.json'))).files[article],sha(content));
});
test('Git baseline prevents replacing both an existing article and its manifest fingerprint',t=>{
 const f=fixture(t);const git=(...args)=>execFileSync('git',args,{cwd:f.root,encoding:'utf8',stdio:['ignore','pipe','ignore']});
 git('init','-q');git('add','.');git('-c','user.name=Test','-c','user.email=test@example.invalid','commit','-qm','baseline');
 const base=git('rev-parse','HEAD').trim();f.put(article,'different text');
 f.manifest({[article]:sha('different text'),[other]:sha(content)});
 assert.equal(f.run().status,0);const r=f.run('--base',base);assert.equal(r.status,1);assert.match(r.stderr,/baseline.*a-report/i);
});
test('first rollout uses protected bytes from Git when the base has no manifest',t=>{
 const f=fixture(t);const manifestPath=path.join(f.root,'scripts/article-integrity.json');
 const lock=fs.readFileSync(manifestPath,'utf8');fs.unlinkSync(manifestPath);
 const git=(...args)=>execFileSync('git',args,{cwd:f.root,encoding:'utf8',stdio:['ignore','pipe','ignore']});
 git('init','-q');git('add','.');git('-c','user.name=Test','-c','user.email=test@example.invalid','commit','-qm','pre-lock');
 const base=git('rev-parse','HEAD').trim();f.put('scripts/article-integrity.json',lock);
 assert.equal(f.run('--base',base).status,0);
 f.put(article,'modified');f.manifest({[article]:sha('modified'),[other]:sha(content)});
 const r=f.run('--base',base);assert.equal(r.status,1);assert.match(r.stderr,/baseline.*a-report/i);
});
