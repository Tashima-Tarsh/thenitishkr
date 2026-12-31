import fs from 'node:fs';
import path from 'node:path';
import {createHash} from 'node:crypto';
import {SOURCE_PDF} from '../lib/source-pdf.mjs';

const blob='https://github.com/Tashima-Tarsh/thenitishkr/blob/main'+SOURCE_PDF.route;
const raw=blob.replace('/blob/','/raw/');
const canonical='https://thenitishkr.in'+SOURCE_PDF.route;
export function rewriteSourcePdf(html) {
  let readers=0,downloads=0;
  const result=html.replace(/<a\b[^>]*>/gi,tag=>tag.replace(/(\shref\s*=\s*)(["'])(.*?)\2/i,(attribute,prefix,quote,url)=>{
    if(url===blob){readers++;return prefix+quote+canonical+quote;}
    if(url===raw){downloads++;return prefix+quote+canonical+'?download=1'+quote;}
    return attribute;
  }));
  if(readers!==4||downloads!==1) throw Error('Expected 4 original PDF reader links and 1 download link; found '+readers+' and '+downloads);
  return result;
}

export function stageSourcePdf(root,output) {
  const bytes=fs.readFileSync(path.join(root,SOURCE_PDF.route.slice(1)));
  const blobHash=createHash('sha1').update('blob '+bytes.length+'\0').update(bytes).digest('hex');
  if(bytes.length!==SOURCE_PDF.size||blobHash!==SOURCE_PDF.gitBlob||bytes.subarray(0,5).toString()!=='%PDF-')
    throw Error('Primary source PDF bytes differ from pinned repository blob');
  const dir=path.join(output,SOURCE_PDF.assetPrefix.slice(1));
  fs.mkdirSync(dir,{recursive:true});
  for(let offset=0,index=0;offset<bytes.length;offset+=SOURCE_PDF.chunkSize,index++){
    fs.writeFileSync(path.join(dir,'part-'+index+'.bin'),bytes.subarray(offset,offset+SOURCE_PDF.chunkSize));
  }
  const article=path.join(output,SOURCE_PDF.article.slice(1),'index.html');
  fs.writeFileSync(article,rewriteSourcePdf(fs.readFileSync(article,'utf8')));
  console.log('Staged '+bytes.length+' original PDF bytes in '+Math.ceil(bytes.length/SOURCE_PDF.chunkSize)+' immutable parts; verified Git blob '+blobHash);
}
