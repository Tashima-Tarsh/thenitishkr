import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';

const rgb = hex => hex.match(/[a-f0-9]{2}/gi).map(x=>parseInt(x,16)/255).map(x=>x<=.04045?x/12.92:((x+.055)/1.055)**2.4);
const luminance=hex=>rgb(hex).reduce((sum,c,i)=>sum+c*[.2126,.7152,.0722][i],0);
const contrast=(a,b)=>{const x=luminance(a),y=luminance(b);return (Math.max(x,y)+.05)/(Math.min(x,y)+.05);};
const colorFor=(css,selector)=> {
  const raw=css.split(selector+' {')[1]?.split('}')[0];
  assert.ok(raw,'Missing article-scoped contrast rule: '+selector);
  const value=raw.match(/(?:^|\s)color:\s*(#[0-9a-f]{6})/i)?.[1];
  assert.ok(value,'Missing explicit foreground: '+selector);
  return value;
};

test('PIL tally heading and generated hero links maintain high contrast without altering article source',()=>{
  const chrome=fs.readFileSync('site/styles/chrome.css','utf8');
  const readers=fs.readFileSync('site/styles/readers.css','utf8');
  const heading=colorFor(chrome,'body.pil-article-page main .pil-rail .pil-rail-card--accent h3');
  const link=colorFor(readers,'body.pil-article-page .pil-hero .reader-line a');
  assert.ok(contrast(heading,'#181544')>=4.5);
  for(const bg of ['#181544','#1d1852','#100e2e']) assert.ok(contrast(link,bg)>=4.5);
});
