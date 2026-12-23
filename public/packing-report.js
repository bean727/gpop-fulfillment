(function(root){
 'use strict';
 const shapes=['★','●','■','▲','◆','✚','✿','✦','✩','❖'];
 function summarize(labels,canonical=code=>code,name=item=>item.name||item.desc||item.sku||'Unknown item'){
  const sets=new Map();let packages=0,units=0;
  for(const label of labels){
   const contents=new Map();
   for(const item of label.items||[]){
    const code=item.catalogCode?canonical(item.catalogCode):'';
    const display=code||name(item),key=code?'code:'+code:'name:'+display;
    const quantity=item.workspaceItem&&Number.isSafeInteger(item.quantity)&&item.quantity>0?item.quantity:1;
    const previous=contents.get(key);contents.set(key,{key,display,name:code?name(item):'',quantity:(previous?.quantity||0)+quantity});
   }
   const items=[...contents.values()].sort((a,b)=>a.key.localeCompare(b.key,'en',{numeric:true}));
   if(!items.length)continue;
   const key=JSON.stringify(items.map(i=>[i.key,i.quantity]));
   const itemUnits=items.reduce((sum,i)=>sum+i.quantity,0);
   if(!sets.has(key))sets.set(key,{key,text:items.map(i=>i.display+(i.quantity>1?' x'+i.quantity:'')).join(' + '),packages:0,units:0,items});
   const group=sets.get(key);group.packages++;group.units+=itemUnits;packages++;units+=itemUnits;
  }
  // Map insertion order follows the first occurrence in the final exported label sequence.
  return {packages,units,groups:[...sets.values()]};
 }
 function summarizeSenders(labels){
  const groups=new Map();let unknownUnits=0,unknownPackages=0;
  const normalize=value=>String(value||'').normalize('NFKC').toUpperCase().replace(/[^A-Z0-9]+/g,' ').trim().replace(/\b(?:STREET|ROAD|AVENUE|DRIVE|BOULEVARD|LANE|COURT|APARTMENT|SUITE|NORTH|SOUTH|EAST|WEST)\b/g,word=>({STREET:'ST',ROAD:'RD',AVENUE:'AVE',DRIVE:'DR',BOULEVARD:'BLVD',LANE:'LN',COURT:'CT',APARTMENT:'APT',SUITE:'STE',NORTH:'N',SOUTH:'S',EAST:'E',WEST:'W'}[word])).replace(/\s+/g,' ');
  for(const label of labels){
   const units=summarize([label]).units;if(!units)continue;
   const sender=label.info?.sender;
   if(!sender||!Array.isArray(sender.lines)||!sender.lines.length||!sender.city||!sender.zip){unknownUnits+=units;unknownPackages++;continue;}
   const lines=sender.lines.map(line=>String(line).trim()).filter(Boolean);
   if(!lines.length){unknownUnits+=units;unknownPackages++;continue;}
   const key=normalize([...lines,sender.city,sender.state,String(sender.zip).replace(/^(\d{5})-\d{4}$/,'$1')].join(' '));
   if(!groups.has(key))groups.set(key,{key,name:String(sender.name||''),lines,city:String(sender.city),state:String(sender.state||''),zip:String(sender.zip),units:0,packages:0});
   const group=groups.get(key);group.units+=units;group.packages++;
  }
  return {groups:[...groups.values()].sort((a,b)=>b.units-a.units||b.packages-a.packages||a.key.localeCompare(b.key)),unknownUnits,unknownPackages};
 }
 function resolveCodes(labels,names,canonical=code=>code,aliases=[],displayName=()=> ''){
  const normalize=value=>String(value||'').normalize('NFKC').trim().replace(/\s+/g,' ').toLowerCase();
  const known=new Map(Object.entries(names).map(([code,name])=>[code.toUpperCase(),{code,name}]));
  for(const label of labels)for(const item of label.items||[]){
   if(item.catalogCode){item.catalogCode=canonical(String(item.catalogCode).trim().toUpperCase());continue;}
   const sku=known.get(String(item.sku||'').trim().toUpperCase());
   if(sku){item.catalogCode=canonical(sku.code);continue;}
   const candidates=new Set();
   const texts=[item.workspaceName,item.name,item.desc,displayName(item)].map(normalize).filter(Boolean);
   for(const {code,name} of known.values())if(texts.includes(normalize(name)))candidates.add(canonical(code));
   for(const [description,size,code] of aliases)if(texts.includes(normalize(description))&&(!size||normalize(size)===normalize(item.size)))candidates.add(canonical(code));
   if(candidates.size===1)item.catalogCode=[...candidates][0];
  }
 }
 function markers(labels,canonical,name,requiredLabels=labels){
  const summary=summarize(labels,canonical,name);
  const missing=summarize(requiredLabels,canonical,name).groups.flatMap(group=>group.items.filter(item=>!item.key.startsWith('code:')).map(item=>item.display));
  if(missing.length)throw Error('No existing code could be matched for: '+[...new Set(missing)].slice(0,5).join(', ')+'. Match these items to the catalog before exporting codes and symbols.');
  return new Map(summary.groups.filter(group=>group.items.every(item=>item.key.startsWith('code:'))).map((group,index)=>[group.key,shapes[index%shapes.length]+(index>=shapes.length?Math.floor(index/shapes.length)+1:'')]));
 }
 function compactText(label,symbols,canonical,name){
  const group=summarize([label],canonical,name).groups[0];
  if(!group)return '';
  const symbol=symbols.get(group.key);
  if(!symbol||group.items.some(item=>!item.key.startsWith('code:')))throw Error('Assign an item code to every item before using codes and symbols.');
  return symbol+'  '+group.text;
 }
 function compactLines(label,symbols,canonical,name){
  const group=summarize([label],canonical,name).groups[0];
  if(!group)return [];
  const symbol=symbols.get(group.key);
  if(!symbol||group.items.some(item=>!item.key.startsWith('code:')))throw Error('This label has an item without a matched catalog code.');
  // Never substitute the summary's aggregated items for a shipping label's items.
  return label.items.map(item=>symbol+'  '+(canonical?canonical(item.catalogCode):item.catalogCode)+(item.workspaceItem&&item.quantity>1?' x'+item.quantity:''));
 }
 async function append(doc,labels,lib,options={}){
  const summary=summarize(labels,options.canonical,options.name);
  if(options.markers)for(const group of summary.groups)group.text=options.markers.get(group.key)+'  '+group.text;
  const regular=await doc.embedFont(lib.StandardFonts.Helvetica),bold=await doc.embedFont(lib.StandardFonts.HelveticaBold),symbols=await doc.embedFont(lib.StandardFonts.ZapfDingbats),black=lib.rgb(0,0,0);
  const generatedAt=new Intl.DateTimeFormat('en-US',{timeZone:'America/Chicago',year:'numeric',month:'short',day:'numeric',hour:'numeric',minute:'2-digit',timeZoneName:'short'}).format(new Date());
  const reportPages=[];let page,y,column=0;
  const width=(text,font,size)=>{if(shapes.includes(text[0]))return symbols.widthOfTextAtSize(text[0],size)+width(text.slice(1),font,size);try{return font.widthOfTextAtSize(text,size);}catch{const canvas=document.createElement('canvas'),ctx=canvas.getContext('2d');ctx.font=size+'px Arial,sans-serif';return ctx.measureText(text).width;}};
  async function text(value,x,y,size=9,font=regular){
   if(shapes.includes(value[0])){page.drawText(value[0],{x,y,size,font:symbols,color:black});await text(value.slice(1),x+symbols.widthOfTextAtSize(value[0],size),y,size,font);return;}
   try{font.encodeText(value);page.drawText(value,{x,y,size,font,color:black});}
   catch{const canvas=document.createElement('canvas'),ctx=canvas.getContext('2d'),scale=3;canvas.width=Math.ceil(width(value,font,size)*scale)+6;canvas.height=Math.ceil(size*1.6*scale);ctx.font=(font===bold?'bold ':'')+(size*scale)+'px Arial,sans-serif';ctx.fillStyle='black';ctx.textBaseline='alphabetic';ctx.fillText(value,0,size*scale);const image=await doc.embedPng(canvas.toDataURL('image/png'));page.drawImage(image,{x,y:y-size*.6,width:canvas.width/scale,height:canvas.height/scale});}
  }
  const twoColumns=summary.groups.length>20 && summary.groups.every(group=>width(group.text,bold,9.5)<=88);
  const line=(y,left=16,right=272)=>page.drawLine({start:{x:left,y},end:{x:right,y},thickness:.5,color:black});
  async function newPage(){
   page=doc.addPage([288,432]);reportPages.push(page);column=0;
   await text('GPOP FULFILLMENT',16,414,8,bold);
   await text('PACKING REPORT',16,397,14,bold);
   await text(summary.packages+' matched labels  /  '+summary.groups.length+' sets  /  '+summary.units+' units',16,383,8);
   await text('Generated '+generatedAt+' (Central Time)',16,371,6.5);
   const uncounted=Math.max(0,(options.totalLabels||summary.packages)-summary.packages);
   await text(uncounted?options.totalLabels+' shipping pages; '+uncounted+' need item matching (not counted).':'Based on the shipping labels in this export.',16,360,7);
   line(351);await text('ITEM SET',16,339,8,bold);await text('LABELS',twoColumns?103:237,339,8,bold);if(twoColumns){await text('ITEM SET',150,339,8,bold);await text('LABELS',237,339,8,bold);}line(333);y=320;
  }
  async function nextArea(){if(twoColumns&&column===0){column=1;y=320;}else await newPage();}
  function wrap(value,font=bold,size=9.5,limit=twoColumns?88:206){
   const lines=[];let current='';
   // Preserve arbitrarily long item names without overflowing the label.
   for(const character of value){if(current&&width(current+character,font,size)>limit){lines.push(current.trim());current='';}current+=character;}
   if(current.trim())lines.push(current.trim());return lines;
  }
  await newPage();
  for(const group of summary.groups){
   options.check?.();const lines=wrap(group.text);
   const names=group.items.filter(item=>item.name&&item.name!==item.display&&item.name!=='Unknown item').map(item=>item.name+(item.quantity>1?' x'+item.quantity:'')).join(' + ');
   const nameLines=names?wrap(names,regular,6.5,twoColumns?122:256):[];
   const rowHeight=lines.length*11+nameLines.length*7.5+5;
   if(y-rowHeight<44 && rowHeight<=276)await nextArea();
   for(let index=0;index<lines.length;index++){
    if(y<48){await nextArea();await text('(set continued)',16+column*134,y,7);y-=12;}
    await text(lines[index],16+column*134,y,9.5,bold);
    if(index===0){const count=String(group.packages);await text(count,(twoColumns?(column?270:136):270)-width(count,bold,11),y,11,bold);}
    y-=11;
   }
   for(const value of nameLines){if(y<48)await nextArea();await text(value,16+column*134,y,6.5);y-=7.5;}
   y-=1;line(y+2,16+column*134,twoColumns?(column?272:138):272);y-=4;
  }
  const senders=summarizeSenders(labels);
  async function senderPage(){await newPage();column=0;page.drawRectangle({x:15,y:327,width:258,height:23,color:lib.rgb(1,1,1)});y=338;}
  if(column!==0||y<100)await senderPage();else{column=0;y-=12;}
  await text('TOP SELLERS - BY ITEMS SOLD',16,y,9,bold);y-=12;
  await text('Grouped by sender address. Matched items in this export only.',16,y,6.5);y-=14;
  async function senderHeader(){await text('SENDER ADDRESS',16,y,7,bold);await text('LABELS',206,y,7,bold);await text('UNITS',247,y,7,bold);y-=12;}
  await senderHeader();
  for(const sender of senders.groups){
   options.check?.();const location=[sender.city,sender.state,sender.zip].filter(Boolean).join(' ');
   const address=[sender.name,...sender.lines,location].filter(Boolean).flatMap(value=>wrap(value,regular,7,178));
   const height=address.length*9+7;
   if(y-height<44){await senderPage();await text('TOP SELLERS (continued)',16,y,9,bold);y-=17;await senderHeader();}
   await text(String(sender.packages),218-width(String(sender.packages),regular,9),y,9);
   await text(String(sender.units),270-width(String(sender.units),bold,10),y,10,bold);
   for(let n=0;n<address.length;n++){
    if(y<44){await senderPage();await text('SENDER ADDRESS (continued)',16,y,8,bold);y-=16;}
    await text(address[n],16,y,7,n===0?bold:regular);y-=9;
   }
   y-=7;
  }
  if(senders.unknownPackages){
   if(y<64)await senderPage();
   const note='Unknown sender address: '+senders.unknownUnits+' units / '+senders.unknownPackages+' labels.';
   for(const value of wrap(note,regular,7,256)){await text(value,16,y,7);y-=9;}
  }
  if(!senders.groups.length){if(y<54)await senderPage();await text('No readable sender addresses were available for ranking.',16,y,7);y-=9;}
  for(const [index,current] of reportPages.entries()){
   page=current;await text('REPORT ONLY - NOT A SHIPPING LABEL',16,20,6.5);
   const count=(index+1)+'/'+reportPages.length;await text(count,272-width(count,regular,7),20,7);
  }
  root.GPOPPackingReport.lastReportPages=reportPages.length;
  return {...summary,senders,reportPages:reportPages.length};
 }
 async function build(labels,lib,options){const doc=await lib.PDFDocument.create();doc.setTitle('GPOP packing report');doc.catalog.getOrCreateViewerPreferences().setPrintScaling(lib.PrintScaling.None);await append(doc,labels,lib,options);return doc.save();}
 root.GPOPPackingReport={summarize,summarizeSenders,resolveCodes,markers,compactText,compactLines,append,build};
})(globalThis);
