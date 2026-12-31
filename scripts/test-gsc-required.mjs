import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import {spawnSync} from 'node:child_process';
import {fileURLToPath} from 'node:url';

test('required authenticated Search Console verification cannot report a successful unauthenticated check',t=>{
 const dir=fs.mkdtempSync(path.join(os.tmpdir(),'gsc-required-'));
 t.after(()=>fs.rmSync(dir,{recursive:true,force:true}));
 const env={...process.env,GSC_ACCESS_TOKEN:'',GOOGLE_SERVICE_ACCOUNT_JSON:'',GSC_SITE_URL:'https://thenitishkr.in/'};
 const script=fileURLToPath(new URL('./search-console.mjs',import.meta.url));
 const run=spawnSync(process.execPath,[script,'--require-auth'],{cwd:dir,env,encoding:'utf8'});
 assert.equal(run.status,2,run.stdout+run.stderr);
 const report=JSON.parse(fs.readFileSync(path.join(dir,'.build/search-console-report.json'),'utf8'));
 assert.equal(report.state,'UNCONFIGURED');
});
