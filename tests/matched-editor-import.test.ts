import {readFileSync} from 'node:fs';
import {expect,it} from 'vitest';
const root:any={};new Function('globalThis',readFileSync(new URL('../public/matched-pdf.js',import.meta.url),'utf8'))(root);
const html=readFileSync(new URL('../public/depop-tools/index.html',import.meta.url),'utf8');
const names=JSON.parse(html.split('/* CATALOG_START */')[1].split('/* CATALOG_END */')[0]).names;
const fixtures=JSON.parse(readFileSync(new URL('./fixtures/matched-label-footers.json',import.meta.url),'utf8'));
it('reads all 136 real packing footers and exactly 151 units without scanning address images',()=>{
 let total=0;
 for(const fixture of fixtures){const result=root.GPOPMatchedPDF.footer(fixture.items,fixture.height,names);const quantity=result.items.reduce((sum:number,item:any)=>sum+item.quantity,0);expect(quantity,'page '+fixture.page).toBe(result.expected);total+=quantity;}
 expect(fixtures).toHaveLength(136);expect(total).toBe(151);
});
it('does not count product dimensions as quantities and preserves repeated bundle entries',()=>{
 const result=root.GPOPMatchedPDF.footer(fixtures.find((f:any)=>f.page===127).items,432,names);
 expect(result.items).toEqual([{code:'R2',quantity:1},{code:'N7',quantity:1},{code:'N5',quantity:1}]);
 expect(root.GPOPMatchedPDF.footer(fixtures.find((f:any)=>f.page===126).items,432,names).items).toEqual([{code:'W2',quantity:1},{code:'W2',quantity:1}]);
 expect(root.GPOPMatchedPDF.recover(['N7 - Chain 3 mm × 24 in'],names)).toEqual([{code:'N7',quantity:1}]);
 expect(root.GPOPMatchedPDF.recover(['N7 - Chain 3 mm × 24 in × 2'],names)).toEqual([{code:'N7',quantity:2}]);
});
it('requires the packing-count marker and ignores codes outside the printed packing area',()=>{
 expect(root.GPOPMatchedPDF.footer([{str:'N7',transform:[1,0,0,1,10,20]}],432,names).items).toEqual([]);
 const f=[{str:'1 item(s)',transform:[1,0,0,1,10,30]},{str:'B1',transform:[1,0,0,1,10,20]},{str:'N7',transform:[1,0,0,1,10,200]}];
 expect(root.GPOPMatchedPDF.footer(f,432,names).items).toEqual([{code:'B1',quantity:1}]);
});
it('keeps the editor importer free of shipping scans and preserves a parent-level file picker',()=>{
 const source=readFileSync(new URL('../public/depop-tools/pdf-editor.js',import.meta.url),'utf8');
 expect(source).not.toContain('reopenMatchedPDF(');expect(source).not.toMatch(/\bscan\(|findLabelFooter\(|importPDF\(/);
 expect(html).toContain('id="editor-upload-file"');expect(source).toContain("event.source!==parent");
});
