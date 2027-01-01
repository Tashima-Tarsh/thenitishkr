export const sampleSQL='INSERT OR IGNORE INTO trend_samples (source,kind,market,normalized,keyword,bucket,observed_at,metric,source_url,event_at) VALUES ';
export const sourceSQL='INSERT OR REPLACE INTO source_runs (source,bucket,state,items,checked_at,error) VALUES ';
export const sampleParams=r=>[r.source,r.kind,r.market,r.normalized,r.keyword,r.bucket,r.observedAt,r.metric,r.sourceUrl,r.eventAt];
export const eventParams=(r,now)=>[r.source,now.toISOString().slice(0,13)+':00:00.000Z',r.status,r.rows.length,now.toISOString(),['error','partial'].includes(r.status)?r.error:null];
export function rowsSql(prefix,rows) {
 if(!rows.length)return [];
 const size=rows[0].length;
 if(size<1||size>100||rows.some(r=>r.length!==size))throw Error('invalid prepared row width');
 const max=Math.floor(100/size),result=[];
 for(let i=0;i<rows.length;i+=max){const batch=rows.slice(i,i+max);
  result.push({sql:prefix+batch.map(()=> '('+Array(size).fill('?').join(',')+')').join(','),params:batch.flat()});
 }
 return result;
}
