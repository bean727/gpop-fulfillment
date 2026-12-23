import {expect,it} from 'vitest';
import {readFileSync} from 'node:fs';
import {runInNewContext} from 'node:vm';
import * as PDFLib from 'pdf-lib';
const root:any={};new Function('globalThis',readFileSync(new URL('../public/packing-report.js',import.meta.url),'utf8'))(root);
const report=root.GPOPPackingReport;
const html=readFileSync(new URL('../public/depop-tools/index.html',import.meta.url),'utf8');
const context:any={words:(value:unknown)=>String(value||'').toUpperCase().split(/\s+/).filter(Boolean),clean:(value:unknown)=>String(value||'').trim(),norm:(value:unknown)=>String(value||'').toUpperCase().replace(/[^A-Z0-9]+/g,' ').trim(),zip5:(value:unknown)=>String(value||'').slice(0,5)};
runInNewContext(html.slice(html.indexOf('const region = '),html.indexOf('function sameName('))+html.slice(html.indexOf('const textMarker = '),html.indexOf('function scoreMatch(')),context);
const rows=(values:string[],step=10)=>values.map((str,index)=>({str,x:10,y:index*step}));
const sender=(name='Sample Seller',street='100 Example Street',unit='')=>({name,lines:[street,...(unit?[unit]:[])],city:'Sample City',state:'CA',zip:'90001'});
const label=(quantity:number,address:any)=>({info:{sender:address},items:[{catalogCode:'B2',workspaceItem:true,quantity}]});
it('extracts the origin address separately from the destination, including OCR and inline FROM names',()=>{
 for(const ocr of [false,true]){
  const info=context.parseLabel(rows(['FROM: Sample Seller','100 Example Street','Sample City CA 90001','SHIP TO:','Sample Buyer','900 Destination Road','Other City TX 75001','USPS TRACKING #'],ocr?1:10),ocr);
  expect(info.name).toBe('Sample Buyer');expect(info.lines).toEqual(['900 Destination Road']);
  expect(info.sender).toMatchObject({name:'Sample Seller',lines:['100 Example Street'],city:'Sample City',state:'CA',zip:'90001'});
 }
});
it('recognizes a clear two-address layout but never substitutes the only recipient or guesses among three blocks',()=>{
 const origin=['Sample Seller','100 Example Street','Sample City CA 90001'],destination=['Sample Buyer','900 Destination Road','Other City TX 75001'];
 expect(context.parseLabel(rows([...origin,...destination])).sender?.name).toBe('Sample Seller');
 expect(context.parseLabel(rows(destination)).sender).toBeNull();
 expect(context.parseLabel(rows([...origin,'Other Seller','200 Other Road','Example City CA 90002',...destination])).sender).toBeNull();
});
it('ranks sellers by actual units rather than package count, normalizes the same address, and preserves apartment distinctions',()=>{
 const labels=[label(1,sender()),label(1,sender()),label(5,sender('Second Seller','200 Other Road')),label(2,sender('Name changed','100 Example St')),label(1,sender('Apartment Seller','100 Example Street','APT 2')),label(3,null)];
 const summary=report.summarizeSenders(labels);
 expect(summary.groups.map((group:any)=>({street:group.lines[0],units:group.units,packages:group.packages}))).toEqual([{street:'200 Other Road',units:5,packages:1},{street:'100 Example Street',units:4,packages:3},{street:'100 Example Street',units:1,packages:1}]);
 expect(summary.unknownUnits).toBe(3);expect(summary.unknownPackages).toBe(1);
});
it('appends the seller ranking without changing item-set order or shipping pages',async()=>{
 const labels=[label(2,sender()),{info:{sender:sender('Second Seller','200 Other Road')},items:[{catalogCode:'N3',workspaceItem:true,quantity:4}]}];
 const doc=await PDFLib.PDFDocument.create();doc.addPage([288,432]).drawText('Original shipping page');
 const result=await report.append(doc,labels,PDFLib);expect(result.groups.map((group:any)=>group.text)).toEqual(['B2 x2','N3 x4']);expect(result.senders.groups[0].name).toBe('Second Seller');
 const output=await PDFLib.PDFDocument.load(await doc.save());expect(output.getPages().every(page=>page.getWidth()===288&&page.getHeight()===432)).toBe(true);expect(output.getPageCount()).toBeGreaterThan(1);
});
