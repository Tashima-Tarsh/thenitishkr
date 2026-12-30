import fs from 'node:fs';
import {createHash} from 'node:crypto';
const manifest=JSON.parse(fs.readFileSync('scripts/native-archive-media.json','utf8'));
const images=[...new Map(manifest.images.map(x=>[x.local,x])).values()];
let cursor=0;const failures=[];
await Promise.all(Array.from({length:6},async()=>{
 while(cursor<images.length){
  const item=images[cursor++];
  try {
   const res=await fetch(item.local,{redirect:'error',signal:AbortSignal.timeout(25000)});
   const bytes=Buffer.from(await res.arrayBuffer());
   if(!res.ok||!/^image\//i.test(res.headers.get('content-type')||'')||createHash('sha256').update(bytes).digest('hex')!==item.sha256)failures.push(item.local+' image bytes/status mismatch');
  }catch(e){failures.push(item.local+' '+e.message);}
 }
}));
if(failures.length){console.error(failures.join('\n'));process.exitCode=1;}
else console.log('Verified all '+images.length+' first-party archived display image bytes against committed SHA-256.');
