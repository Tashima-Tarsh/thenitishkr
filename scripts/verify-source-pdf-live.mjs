import fs from 'node:fs';
import assert from 'node:assert/strict';
import {createHash} from 'node:crypto';
import {SOURCE_PDF} from '../lib/source-pdf.mjs';

const origin=process.env.SITE_URL||'https://thenitishkr.in';
const url=new URL(SOURCE_PDF.route,origin);
const request=(u,options={})=>fetch(u,{redirect:'manual',signal:AbortSignal.timeout(120000),...options});

// Newly deployed Cloudflare Pages Functions can briefly return 404/5xx while propagating to the edge.
let head;
for (let attempt = 1; attempt <= 8; attempt++) {
  head = await request(url, { method: 'HEAD' });
  if (![404, 502, 503, 504].includes(head.status) || attempt === 8) break;
  await new Promise(resolve => setTimeout(resolve, 5000));
}
assert.equal(head.status,200);
assert.equal(head.headers.get('content-type'),'application/pdf');
assert.match(head.headers.get('content-disposition')||'',/^inline;/i);
// HEAD can omit Content-Length on some CDN protocols; GET must send it.
if(head.headers.has('content-length')) assert.equal(head.headers.get('content-length'),String(SOURCE_PDF.size));
assert.equal(head.headers.get('accept-ranges'),'bytes');

const start=SOURCE_PDF.chunkSize-32, end=start+63;
const range=await request(url,{headers:{range:`bytes=${start}-${end}`}});
assert.equal(range.status,206);
assert.equal(range.headers.get('content-range'),`bytes ${start}-${end}/${SOURCE_PDF.size}`);
const original=fs.readFileSync(SOURCE_PDF.route.slice(1));
assert.deepEqual(Buffer.from(await range.arrayBuffer()),original.subarray(start,end+1));
const download=await request(url.href+'?download=1',{method:'HEAD'});
assert.equal(download.status,200);
assert.match(download.headers.get('content-disposition')||'',/^attachment;/i);

const full=await request(url);
assert.equal(full.status,200);
assert.equal(full.headers.get('content-type'),'application/pdf');
assert.equal(full.headers.get('content-length'),String(SOURCE_PDF.size));
const hash=createHash('sha1').update('blob '+SOURCE_PDF.size+'\0');
let total=0;
for await(const chunk of full.body){hash.update(chunk);total+=chunk.byteLength;}
assert.equal(total,SOURCE_PDF.size);
assert.equal(hash.digest('hex'),SOURCE_PDF.gitBlob);

const article=await request(new URL(SOURCE_PDF.article,origin));
assert.equal(article.status,200);
const html=await article.text();
const links=[...html.matchAll(/<a\b[^>]*?\shref\s*=\s*["']([^"']+)["']/gi)].map(m=>m[1]);
const canonical='https://thenitishkr.in'+SOURCE_PDF.route;
assert.equal(links.filter(link=>link===canonical).length,4);
assert.equal(links.filter(link=>link===canonical+'?download=1').length,1);
assert.ok(!links.some(link=>link.includes('github.com/Tashima-Tarsh/thenitishkr/')&&link.includes('special-investigation-cyber.pdf')));
console.log('Verified direct browser PDF: inline 200, cross-part 206, attachment, all five links, and byte-identical '+total+' bytes (Git blob '+SOURCE_PDF.gitBlob+').');
