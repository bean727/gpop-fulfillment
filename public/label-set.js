(function(root){
 const normalize=value=>String(value??'').normalize('NFKD').replace(/\p{M}/gu,'').toLowerCase().trim();
 function visible(labels,{query='',code='',removed=false}={}){
  const terms=normalize(query).split(/\s+/).filter(Boolean);
  return labels.filter(label=>{
   if(!!label.editorRemoved!==removed)return false;
   if(code==='?'&&label.items.length)return false;
   if(code&&code!=='?'&&!label.items.some(item=>(item.catalogCode||item.sku)===code))return false;
   const text=normalize([label.source.name,label.n,label.info.name,label.info.tracking,...label.items.flatMap(item=>[item.catalogCode,item.sku,item.workspaceName,item.desc]),...(label.info.lines||[])].join(' '));
   return terms.every(term=>text.includes(term));
  });
 }
 function exportable(labels,selected){return labels.filter(label=>!label.editorRemoved&&(!selected||selected.has(label.id)));}
 root.GPOPLabelSet={visible,exportable};
})(globalThis);
