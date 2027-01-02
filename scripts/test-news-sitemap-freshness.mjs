import {test} from 'node:test';
import assert from 'node:assert/strict';
import {inspectNewsSitemap} from './news-sitemap-freshness.mjs';
const now=Date.parse('2027-01-02T12:00:00Z');
const sitemap=(...dates)=>'<urlset>'+dates.map(d=>'<url><loc>https://thenitishkr.in/news/example/</loc><news:news><news:publication_date>'+d+'</news:publication_date></news:news></url>').join('')+'</urlset>';
test('expired news metadata triggers maintenance, empty or fresh sitemap does not',()=>{
 assert.deepEqual(inspectNewsSitemap(sitemap(),now),{entries:0,expired:0});
 assert.deepEqual(inspectNewsSitemap(sitemap('2026-12-31T12:00:00Z','2026-12-31T11:59:59Z'),now),{entries:2,expired:1});
 assert.throws(()=>inspectNewsSitemap(sitemap('2027-01-03'),now),/future/);
 assert.throws(()=>inspectNewsSitemap('<html>unavailable</html>',now),/Invalid/);
});
