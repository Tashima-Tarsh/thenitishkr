import fs from 'node:fs';
import {createHash} from 'node:crypto';
import {setTimeout as sleep} from 'node:timers/promises';
const manifest=JSON.parse(fs.readFileSync('scripts/native-archive-media.json','utf8'));
const images=[...new Map(manifest.images.map(x=>[x.local,x])).values()];
let cursor=0;const failures=[];
await Promise.all(Array.from({length:4},async()=>{
 while(cursor<images.length){
  const item=images[cursor++];
  let reason='';
  for(let attempt=1;attempt<=3;attempt++){
   try {
    const res=await fetch(item.local,{redirect:'error',signal:AbortSignal.timeout(25000)});
    const bytes=Buffer.from(await res.arrayBuffer());
    const type=res.headers.get('content-type')||'';
    const sha=createHash('sha256').update(bytes).digest('hex');
    if(!res.ok||!/^image\//i.test(type)||sha!==item.sha256){
     throw new Error('HTTP '+res.status+'; type='+type+'; size='+bytes.length+'; SHA-256='+sha+'; expected='+item.sha256);
    }
    reason='';
    break;
   }catch(e){
    reason=e.message;
    if(attempt<3){
     console.warn(item.local+' attempt '+attempt+': '+reason+'; retrying');
     await sleep(attempt*2000);
    }
   }
  }
  if(reason)failures.push(item.local+' '+reason);
 }
}));
if(failures.length){console.error(failures.join('\n'));process.exitCode=1;}
else console.log('Verified all '+images.length+' first-party archived display image bytes against committed SHA-256.');
