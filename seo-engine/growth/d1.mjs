import fs from 'node:fs';
import {fileURLToPath} from 'node:url';
import path from 'node:path';
const ROOT='https://api.cloudflare.com/client/v4';
export const DB_NAME='thenitishkr-growth-private';
const idPattern=/^[a-f0-9]{32}$/i,uuidPattern=/^[a-f0-9-]{36}$/i;
export class D1 {
 constructor(env=process.env,fetcher=fetch) {
  this.account=env.CLOUDFLARE_ACCOUNT_ID;this.token=env.SEO_CLOUDFLARE_API_TOKEN||env.CLOUDFLARE_API_TOKEN;
  if(!idPattern.test(this.account||'')||!this.token)throw Error('Cloudflare account ID or scoped backend API token unconfigured');
  this.fetcher=fetcher;this.id=null;
 }
 async api(route,method='GET',body) {
  const r=await this.fetcher(ROOT+'/accounts/'+this.account+route,{method,redirect:'error',headers:{Authorization:'Bearer '+this.token,'Content-Type':'application/json'},body:body===undefined?undefined:JSON.stringify(body),signal:AbortSignal.timeout(25000)});
  const data=await r.json().catch(()=>null);
  if(!r.ok||!data?.success)throw Error('Cloudflare D1 '+method+' failed HTTP '+r.status+' (check scoped D1 permissions; no data logged)');
  return data;
 }
 async connect({provision=false}={}) {
  // Exact name match. Never delete, recreate, or mutate unrelated databases.
  const data=await this.api('/d1/database?name='+encodeURIComponent(DB_NAME)+'&per_page=100');
  let db=(data.result||[]).find(d=>d.name===DB_NAME);
  if(!db&&provision)db=(await this.api('/d1/database','POST',{name:DB_NAME,primary_location_hint:'apac'})).result;
  if(!db||!uuidPattern.test(db.uuid||db.id||''))throw Error('Private growth D1 database missing or inaccessible; provision via approved workflow');
  this.id=db.uuid||db.id;return this.id;
 }
 async query(sql,params=[]) {
  if(!this.id||params.length>100)throw Error('Invalid D1 query configuration');
  const data=await this.api('/d1/database/'+this.id+'/query','POST',{sql,params});
  if(!Array.isArray(data.result)||data.result.some(r=>r.success===false))throw Error('Cloudflare D1 query did not complete');
  return data.result.flatMap(r=>r.results||[]);
 }
 async mutate(statements) {for(const item of statements)await this.query(item.sql,item.params);}
 async migrate() {
  const schema=fs.readFileSync(fileURLToPath(new URL('./schema.sql',import.meta.url)),'utf8');
  for(const stmt of schema.split(';').map(s=>s.trim()).filter(Boolean))await this.query(stmt);
 }
}
export function wranglerConfig(id) {
 if(!uuidPattern.test(id))throw Error('Invalid D1 database ID');
 return {name:'thenitishkr-growth-private',main:'../seo-engine/growth/worker.mjs',compatibility_date:'2026-12-31',workers_dev:false,preview_urls:false,routes:[],triggers:{crons:['*/15 * * * *']},d1_databases:[{binding:'SEO_DB',database_name:DB_NAME,database_id:id}]};
}
export async function provision() {
 const db=new D1();const id=await db.connect({provision:true});await db.migrate();
 fs.mkdirSync('.build',{recursive:true});
 fs.writeFileSync('.build/growth-wrangler.json',JSON.stringify(wranglerConfig(id),null,2));
 console.log('Private D1 schema verified; scheduled-only Worker configuration prepared.');
}
if(process.argv[1]&&path.resolve(process.argv[1])===fileURLToPath(import.meta.url))provision().catch(e=>{console.error(e.message);process.exitCode=1;});
