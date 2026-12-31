import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import {createHash} from 'node:crypto';

test('generated HTML uses content-addressed local stylesheet paths with identical bytes',()=>{
  const pages=fs.readdirSync('dist',{recursive:true}).filter(f=>f.endsWith('.html'));
  let count=0;
  for(const page of pages){
    const html=fs.readFileSync('dist/'+page,'utf8');
    for(const [,href] of html.matchAll(/<link\b[^>]*\bhref=["'](\/(?:styles|news)\/[a-zA-Z0-9_.-]+\.css(?:\?[^"']*)?)["']/gi)){
      const match=href.match(/^\/(styles|news)\/([a-zA-Z0-9_.-]+)\.([a-f0-9]{16})\.css$/);
      assert.ok(match,page+': '+href+' has no byte-derived path');
      const original=fs.readFileSync('site/'+match[1]+'/'+match[2]+'.css');
      const delivered=fs.readFileSync('dist'+href);
      assert.equal(match[3],createHash('sha256').update(original).digest('hex').slice(0,16));
      assert.deepEqual(delivered,original);
      count++;
    }
  }
  assert.ok(count>100,'Inspect every generated HTML page with local CSS');
});
