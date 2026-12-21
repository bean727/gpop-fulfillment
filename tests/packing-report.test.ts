import {expect,it} from 'vitest';
import {readFileSync} from 'node:fs';
import * as PDFLib from 'pdf-lib';
const root:any={};new Function('globalThis',readFileSync(new URL('../public/packing-report.js',import.meta.url),'utf8'))(root);
const report=root.GPOPPackingReport;
const item=(code:string,quantity=1)=>({catalogCode:code,workspaceItem:true,quantity});
it('keeps separate item lines on shipping labels and aggregates only in the ending summary',()=>{
 const labels=[{items:[item('B2'),item('B2'),item('N3')]},{items:[item('B2')]}];
 const markers=report.markers(labels);
 expect(report.compactLines(labels[0],markers)).toEqual(['★  B2','★  B2','★  N3']);
 expect(report.compactLines(labels[1],markers)).toEqual(['●  B2']);
 expect(report.summarize(labels).groups.find((g:any)=>g.items.length===2).text).toBe('B2 x2 + N3');
 expect(labels[0].items).toHaveLength(3);
});
it('exports every shipping label separately even when their items are identical, then appends the summary',async()=>{
 const html=readFileSync(new URL('../public/depop-tools/index.html',import.meta.url),'utf8');
 const source=html.slice(html.indexOf('async function buildPDF('),html.indexOf('function stopRender('));
 const labels=Array.from({length:4},(_,i)=>({id:i,source:{name:'Order '+i},n:1,items:[item('W4')]}));
 const markers=report.markers(labels),rendered:any[]=[];
 const context:any={ensure:()=>PDFLib,GPOPPackingReport:report,canonicalCode:(code:string)=>code,catalogName:(i:any)=>i.catalogCode,cancelled(){},working(){},tick:async()=>{},appendLabel:async(doc:any,label:any,items:any[],settings:any)=>{rendered.push({id:label.id,lines:report.compactLines({...label,items},settings.packingMarkers)});doc.addPage([288,432]);}};
 context.buildPDF=new Function(...Object.keys(context),source+';return buildPDF;')(...Object.values(context));
 const bytes=await context.buildPDF(labels,{packingMarkers:markers},{},true);
 expect((await PDFLib.PDFDocument.load(bytes)).getPageCount()).toBe(5);
 expect(rendered).toEqual(labels.map(l=>({id:l.id,lines:['★  W4']})));
 expect(report.summarize(labels).groups[0]).toMatchObject({packages:4,units:4,text:'W4'});
});
it('preserves unmatched original pages in an 83-page combined PDF and counts confirmed bundles in its report',async()=>{
 const html=readFileSync(new URL('../public/depop-tools/index.html',import.meta.url),'utf8');
 const source=html.slice(html.indexOf('async function buildPDF('),html.indexOf('function stopRender('));
 const original=await PDFLib.PDFDocument.create();for(let i=0;i<83;i++)original.addPage([280+i,432]);
 const labels=Array.from({length:83},(_,i)=>({id:i,n:i+1,source:{name:'Original labels',pdfLib:Promise.resolve(original)},originalOnly:i>=23,items:i<23?[item('B2'),item('N3')]:[]}));
 const markers=report.markers(labels,undefined,undefined,labels.slice(0,23));const rendered:number[]=[];let summary:any;
 const context:any={ensure:()=>PDFLib,GPOPPackingReport:{...report,append:async(...args:any[])=>{summary=await report.append(...args);}},canonicalCode:(c:string)=>c,catalogName:(i:any)=>i.catalogCode,cancelled(){},working(){},tick:async()=>{},appendLabel:async(doc:any,label:any)=>{rendered.push(label.id);doc.addPage([288,432]);}};
 context.buildPDF=new Function(...Object.keys(context),source+';return buildPDF;')(...Object.values(context));
 const bytes=await context.buildPDF(labels,{packingMarkers:markers,reportTotal:83},{},true);
 const output=await PDFLib.PDFDocument.load(bytes);
 expect(output.getPageCount()).toBe(84);expect(rendered).toHaveLength(23);
 for(let i=23;i<83;i++)expect(output.getPage(i).getWidth()).toBe(280+i);
 expect(summary.groups).toHaveLength(1);expect(summary.groups[0]).toMatchObject({packages:23,units:46,text:'★  B2 + N3'});
});
it('uses matching shape symbols for exact sets, including quantities, across export subsets',()=>{
 const labels=[{items:[item('B2')]},{items:[item('N3'),item('B2')]},{items:[item('B2',2)]},{items:[item('B2'),item('N3')]}];
 const markers=report.markers(labels);
 expect(report.compactText(labels[1],markers)).toBe('●  B2 + N3');
 expect(report.compactText(labels[3],markers)).toBe('●  B2 + N3');
 expect(report.compactText(labels[0],markers)).toBe('★  B2');
 expect(report.compactText(labels[2],markers)).toBe('■  B2 x2');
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
 expect(report.compactText(included,markers)).toBe('★  B2');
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

it('keeps report sets in first-appearance order rather than sorting by code or frequency',()=>{
 const labels=[{items:[item('N3')]},...Array.from({length:5},()=>({items:[item('B2')]})),{items:[item('N3'),item('B2')]},{items:[item('N3')]}];
 expect(report.summarize(labels).groups.map((g:any)=>g.text)).toEqual(['N3','B2','B2 + N3']);
 expect(report.summarize([...labels].reverse()).groups.map((g:any)=>g.text)).toEqual(['N3','B2 + N3','B2']);
});
