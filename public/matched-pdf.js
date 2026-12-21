(function(root){
 'use strict';
 function isReport(text){return /PACKING REPORT/i.test(text)&&/REPORT ONLY\s*[-–—]\s*NOT A SHIPPING LABEL/i.test(text);}
 function recover(lines,known,canonical=code=>code){
  const chunks=[];let current=null;
  for(const line of lines){
   const codes=[...String(line).toUpperCase().matchAll(/\b([A-Z]{1,3}\d{1,4})\b/g)].map(m=>m[1]).filter(code=>Object.hasOwn(known,code));
   if(codes.length>1)return [];
   if(codes.length){current={code:canonical(codes[0]),text:String(line)};chunks.push(current);}
   else if(current)current.text+=' '+line;
  }
  return chunks.map(item=>{const match=item.text.match(/(?:×|\bx)\s*(\d+)\s*(?:Buyer\s+.*)?$/i),quantity=match?Number(match[1]):1;return {code:item.code,quantity};}).filter(item=>Number.isSafeInteger(item.quantity)&&item.quantity>0&&item.quantity<=100000);
 }
 function footer(items,height,known,canonical=code=>code){
  const rows=items.filter(item=>item.str&&item.transform&&item.transform[5]>=0&&item.transform[5]<=height*.24).map(item=>({str:item.str,x:item.transform[4],y:item.transform[5]})).sort((a,b)=>b.y-a.y||a.x-b.x);
  const marker=rows.find(row=>/^\d+\s+item\(s\)\s*$/i.test(row.str.trim()));
  if(!marker)return {items:[],expected:null};
  const lines=rows.filter(row=>row.y<marker.y-1&&row.x>=marker.x-2).map(row=>row.str);
  return {items:recover(lines,known,canonical),expected:Number(marker.str.match(/^\d+/)[0])};
 }
 root.GPOPMatchedPDF={isReport,recover,footer};
})(globalThis);
