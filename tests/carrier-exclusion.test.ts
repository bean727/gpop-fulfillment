import {expect,it,vi} from 'vitest';
import {readFileSync} from 'node:fs';
import {runInNewContext} from 'node:vm';
const html=readFileSync(new URL('../public/depop-tools/index.html',import.meta.url),'utf8');
const policy:any={};new Function('globalThis',readFileSync(new URL('../public/carrier-policy.js',import.meta.url),'utf8'))(policy);
const exclude=policy.GPOPCarrierPolicy.exclusion;
it('excludes the supplied FedEx-only hybrid label even though it also mentions USPS',()=>{
 expect(exclude("Ship with FedEx ONLY You won't be paid if you try to ship with USPS. The parcel will be lost. CUST REF: Ship with FedEx only FedEx Ground FedEx Tracking ID# Parcel Select U.S. Postage Paid FedEx Ground e-VS")).toContain('Excluded: FedEx');
 for(const value of ['Fed Ex Ground','F e d E x Tracking ID','FedEx Express','Ship with FedEx ONLY'])expect(exclude(value)).toContain('FedEx');
 for(const value of ['USPS GROUND ADVANTAGE','UPS GROUND','Royal Mail TRACKED','123 Fedex Lane','A seller who works at FedEx','Watch style called FedEx'])expect(exclude(value)).toBe('');
});
function importer(texts:string[],ocrText=''){
 const data:any={labels:[],issues:[],pdf:[],pdfSeen:new Set()},destroy=vi.fn(async()=>{}),scan=vi.fn(async()=>({text:ocrText,name:'Receiver',lines:['Street'],zip:'12345'}));
 const doc={numPages:texts.length,destroy,getPage:async(n:number)=>({cleanup(){},getTextContent:async()=>({items:[{str:texts[n-1]}]})})};
 const context:any={data,serial:0,GPOPCarrierPolicy:policy.GPOPCarrierPolicy,Uint8Array,Map,File,prefs:{mode:'short'},pdfEngine(){},cancelled(){},working(){},tick:async()=>{},fingerprint:async()=> 'hash',loadPDF:()=>({promise:Promise.resolve(doc)}),textRows:(_page:any,content:any)=>content.items,parseLabel:(rows:any[])=>({text:rows.map(row=>row.str).join(' '),name:rows.length&&texts[0]!==''?'Receiver':'',lines:rows.length&&texts[0]!==''?['Street']:[],zip:'12345'}),scan,issue:(file:string,message:string)=>data.issues.push(file+': '+message)};
 runInNewContext(html.slice(html.indexOf('async function importPDF(files,op)'),html.indexOf('async function cropToolLabel(')),context);
 return {context,data,destroy,scan};
}
it('skips only FedEx pages in a mixed PDF and logs the filename and original page number',async()=>{
 const {context,data}=importer(['Ship with FedEx ONLY FedEx Ground','USPS GROUND ADVANTAGE Receiver Street']);
 await context.importPDF([new File(['%PDF-1.7'],'mixed.pdf',{type:'application/pdf'})],{});
 expect(data.labels).toHaveLength(1);expect(data.labels[0].n).toBe(2);
 expect(data.labels[0].source.doc.numPages).toBe(2);
 expect(data.issues).toEqual([expect.stringContaining('mixed.pdf · p. 1: Excluded: FedEx')]);
});
it('excludes image-only FedEx labels after OCR and releases unused PDF data',async()=>{
 const {context,data,destroy,scan}=importer([''],'FedEx Tracking ID# 123 FedEx Ground');
 await context.importPDF([new File(['%PDF-1.7'],'scanned.pdf',{type:'application/pdf'})],{});
 expect(scan).toHaveBeenCalledOnce();expect(data.labels).toEqual([]);expect(data.pdf).toEqual([]);expect(destroy).toHaveBeenCalledOnce();expect(data.issues[0]).toContain('scanned.pdf · p. 1: Excluded: FedEx');
});
