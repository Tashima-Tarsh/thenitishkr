import test from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { execFileSync } from "node:child_process";
import { fileURLToPath } from "node:url";
const script = fileURLToPath(new URL("./apply-translations.mjs",import.meta.url));
test("reviewed translations produce reciprocal self-referencing hreflang",()=>{
  const root=fs.mkdtempSync(path.join(os.tmpdir(),"translations-"));
  try {
    const pages=[{lang:"en-IN",url:"https://thenitishkr.in/example/"},{lang:"hi-IN",url:"https://thenitishkr.in/hi/example/"}];
    fs.mkdirSync(path.join(root,"scripts"));
    const config=path.join(root,"scripts/translation-groups.json");
    const write=(reviewed)=>fs.writeFileSync(config,JSON.stringify({groups:[{reviewed,pages}]}));
    for(const {lang,url} of pages){
      const dir=path.join(root,new URL(url).pathname.slice(1));
      fs.mkdirSync(dir,{recursive:true});
      fs.writeFileSync(path.join(dir,"index.html"),'<html lang="'+lang+'"><head><link rel="canonical" href="'+url+'"></head><body></body></html>');
    }
    write(false);
    assert.throws(()=>execFileSync(process.execPath,[script],{cwd:root,stdio:"pipe"}));
    write(true);
    execFileSync(process.execPath,[script],{cwd:root,stdio:"pipe"});
    execFileSync(process.execPath,[script],{cwd:root,stdio:"pipe"});
    for(const {url} of pages){
      const html=fs.readFileSync(path.join(root,new URL(url).pathname.slice(1),"index.html"),"utf8");
      assert.equal((html.match(/hreflang=/g)||[]).length,2);
      for(const p of pages)assert.ok(html.includes('hreflang="'+p.lang+'" href="'+p.url+'"'));
    }
  } finally {fs.rmSync(root,{recursive:true,force:true});}
});
