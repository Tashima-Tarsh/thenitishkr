// One immutable public document; no external fetches or arbitrary URL proxy.
export const SOURCE_PDF = Object.freeze({
  route: '/source-documents/special-investigation-cyber.pdf',
  article: '/news/indias-digital-arrest-root-cause-what-the-modi-government-has-still-not-answered-as-of-31-december-2026/',
  filename: 'special-investigation-cyber.pdf',
  size: 46257919,
  chunkSize: 8 * 1024 * 1024,
  gitBlob: '938a60e2e156edc6f4983c6909bae5ea66be3d18',
  assetPrefix: '/assets/pdf-parts/938a60e2e156edc6f4983c6909bae5ea66be3d18/',
});

function byteRange(value,size) {
  if(!value) return [0,size-1,false];
  const m=/^bytes=(\d*)-(\d*)$/i.exec(value.trim());
  if(!m||(!m[1]&&!m[2])) return null;
  if(!m[1]){
    const suffix=Number(m[2]);
    return Number.isSafeInteger(suffix)&&suffix>0?[Math.max(0,size-suffix),size-1,true]:null;
  }
  const start=Number(m[1]), end=m[2]?Number(m[2]):size-1;
  if(!Number.isSafeInteger(start)||!Number.isSafeInteger(end)||start>=size||end<start) return null;
  return [start,Math.min(size-1,end),true];
}

export async function serveSourcePdf(request,assetFetch,config=SOURCE_PDF) {
  const {size,chunkSize,gitBlob,assetPrefix}=config;
  const url=new URL(request.url);
  const etag='"git-blob-'+gitBlob+'"';
  const headers=new Headers({
    'content-type':'application/pdf',
    'content-disposition':(url.searchParams.get('download')==='1'?'attachment':'inline')+'; filename="special-investigation-cyber.pdf"',
    'accept-ranges':'bytes',
    'cache-control':'public, max-age=86400, no-transform',
    'etag':etag,
    'x-content-type-options':'nosniff',
    'strict-transport-security':'max-age=31536000; includeSubDomains',
    'x-robots-tag':'index, follow',
  });
  if(request.method!=='GET'&&request.method!=='HEAD') {
    return new Response(null,{status:405,headers:{allow:'GET, HEAD','cache-control':'no-store'}});
  }
  // If-Range only applies if the representation's validator still matches.
  const range=request.headers.get('if-range')&&request.headers.get('if-range')!==etag?null:request.headers.get('range');
  const parsed=byteRange(range,size);
  if(!parsed){
    headers.set('content-range','bytes */'+size);
    headers.set('content-length','0');
    headers.set('cache-control','no-store');
    return new Response(null,{status:416,headers});
  }
  const [start,end,partial]=parsed;
  headers.set('content-length',String(end-start+1));
  if(partial) headers.set('content-range',`bytes ${start}-${end}/${size}`);
  const status=partial?206:200;
  if(request.method==='HEAD'&&typeof FixedLengthStream!=='function') return new Response(null,{status,headers});

  // A PDF reader can seek, while an ordinary GET concatenates immutable
  // chunks. Read at most one 8 MiB chunk at once (Pages caps an asset at 25 MiB).
  let index=Math.floor(start/chunkSize);
  const last=Math.floor(end/chunkSize);
  const stream=new ReadableStream({
    async pull(controller){
      try{
        if(index>last){controller.close();return;}
        const partStart=index*chunkSize;
        const partLength=Math.min(chunkSize,size-partStart);
        const partUrl=new URL(assetPrefix+'part-'+index+'.bin',url.origin);
        const response=await assetFetch(new Request(partUrl,{headers:{'accept-encoding':'identity'}}));
        if(response.status!==200) throw Error('PDF part unavailable');
        const part=new Uint8Array(await response.arrayBuffer());
        if(part.byteLength!==partLength) throw Error('PDF part length mismatch');
        controller.enqueue(part.subarray(Math.max(0,start-partStart),Math.min(partLength,end-partStart+1)));
        index++;
        if(index>last) controller.close();
      }catch(error){controller.error(error);}
    },
  });
  // Cloudflare derives Content-Length from the body, not a manually set header.
  const body=typeof FixedLengthStream==='function'?stream.pipeThrough(new FixedLengthStream(end-start+1)):stream;
  return new Response(body,{status,headers});
}
