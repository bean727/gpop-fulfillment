import {readFileSync} from 'node:fs';
import {expect,it} from 'vitest';
const root:any={};new Function('globalThis',readFileSync(new URL('../public/label-set.js',import.meta.url),'utf8'))(root);
const api=root.GPOPLabelSet;
const make=(id:number,codes:string[],editorRemoved=false)=>({id,editorRemoved,source:{name:'matched.pdf'},n:id,info:{name:'Buyer '+id,tracking:'TRACK'+id,lines:['Printed custom name']},items:codes.map(code=>({catalogCode:code,desc:code==='N3'?'John Pork':'Bracelet'}))});
it('finds individual items inside bundles and exact codes without matching longer codes',()=>{
 const labels=[make(1,['B1']),make(2,['B13']),make(3,['B1','N3'])];
 expect(api.visible(labels,{code:'B1'}).map((l:any)=>l.id)).toEqual([1,3]);
 expect(api.visible(labels,{code:'N3',query:'john pork'}).map((l:any)=>l.id)).toEqual([3]);
 expect(api.visible(labels,{query:'printed custom'})).toHaveLength(3);
});
it('keeps removal reversible and exports only the selected remaining pages in original order',()=>{
 const labels=[make(1,['N3']),make(2,['B1'],true),make(3,['N3']),make(4,[])];
 expect(api.visible(labels,{removed:true}).map((l:any)=>l.id)).toEqual([2]);
 expect(api.exportable(labels).map((l:any)=>l.id)).toEqual([1,3,4]);
 expect(api.exportable(labels,new Set([3,2,1])).map((l:any)=>l.id)).toEqual([1,3]);
 expect(api.exportable(labels,new Set())).toEqual([]);
 labels[1].editorRemoved=false;expect(api.exportable(labels)).toHaveLength(4);
 expect(api.visible(labels,{code:'?'}).map((l:any)=>l.id)).toEqual([4]);
});
