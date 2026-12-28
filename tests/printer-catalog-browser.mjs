import fs from 'node:fs/promises';
const {chromium}=await import(process.env.GPOP_PLAYWRIGHT_MODULE||'playwright');
const target='https://gpop-fulfillment.fakeacount77787.workers.dev/depop-tools/index.html';
const browser=await chromium.launch({channel:'chrome',headless:true});
try{
 const context=await browser.newContext({viewport:{width:390,height:844},hasTouch:true,isMobile:true});
 const page=await context.newPage(),errors=[];
 page.on('pageerror',error=>errors.push(error.message));
 await page.route('**/*',async route=>{
  if(!['GET','HEAD','OPTIONS'].includes(route.request().method()))return route.abort();
  if(process.env.GPOP_LOCAL_TOOLS==='1'&&route.request().url()===target)return route.fulfill({status:200,contentType:'text/html',body:await fs.readFile('public/depop-tools/index.html','utf8')});
  return route.continue();
 });
 await page.goto(target,{waitUntil:'networkidle'});
 await page.getByRole('tab',{name:'Box Label Printer',exact:true}).click();
 const printer=page.frameLocator('#box-printer');
 await printer.locator('#items a').first().waitFor({state:'attached'});
 const linkCount=await printer.locator('#items a').count();
 if(linkCount<268)throw Error('Original listing map did not reach the printer: '+linkCount);
 const first=printer.locator('#items .item').filter({has:printer.locator('.code-chip',{hasText:/^W1$/})});
 await first.getByText('Original Depop listings',{exact:true}).click();
 if(!await first.locator('a').first().isVisible())throw Error('Listing link is not visible after expanding');
 const href=await first.locator('a').first().getAttribute('href');
 if(!href?.startsWith('https://www.depop.com/products/'))throw Error('Unexpected listing destination');
 await page.evaluate(()=>applyWorkspaceCatalog({W1:'Fixture renamed watch',W41:'Fixture new watch'},true,undefined,{},[{code:'W41',name:'Fixture new watch',category:'Watches',description:'Fixture only'}],{'fixture-new-watch':'W41'}));
 await printer.getByText('Fixture renamed watch',{exact:true}).waitFor();
 await printer.getByText('Fixture new watch',{exact:true}).waitFor();
 const added=printer.locator('#items .item').filter({has:printer.locator('.code-chip',{hasText:/^W41$/})});
 await added.getByText('Original Depop listings',{exact:true}).click();
 if(await added.locator('a').first().getAttribute('href')!=='https://www.depop.com/products/fixture-new-watch/')throw Error('New listing did not synchronize');
 if(errors.some(message=>/GPOPCatalogSync|updatePrinter/.test(message)))throw Error(errors.join('\n'));
 console.log(JSON.stringify({mode:process.env.GPOP_LOCAL_TOOLS==='1'?'local-tool-in-isolated-browser':'live',originalListingLinks:linkCount,originalLinkVisible:true,renameSynchronized:true,newItemAndListing:true,catalogErrors:0,serverMutations:0}));
}finally{await browser.close();}
