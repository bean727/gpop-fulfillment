import {expect,it,vi} from 'vitest';
import worker,{importLabelLink} from '../worker/index';
import {isPDF,labelFilename,vintedLabelURL} from '../src/labelLink';
const app='https://gpop-fulfillment.fakeacount77787.workers.dev',host='https://svc-shipping-labels.s3.eu-central-1.amazonaws.com';
const url=host+'/example?X-Amz-Signature=fake%2Btest&response-content-type=application%2Fpdf';
const request=(value=url,headers:Record<string,string>={})=>new Request(app+'/api/label-link',{method:'POST',headers:{Authorization:'Bearer '+ 'a'.repeat(40),apikey:'public-test-key','Content-Type':'application/json',Origin:app,...headers},body:JSON.stringify({url:value})});
const pdf=new TextEncoder().encode('%PDF-1.7\nexample-label');
const auth=()=>Response.json({id:'seller-one'});
it('preserves signed parameters and limits imports to the direct Vinted host',()=>{
 expect(vintedLabelURL(' '+url+' ').href).toBe(url);
 for(const invalid of ['http://'+new URL(url).host+'/file.pdf','https://'+new URL(url).host+'.evil.test/file.pdf','https://127.0.0.1/file.pdf','https://user:pass@'+new URL(url).host+'/file','file:///etc/passwd',host+':8443/file'])expect(()=>vintedLabelURL(invalid)).toThrow();
});
it('requires a valid GPOP session and rejects other origins before downloading',async()=>{
 const fetcher=vi.fn();
 expect((await importLabelLink(request(url,{Authorization:''}),fetcher)).status).toBe(401);
 expect((await importLabelLink(request(url,{Origin:'https://evil.test'}),fetcher)).status).toBe(403);
 expect(fetcher).not.toHaveBeenCalled();
 fetcher.mockResolvedValue(Response.json({error:'invalid'},{status:401}));
 expect((await importLabelLink(request(),fetcher)).status).toBe(401);expect(fetcher).toHaveBeenCalledTimes(1);
});
it('returns a private PDF and never forwards GPOP credentials to Vinted',async()=>{
 const fetcher=vi.fn().mockImplementationOnce(async()=>auth()).mockImplementationOnce(async()=>new Response(pdf,{headers:{'Content-Disposition':"inline; filename*=UTF-8''vinted%20label.pdf"}}));
 const response=await importLabelLink(request(),fetcher);
 expect(response.status).toBe(200);expect(response.headers.get('Content-Type')).toBe('application/pdf');expect(response.headers.get('Cache-Control')).toContain('no-store');expect(response.headers.get('Content-Disposition')).toContain('vinted label.pdf');expect(new Uint8Array(await response.arrayBuffer())).toEqual(pdf);
 expect(fetcher.mock.calls[1][0]).toBe(url);expect(fetcher.mock.calls[1][1].headers).toEqual({Accept:'application/pdf'});expect(fetcher.mock.calls[1][1].redirect).toBe('manual');
});
it('reports expired links and does not follow redirects',async()=>{
 for(const status of [403,404,410,302]){
  const fetcher=vi.fn().mockImplementationOnce(async()=>auth()).mockImplementationOnce(async()=>new Response(null,{status,headers:{Location:'https://evil.test/private'}}));
  const response=await importLabelLink(request(),fetcher);expect(response.status).toBe(status===302?400:410);expect(fetcher).toHaveBeenCalledTimes(2);
 }
});
it('rejects non-PDF bodies and oversized advertised or streaming responses',async()=>{
 const samples=[new Response('<html>login</html>'),new Response(pdf,{headers:{'Content-Length':String(11*1024*1024)}}),new Response(new ReadableStream({start(controller){controller.enqueue(new Uint8Array(10*1024*1024+1));controller.close();}}))];
 for(const [i,remote] of samples.entries()){
  const fetcher=vi.fn().mockImplementationOnce(async()=>auth()).mockImplementationOnce(async()=>remote);
  expect((await importLabelLink(request(),fetcher)).status).toBe(i?413:400);
 }
});
it('sanitizes filenames and validates PDF signatures independently of filenames',()=>{
 expect(labelFilename('inline; filename="../../label.pdf"')).toBe('label.pdf');expect(labelFilename('inline; filename="label.html"')).toBe('shipping-label.pdf');expect(isPDF(pdf)).toBe(true);expect(isPDF(new TextEncoder().encode('not a PDF'))).toBe(false);
});
it('keeps static application assets working',async()=>{
 const assets={fetch:vi.fn(async()=>new Response('existing site'))};const req=new Request(app+'/depop-tools/');
 expect(await(await worker.fetch(req,{ASSETS:assets})).text()).toBe('existing site');expect(assets.fetch).toHaveBeenCalledWith(req);
});

it('uses the deployed runtime-compatible redirect mode for the authentication request',async()=>{
 const fetcher=vi.fn(async (_url:any,options:any)=>{
  if(options.redirect==='error')throw new TypeError('Unsupported redirect mode');
  return Response.json({error:'invalid token'},{status:401});
 });
 const response=await importLabelLink(request(),fetcher);
 expect(response.status).toBe(401);
 expect(fetcher).toHaveBeenCalledTimes(1);
 expect(fetcher.mock.calls[0][1].redirect).toBe('manual');
});
