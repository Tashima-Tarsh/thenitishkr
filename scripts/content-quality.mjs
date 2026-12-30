import fs from 'node:fs';
import path from 'node:path';
const root=process.argv[2]||'dist';
const sitemap=fs.readFileSync(path.join(root,'sitemap.xml'),'utf8');
const urls=[...sitemap.matchAll(/<loc>(https:\/\/thenitishkr\.in\/[^<]*)<\/loc>/g)].map(x=>x[1]).filter(x=>!new URL(x).pathname.endsWith('.pdf'));
const rows=[]; const hard=[];
const newsUrls=new Set(JSON.parse(fs.readFileSync(path.join(root,"api/news.json"),"utf8")).items.map(item=>item.url));
const strip=s=>String(s||'').replace(/<[^>]*>/g,' ').replace(/&(?:amp|quot|apos|nbsp|#\d+);/g,' ').replace(/\s+/g,' ').trim();
const words=s=>strip(s).split(/\s+/).filter(Boolean).length;
for(const url of urls){
 const pathname=new URL(url).pathname;
 const file=path.join(root,pathname.replace(/^\//,''),'index.html');
 if(!fs.existsSync(file)) {hard.push(url+': canonical HTML missing');continue;}
 const html=fs.readFileSync(file,'utf8');
 const body=html.match(/<main\b[^>]*>([\s\S]*?)<\/main>/i)?.[1]||html;
 const content=body.replace(/<(script|style|nav|aside)\b[^>]*>[\s\S]*?<\/\1>/gi,' ');
 const title=strip(html.match(/<title>([\s\S]*?)<\/title>/i)?.[1]);
 const description=strip(html.match(/<meta\b[^>]*name=["']description["'][^>]*content=["']([^"']*)/i)?.[1]);
 const h1s=[...html.matchAll(/<h1\b[^>]*>([\s\S]*?)<\/h1>/gi)].map(x=>strip(x[1]));
 const h2s=[...content.matchAll(/<h2\b[^>]*>/gi)].length;
 const refs=[...content.matchAll(/<a\b[^>]*href=["']([^"']+)/gi)].map(x=>x[1]);
 const internal=new Set(refs.filter(x=>x.startsWith('/')&&!x.startsWith('//')||x.startsWith('https://thenitishkr.in/')));
 const external=new Set(refs.filter(x=>/^https?:\/\//.test(x)&&!x.startsWith('https://thenitishkr.in/')&&!/https?:\/\/(?:www\.)?(?:x\.com|twitter\.com|facebook\.com|linkedin\.com|instagram\.com|thenitishkr\.substack\.com)\b/i.test(x)));
 const w=words(content);const paras=[...content.matchAll(/<p\b[^>]*>([\s\S]*?)<\/p>/gi)].map(x=>words(x[1]));
 const article=newsUrls.has(url);
 const summary=/class=["'][^"']*(?:dispatch-summary|quick-answer|takeaways|summary)[^"']*["']|<h2[^>]*>\s*Executive Summary/i.test(body);
 const checks={title:!!title&&title.length<=60,description:!!description&&description.length<=160,h1:h1s.length===1,h2:h2s>=2,internalLinks:internal.size>=2,externalCitationCandidates:external.size>=Math.ceil(w/500),summary,paragraphPacing:!paras.some(n=>n>110),depth:w>=800,anchorNavigation:/class=["'][^"']*article-contents/.test(body)||/<a[^>]*href=["']#[^"']+/.test(body)};
 if(!checks.title||!checks.description||!checks.h1)hard.push(url+': invalid required metadata or H1');
 if(/substackcdn\.com\/|substack-post-media\.s3\.amazonaws\.com\//i.test(html))hard.push(url+': externally hosted legacy media');
 rows.push({url,article,title,description,h1:h1s[0],words:w,internalLinks:internal.size,externalCitationCandidates:external.size,headingCount:h2s,checks});
}
fs.mkdirSync('audit/generated',{recursive:true});
fs.writeFileSync('audit/generated/content-quality.json',JSON.stringify({method:'Mechanical editorial review, not search ranking or claim verification. Citation counts are candidates; brief/opinion content may need different depth. No arbitrary padding.',rows,hard},null,2)+'\n');
console.log(`Content review: ${rows.length} canonical HTML pages; ${rows.filter(r=>r.article).length} news articles; ${hard.length} structural errors; advisory report audit/generated/content-quality.json`);
if(hard.length){console.error(hard.join('\n'));process.exitCode=1;}
