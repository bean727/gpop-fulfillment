import { it, expect } from 'vitest';
import {readFileSync} from 'node:fs';
import {runInNewContext} from 'node:vm';
import * as PDFLib from 'pdf-lib';
const html=readFileSync(new URL('../public/depop-tools/index.html',import.meta.url),'utf8');
it('uses a manually placed box for preview and PDF layout when photo footer detection fails',async()=>{
 const ctx:any={ensure:()=>PDFLib,findLabelFooter:async()=>{throw Error('No detected footer');},packingText:()=>['Test item'],create:()=>({getContext:()=>({measureText:()=>({width:20})})}),wrapText:(blocks:any)=>blocks};
 runInNewContext(html.slice(html.indexOf('async function layoutItemText('),html.indexOf('async function appendLabel(')),ctx);
 const doc=await PDFLib.PDFDocument.create(),settings={font:7.5,weight:'bold',padding:4,spacing:1.2,align:'left'}, geometry={width:288,height:432};
 const l={textBox:{left:.1,right:.7,top:.8,bottom:.95}};
 const left=await ctx.layoutItemText(doc,l,[],settings,geometry);
 const right=await ctx.layoutItemText(doc,l,[],{...settings,align:'right'},geometry);
 expect(left.positioned[0].left).toBeCloseTo(32.8);
 expect(right.positioned[0].left).toBeGreaterThan(left.positioned[0].left);
 expect(left.positioned[0].baseline).toBeGreaterThan((1-.95)*432);
 expect(left.positioned[0].baseline).toBeLessThan((1-.8)*432);
 await expect(ctx.layoutItemText(doc,{},[],settings,geometry)).rejects.toThrow('No detected footer');
});
