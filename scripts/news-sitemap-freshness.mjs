import fs from 'node:fs';
import {fileURLToPath} from 'node:url';
import path from 'node:path';

export function inspectNewsSitemap(xml,now=Date.now()){
  if(!/<urlset\b[^>]*>[\s\S]*<\/urlset>/i.test(xml))throw new Error('Invalid news sitemap XML');
  const entries=[...xml.matchAll(/<url>\s*([\s\S]*?)\s*<\/url>/g)];
  let expired=0;
  for(const [_,entry] of entries){
    const dates=[...entry.matchAll(/<news:publication_date>([^<]+)<\/news:publication_date>/g)];
    if(dates.length!==1)throw new Error('Missing or duplicate news publication date');
    const date=Date.parse(dates[0][1]);
    if(!Number.isFinite(date)||date>now)throw new Error('Invalid or future news publication date');
    if(now-date>48*60*60*1000)expired++;
  }
  return {entries:entries.length,expired};
}
if(process.argv[1]&&path.resolve(process.argv[1])===fileURLToPath(import.meta.url)){
  const result=inspectNewsSitemap(fs.readFileSync(process.argv[2],'utf8'));
  console.log('News sitemap entries: '+result.entries+'; expired: '+result.expired);
  if(process.env.GITHUB_OUTPUT)fs.appendFileSync(process.env.GITHUB_OUTPUT,'expired='+result.expired+'\n');
}
