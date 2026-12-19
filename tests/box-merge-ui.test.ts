import {readFileSync} from 'node:fs';
import {runInNewContext} from 'node:vm';
import {expect,it} from 'vitest';
const html=readFileSync(new URL('../public/depop-tools/index.html',import.meta.url),'utf8');
const document=Buffer.from(html.match(/BOX_PRINTER_START \*\/"([^"\n]+)"/)![1],'base64').toString();
function setup(){
 const nodes:any[]=[];const sent:any[]=[];const listeners:any[]=[];
 const element=(_tag:string,_class?:string,text?:string)=>{const node:any={textContent:text||'',children:[],style:{},hidden:false,append(...children:any[]){this.children.push(...children);},replaceChildren(){this.children=[];},before(){}};nodes.push(node);return node;};
 const items=element('div'),manage=element('button');
 const context:any={element,byId:(id:string)=>id==='items'?items:manage,parent:{postMessage:(message:any)=>sent.push(message)},window:{addEventListener:(_name:string,listener:any)=>listeners.push(listener)},crypto:{randomUUID:()=> 'merge-id'},renderCatalog(){},nameStatus:{textContent:''}};
 const source=document.slice(document.indexOf('let mergeMode=false'),document.indexOf("parent.postMessage({type:'depop-tools:get-item-names'}"));
 runInNewContext(source+"\nmergeMode=true;mergeReady=true;mergeSelected.add('B13');mergeSelected.add('B1');renderMerge();",context);
 return {context,nodes,sent,listeners,button:(text:string)=>nodes.findLast(n=>n.textContent===text)};
}
it('requires an in-page confirmation and keeps the naturally lowest code',()=>{
 const ui=setup();ui.button('Merge selected items').onclick();expect(ui.sent).toEqual([]);
 expect(ui.button('Confirm merge into B1').disabled).toBe(false);
 ui.button('Confirm merge into B1').onclick();expect(ui.sent).toEqual([{type:'depop-tools:merge-items',id:'merge-id',codes:['B1','B13']}]);
});
it('cancels the confirmation without merging and shows returned errors',()=>{
 const ui=setup();ui.button('Merge selected items').onclick();ui.button('Cancel merge').onclick();expect(ui.sent).toEqual([]);
 ui.button('Merge selected items').onclick();ui.button('Confirm merge into B1').onclick();
 ui.listeners[0]({source:ui.context.parent,data:{type:'depop-tools:merge-result',id:'merge-id',error:'Example merge error'}});
 expect(ui.nodes.some(n=>n.textContent==='Example merge error')).toBe(true);
});
