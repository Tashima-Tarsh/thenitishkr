// Source-only protection: no parsing or normalization can hide a changed word.
import fs from 'node:fs';
import path from 'node:path';
import {createHash} from 'node:crypto';
import {execFileSync} from 'node:child_process';
import {fileURLToPath} from 'node:url';

const args=process.argv.slice(2);
const rootArg=args.indexOf('--root');
const baseArg=args.indexOf('--base');
const root=rootArg<0?fileURLToPath(new URL('../',import.meta.url)):path.resolve(args[rootArg+1]||'');
const manifestName='scripts/article-integrity.json';
const manifestPath=path.join(root,manifestName);
const append=args.includes('--append-new');
const sha=b=>createHash('sha256').update(b).digest('hex');
function protectedPath(name){
 return /^site\/news\/.+\/index\.html$/.test(name) ||
 /^site\/intelligence\/(?!documents\/index\.html$).+\/index\.html$/.test(name) ||
 /^site\/(?:article-12|disha|digital-arrest-data-harm|digital-constitutional-personhood)(?:\/.+)?\/index\.html$/.test(name) ||
 name==='site/statement/index.html';
}
function walk(dir){
 return fs.readdirSync(path.join(root,dir),{withFileTypes:true}).flatMap(entry=>{
  const name=dir+'/'+entry.name;
  return entry.isDirectory()?walk(name):entry.isFile()?[name]:[];
 });
}
function readLock(value){
 const lock=JSON.parse(value);
 if(lock.version!==1||!lock.files||Array.isArray(lock.files)||typeof lock.files!=='object')throw Error('Invalid article lock manifest');
 for(const [file,hash] of Object.entries(lock.files)){
  if(!protectedPath(file)||!/^[a-f0-9]{64}$/.test(hash)||file.split('/').includes('..'))throw Error('Invalid locked path or hash: '+file);
 }
 return lock.files;
}
function git(args){
 return execFileSync('git',args,{cwd:root,stdio:['ignore','pipe','ignore'],maxBuffer:64*1024*1024});
}
try{
 const files=readLock(fs.readFileSync(manifestPath,'utf8'));
 const sources=walk('site').filter(protectedPath).sort();
 const current=new Map(sources.map(f=>[f,sha(fs.readFileSync(path.join(root,f)))]));
 let errors=[];
 for(const [f,h] of Object.entries(files)){
  if(current.get(f)!==h)errors.push('Protected article changed or deleted: '+f);
 }
 if(baseArg>=0){
  const base=args[baseArg+1]||'';
  if(!/^[a-f0-9]{40}$/.test(base))throw Error('Invalid Git baseline SHA');
  git(['rev-parse','--verify',base+'^{commit}']);
  const names=git(['ls-tree','-r','--name-only','-z',base]).toString().split('\0').filter(Boolean);
  const baseline=names.includes(manifestName)?readLock(git(['show',base+':'+manifestName]).toString()):
    Object.fromEntries(names.filter(protectedPath).map(f=>[f,sha(git(['show',base+':'+f]))]));
  for(const [f,h] of Object.entries(baseline)){
   if(files[f]!==h||current.get(f)!==h)errors.push('Git baseline article changed, deleted, or re-baselined: '+f);
  }
 }
 const missing=sources.filter(f=>!Object.hasOwn(files,f));
 if(!append)for(const f of missing)errors.push('New article has not been registered: '+f);
 if(errors.length)throw Error(errors.join('\n'));
 if(append&&missing.length){
  const next={...files,...Object.fromEntries(missing.map(f=>[f,current.get(f)]))};
  fs.writeFileSync(manifestPath,JSON.stringify({version:1,files:Object.fromEntries(Object.entries(next).sort(([a],[b])=>a.localeCompare(b)))},null,2)+'\n');
  console.log('Registered '+missing.length+' new article source(s), existing fingerprints unchanged.');
 }
 if(!sources.length)throw Error('No protected article sources found');
 console.log('Article integrity verified: '+sources.length+' exact source files.');
}catch(e){console.error(e.message);process.exitCode=1;}
