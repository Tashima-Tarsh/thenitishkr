import test from 'node:test';
import assert from 'node:assert/strict';
import {checkHistoricalUrl} from './historical-response.mjs';

const path='/assets/records/intelligence/india-cyber-scam-forensic-report-2017-2026.docx';
const origin='https://thenitishkr.in';

test('temporary stale 404 is retried, but only the expected 410 passes', async () => {
  const calls=[];
  const result=await checkHistoricalUrl({path,status:410},{
    origin, delays:[0,0], wait:async()=>{},
    fetcher:async(url,options)=>{
      calls.push({url,options});
      return new Response(null,{status:calls.length===1?404:410});
    }
  });
  assert.equal(result.ok,true);
  assert.equal(calls.length,2);
  assert.equal(calls[1].options.headers['cache-control'],'no-cache');
});

test('persistent 404 or unexpected redirect destination still fails', async () => {
  const settings={origin,delays:[0,0],wait:async()=>{},fetcher:async()=>new Response(null,{status:404})};
  const gone=await checkHistoricalUrl({path,status:410},settings);
  assert.equal(gone.ok,false);
  assert.match(gone.failure,/expected 410.*got 404/);
  const redirect=await checkHistoricalUrl({path:'/legacy',status:301,target:'/correct/'},{
    ...settings,fetcher:async()=>new Response(null,{status:301,headers:{location:'/wrong/'}})
  });
  assert.equal(redirect.ok,false);
  assert.match(redirect.failure,/wrong/);
});
