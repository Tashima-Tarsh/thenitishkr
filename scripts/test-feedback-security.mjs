import { test } from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
import { onRequest } from "../functions/api/feedback.js";
import { onRequest as route } from "../functions/[[path]].js";
const origin = "https://thenitishkr.in";
function request(overrides = {}, headers = {}) {
  return new Request(origin + "/api/feedback", { method:"POST", headers:{"Content-Type":"application/json",Origin:origin,...headers}, body:JSON.stringify({page:origin+"/?private=discard#secret",type:"other",feedback:"An example correction.",...overrides}) });
}
test("feedback cannot acknowledge a report without persistent storage",async()=>{
  const r=await onRequest({request:request(),env:{}});
  assert.equal(r.status,503);
  assert.notEqual((await r.json()).success,true);
});
test("feedback rejects external URLs and missing origins",async()=>{
  const env={FEEDBACK_KV:{put:async()=>assert.fail("must not store invalid feedback")}};
  assert.equal((await onRequest({request:request({page:"https://example.org/" }),env})).status,400);
  const req=request(); req.headers.delete("Origin");
  assert.equal((await onRequest({request:req,env})).status,403);
});
test("successful feedback omits tracking identifiers and query/hash; expires stored data",async()=>{
  let stored;
  const env={FEEDBACK_KV:{put:async(key,value,options)=>{stored={key,value:JSON.parse(value),options}}}};
  const r=await onRequest({request:request({},{"CF-Connecting-IP":"192.0.2.1","User-Agent":"test"}),env});
  assert.equal(r.status,201);
  assert.equal(stored.value.page,origin+"/");
  assert.ok(!("ip_hash" in stored.value));
  assert.ok(!("user_agent" in stored.value));
  assert.ok(stored.options.expirationTtl>0);
});
test("no-JavaScript feedback safely submits by POST, never GET",()=>{
  const page=fs.readFileSync("site/index.html","utf8");
  const form=page.match(/<form\b[^>]*id="feedback-form"[^>]*>/)?.[0];
  assert.match(form,/method="post"/i);assert.match(form,/action="\/api\/feedback"/i);
});
test("canonical host redirect cannot redirect to a different authority",async()=>{
  const r=await route({request:new Request("https://www.thenitishkr.in//example.org/path?x=1")});
  assert.equal(new URL(r.headers.get("Location")).hostname,"thenitishkr.in");
});
test("native form POST persists a valid report without JavaScript",async()=>{
  let report;
  const env={FEEDBACK_KV:{put:async(_key,value)=>{report=JSON.parse(value)}}};
  const req=new Request(origin+"/api/feedback",{method:"POST",headers:{Origin:origin},body:new URLSearchParams({page:"/",feedback:"A real correction to review.",type:"other"})});
  const r=await onRequest({request:req,env});
  assert.equal(r.status,201);
  assert.equal(report.page,origin+"/");
  assert.equal(report.content,"A real correction to review.");
});
test("rate-limited clients do not create reports",async()=>{
  const env={FEEDBACK_KV:{put:async()=>assert.fail("rate-limited write")},FEEDBACK_RATE_LIMITER:{limit:async()=>({success:false})}};
  assert.equal((await onRequest({request:request({},{"CF-Connecting-IP":"192.0.2.1"}),env})).status,429);
});
test("failed KV writes cannot return a receipt",async()=>{
  const env={FEEDBACK_KV:{put:async()=>{throw new Error("test backend unavailable")}}};
  const r=await onRequest({request:request(),env});
  assert.equal(r.status,503);
  assert.notEqual((await r.json()).success,true);
});
test("known canonical redirect preserves its trusted fragment",async()=>{
  const r=await route({request:new Request("https://www.thenitishkr.in/connect.html")});
  assert.equal(r.headers.get("Location"),origin+"/about/#contact");
});
