import {setTimeout as sleep} from 'node:timers/promises';

export async function checkHistoricalUrl(row,{origin='https://thenitishkr.in',fetcher=fetch,delays=[0,3000,10000],wait=sleep}={}) {
  let failure;
  let attempts=0;
  for (const delay of delays) {
    attempts++;
    if (delay) await wait(delay);
    try {
      const response=await fetcher(origin+row.path,{redirect:'manual',headers:{'cache-control':'no-cache'},signal:AbortSignal.timeout(15000)});
      const actual=response.status;
      const location=response.headers.get('location');
      await response.body?.cancel();
      const matches=actual===row.status&&(row.status!==301||location&&new URL(location,origin).href===origin+row.target);
      if(matches) return {ok:true,status:actual,attempts};
      failure=row.path+' expected '+row.status+' '+(row.target||'')+' got '+actual+' '+(location||'');
    } catch(error){failure=row.path+' '+error.message;}
  }
  return {ok:false,failure,attempts};
}
