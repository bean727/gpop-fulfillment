(function(root){
 const codeOK=code=>/^[A-Z]{1,3}[0-9]{1,4}$/.test(code);
 const nameOK=name=>typeof name==='string'&&name.trim().length>0&&name.length<=160;
 function update(seed,names={},entries=[],listings={},aliases={}){
  const accepted=Object.fromEntries(Object.entries(names||{}).filter(([code,name])=>codeOK(code)&&nameOK(name)));
  Object.assign(seed.names,accepted);
  seed.aliases=seed.aliases||[];
  for(const entry of entries||[])if(Object.hasOwn(accepted,entry.code)&&typeof entry.description==='string'&&entry.description.trim()&&entry.description.length<=10000&&!seed.aliases.some(row=>row[0]===entry.description&&row[2]===entry.code))seed.aliases.push([entry.description,'',entry.code]);
  for(const [slug,code]of Object.entries(listings||{}))if(/^[A-Za-z0-9_-]{1,200}$/.test(slug)&&Object.hasOwn(seed.names,code))seed.listings[slug]=code;
  return {names:accepted,entries:(Array.isArray(entries)?entries:[]).filter(entry=>codeOK(entry.code)&&nameOK(accepted[entry.code]||entry.name)).map(entry=>({code:entry.code,name:accepted[entry.code]||entry.name,category:typeof entry.category==='string'?entry.category.slice(0,80):'General',description:typeof entry.description==='string'?entry.description.slice(0,10000):'',review:false})),aliases:Object.fromEntries(Object.entries(aliases||{}).filter(([code,target])=>Object.hasOwn(seed.names,code)&&Object.hasOwn(seed.names,target)))};
 }
 function updatePrinter(items,entries,names={}){
  for(const entry of entries||[]){if(!codeOK(entry.code)||!nameOK(names[entry.code]||entry.name))continue;const found=items.find(item=>item.code===entry.code);if(found){found.name=names[entry.code]||entry.name;found.category=entry.category||found.category;}else items.push({...entry,name:names[entry.code]||entry.name,review:false});}
 }
 root.GPOPCatalogSync={update,updatePrinter};
})(globalThis);
