// Explicit, narrowly scoped citation URL repair. The editorial source and its
// integrity fingerprint remain immutable; only the published anchor changes.
import fs from 'node:fs';
import path from 'node:path';

const corrections = [{
  route: '/news/indias-digital-arrest-root-cause-what-the-modi-government-has-still-not-answered-as-of-31-december-2026/',
  from: 'https://www.ftc.gov/news-events/news/press-releases/2016/06/mobile-advertising-network-inmobi-settles-ftc-charges-it-tracked-hundreds-millions-consumers-locations',
  to: 'https://www.ftc.gov/news-events/news/press-releases/2016/06/mobile-advertising-network-inmobi-settles-ftc-charges-it-tracked-hundreds-millions-consumers',
}, {
  route: '/news/the-silent-citizen-price-tag-patronage/',
  from: 'https://www.rbi.org.in/commonman/Upload/English/PressRelease/PDFs/PR223316022018.PDF#page=1',
  to: 'https://www.rbi.org.in/commonman/English/scripts/PressReleases.aspx?Id=2604',
}];

function replaceAnchor(html, correction) {
  let matches=0;
  const updated=html.replace(/<a\b[^>]*>/gi, tag => tag.replace(/(\shref\s*=\s*)(["'])(.*?)\2/i, (attribute,prefix,quote,url)=>{
    if(url!==correction.from) return attribute;
    matches++;
    return prefix+quote+correction.to+quote;
  }));
  if(matches!==1) throw Error('Expected exactly one original anchor for citation correction in '+correction.route+'; found '+matches);
  return updated;
}

export function correctSourceLinks(route,html) {
  return corrections.filter(c=>c.route===route).reduce(replaceAnchor,html);
}

export function applySourceLinkCorrections(output) {
  for(const route of new Set(corrections.map(c=>c.route))) {
    const file=path.join(output,route.slice(1),'index.html');
    const html=fs.readFileSync(file,'utf8');
    fs.writeFileSync(file,correctSourceLinks(route,html));
  }
}

export async function verifyPublishedCorrections(origin='https://thenitishkr.in') {
  for(const correction of corrections) {
    const response=await fetch(new URL(correction.route,origin),{signal:AbortSignal.timeout(15000)});
    if(!response.ok) throw Error('Citation page HTTP '+response.status+': '+correction.route);
    const html=await response.text();
    const links=[...html.matchAll(/<a\b[^>]*?\shref\s*=\s*(["'])(.*?)\1/gi)].map(m=>m[2]);
    if(!links.includes(correction.to)||links.includes(correction.from)) throw Error('Published citation repair missing: '+correction.route);
    console.log('Verified published citation: '+correction.to);
  }
}
