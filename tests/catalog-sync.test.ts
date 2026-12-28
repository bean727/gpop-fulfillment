import{readFileSync}from'node:fs';import{expect,it}from'vitest';
const root:any={};new Function('globalThis',readFileSync(new URL('../public/catalog-sync.js',import.meta.url),'utf8'))(root);
it('syncs products created after the original printer catalog and keeps names and links current',()=>{
 const seed={names:{W1:'Existing'},listings:{legacy:'W1'}},printer:any[]=[{code:'W1',name:'Existing',category:'Watches'}];
 const state=root.GPOPCatalogSync.update(seed,{W41:'New watch'},[{code:'W41',name:'New watch',category:'Watches'}],{'new-watch':'W41'},{W41:'W41'});
 expect(seed.names).toEqual({W1:'Existing',W41:'New watch'});expect(seed.listings).toEqual({legacy:'W1','new-watch':'W41'});
 root.GPOPCatalogSync.updatePrinter(printer,state.entries,state.names);expect(printer.filter(row=>row.code==='W41')).toHaveLength(1);
 const changed=root.GPOPCatalogSync.update(seed,{W41:'Updated watch'},state.entries,{},state.aliases);root.GPOPCatalogSync.updatePrinter(printer,changed.entries,changed.names);
 expect(printer.find(row=>row.code==='W41').name).toBe('Updated watch');expect(printer).toHaveLength(2);
});

it('adds product descriptions as matching aliases for new Depop CSV sales',()=>{
 const seed:any={names:{},listings:{},aliases:[]};const entry={code:'W41',name:'Gold watch',category:'Watches',description:'Round gold analog bracelet watch'};
 root.GPOPCatalogSync.update(seed,{W41:entry.name},[entry]);root.GPOPCatalogSync.update(seed,{W41:entry.name},[entry]);
 expect(seed.aliases).toEqual([[entry.description,'','W41']]);
});

// The printer runs in an isolated document, so testing the parent library alone is insufficient.
it('includes the current catalog helper in the isolated printer before catalog messages arrive',()=>{
 const html=readFileSync(new URL('../public/depop-tools/index.html',import.meta.url),'utf8');
 const encoded=html.match(/const boxPrinterDocument=[^"\n]*"([^"\n]+)"/);
 expect(encoded).not.toBeNull();
 const printer=Buffer.from(encoded![1],'base64').toString('utf8');
 const helper=readFileSync(new URL('../public/catalog-sync.js',import.meta.url),'utf8');
 const normalizedPrinter=printer.replaceAll('\r\n','\n'),normalizedHelper=helper.replaceAll('\r\n','\n');
 expect(normalizedPrinter).toContain('<script>'+normalizedHelper+'</script>');
 expect(printer.match(/root\.GPOPCatalogSync\s*=/g)).toHaveLength(1);
 expect(normalizedPrinter.indexOf(normalizedHelper)).toBeLessThan(normalizedPrinter.indexOf('GPOPCatalogSync.updatePrinter'));
});
