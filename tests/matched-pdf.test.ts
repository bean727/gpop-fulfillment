import {readFileSync} from 'node:fs';import {expect,it} from 'vitest';
const root:any={};new Function('globalThis',readFileSync(new URL('../public/matched-pdf.js',import.meta.url),'utf8'))(root);
const api=root.GPOPMatchedPDF,names={N3:'John Pork',B2:'Bracelet',W2:'Watch',B13:'Alias',B1:'Canonical'};
it('recovers individual and bundled item codes with their actual quantities, ignoring total item counts',()=>{
 expect(api.recover(['4 item(s)','1. N3 - John Pork Chain × 2','2. B2 - Bracelet','× 2','Buyer user123'],names)).toEqual([{code:'N3',quantity:2},{code:'B2',quantity:2}]);
 expect(api.recover(['★ W2 x3'],names)).toEqual([{code:'W2',quantity:3}]);
});
it('resolves known merged codes and rejects ambiguous combined rows or unsupported codes',()=>{
 expect(api.recover(['B13 - Alias'],names,(c:string)=>c==='B13'?'B1':c)).toEqual([{code:'B1',quantity:1}]);
 expect(api.recover(['B2 + N3'],names)).toEqual([]);expect(api.recover(['UNKNOWN99','No readable item'],names)).toEqual([]);
 expect(api.recover(['N3 x100001'],names)).toEqual([]);
});
it('recognizes generated reports without mistaking an ordinary shipping label for one',()=>{
 expect(api.isReport('GPOP FULFILLMENT PACKING REPORT REPORT ONLY - NOT A SHIPPING LABEL')).toBe(true);
 expect(api.isReport('USPS GROUND ADVANTAGE SHIP TO PACKING REPORT COMPANY')).toBe(false);
});
