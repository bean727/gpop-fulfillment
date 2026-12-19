import {expect,it} from 'vitest';
import {readFileSync} from 'node:fs';
import * as PDFLib from 'pdf-lib';
const root:any={};new Function('globalThis',readFileSync(new URL('../public/packing-report.js',import.meta.url),'utf8'))(root);
const report=root.GPOPPackingReport;
const item=(code:string,quantity=1)=>({catalogCode:code,workspaceItem:true,quantity});
it('uses matching numbered symbols for exact sets, including quantities, across export subsets',()=>{
 const labels=[{items:[item('B2')]},{items:[item('N3'),item('B2')]},{items:[item('B2',2)]},{items:[item('B2'),item('N3')]}];
 const markers=report.markers(labels);
 expect(report.compactText(labels[1],markers)).toBe('#1  B2 + N3');
 expect(report.compactText(labels[3],markers)).toBe('#1  B2 + N3');
 expect(report.compactText(labels[0],markers)).toBe('#2  B2');
 expect(report.compactText(labels[2],markers)).toBe('#3  B2 x2');
 expect(()=>report.markers([{items:[{name:'Uncoded item'}]}])).toThrow('No existing code could be matched for: Uncoded item');
});
it('recovers existing codes from exact catalog names and SKUs without guessing ambiguous items',()=>{
 const labels=[{items:[{workspaceName:'  Silver watch  '},{sku:'n3'},{name:'Bracelet'},{name:'Unknown'},{name:'Merged item'}]}];
 report.resolveCodes(labels,{W2:'Silver watch',N3:'Chain',B1:'Bracelet',B2:'Bracelet',B3:'Merged item',B13:'Merged item'},(code:string)=>code==='B13'?'B3':code);
 expect(labels[0].items.map((i:any)=>i.catalogCode)).toEqual(['W2','N3',undefined,undefined,'B3']);
});
it('does not block selected coded labels because another ready label has no code',()=>{
 const included={items:[item('B2')]},other={items:[{name:'Uncoded'}]};
 const markers=report.markers([included,other],undefined,undefined,[included]);
 expect(report.compactText(included,markers)).toBe('#1  B2');
 expect(()=>report.markers([included,other])).toThrow('Uncoded');
});
it('reuses confirmed listing title aliases even when the shared catalog name is different',()=>{
 const labels=[{items:[{desc:'Rose Gold Iced Out Stainless Steel Quartz Watch\nFull listing details'},{desc:'Silver Iced Out Stainless Steel Quartz Watch'}]}];
 const aliases=[['Rose Gold Iced Out Stainless Steel Quartz Watch','','W4'],['Silver Iced Out Stainless Steel Quartz Watch','','W1']];
 report.resolveCodes(labels,{W4:'Rose gold-tone watch',W1:'Silver square watch'},undefined,aliases,(item:any)=>item.desc.split('\n')[0]);
 expect(labels[0].items.map((i:any)=>i.catalogCode)).toEqual(['W4','W1']);
});
it('renders a codes-and-symbols packing summary as a valid PDF',async()=>{
 const labels=[{items:[item('B2'),item('N3')]}];
 const bytes=await report.build(labels,PDFLib,{markers:report.markers(labels)});
 expect((await PDFLib.PDFDocument.load(bytes)).getPageCount()).toBe(1);
});
it('groups exact combinations regardless of item order and keeps quantities distinct',()=>{
 const result=report.summarize([{items:[item('B2')]},{items:[item('B2')]},{items:[item('B2'),item('N3')]},{items:[item('N3'),item('B2')]},{items:[item('B2',2)]}]);
 expect(result.packages).toBe(5);expect(result.units).toBe(8);
 expect(result.groups.map((g:any)=>({text:g.text,packages:g.packages}))).toEqual([{text:'B2',packages:2},{text:'B2 + N3',packages:2},{text:'B2 x2',packages:1}]);
});
it('resolves merged aliases, aggregates repeated items and does not multiply CSV bundle counts',()=>{
 const result=report.summarize([{items:[item('B13'),item('B1')]},{items:[item('B1',2)]},{items:[{catalogCode:'B2',count:20}]}],(code:string)=>code==='B13'?'B1':code);
 expect(result.groups[0]).toMatchObject({text:'B1 x2',packages:2,units:4});expect(result.units).toBe(5);
});
it('appends compact 4x6 report pages after the shipping pages without changing them',async()=>{
 const doc=await PDFLib.PDFDocument.create();doc.addPage([288,432]);
 const labels=Array.from({length:55},(_,i)=>({items:[item('B'+(i+1))]}));
 const summary=await report.append(doc,labels,PDFLib);
 const output=await PDFLib.PDFDocument.load(await doc.save());
 expect(summary.groups).toHaveLength(55);expect(output.getPageCount()).toBeGreaterThan(2);expect(output.getPageCount()).toBeLessThanOrEqual(6);
 for(const p of output.getPages())expect(p.getSize()).toEqual({width:288,height:432});
});
it('builds a standalone PDF and keeps very long combinations inside paginated pages',async()=>{
 const bytes=await report.build([{items:Array.from({length:80},(_,i)=>item('LONGCODE'+i))}],PDFLib);
 const output=await PDFLib.PDFDocument.load(bytes);expect(output.getPageCount()).toBeGreaterThan(1);
});
