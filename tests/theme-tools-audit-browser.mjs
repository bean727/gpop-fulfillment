import fs from 'node:fs/promises';
const {chromium}=await import(process.env.GPOP_PLAYWRIGHT_MODULE||'playwright');
const target='https://gpop-fulfillment.fakeacount77787.workers.dev/depop-tools/index.html';
const browser=await chromium.launch({channel:'chrome',headless:true});
try{
 const page=await browser.newPage({viewport:{width:390,height:844},hasTouch:true,isMobile:true,reducedMotion:'reduce'}),errors=[];page.on('pageerror',e=>errors.push(e.message));
 await page.route('**/*',async route=>{
  if(!['GET','HEAD','OPTIONS'].includes(route.request().method()))return route.abort();
  if(process.env.GPOP_LOCAL_TOOLS==='1'&&route.request().url().endsWith('/depop-tools/pdf-editor.js'))return route.fulfill({status:200,contentType:'text/javascript',body:await fs.readFile('public/depop-tools/pdf-editor.js','utf8')});
  return route.continue();
 });
 await page.goto(target,{waitUntil:'networkidle'});
 const themes=await page.evaluate(()=>GPOPThemes.themes.map(t=>t.id));let checks=0;
 for(const skin of themes)for(const mode of ['light','dark']){
  console.log('Checking nested tools: '+skin+' '+mode);
  await page.goto(target,{waitUntil:'networkidle'});
  await page.evaluate(({skin,mode})=>window.postMessage({type:'gpop:theme',skin,theme:mode,comfort:{simpleVisuals:true,highContrast:true}},location.origin),{skin,mode});
  await page.waitForFunction(({skin,mode})=>document.documentElement.dataset.skin===skin&&document.documentElement.dataset.theme===mode,{skin,mode});
  // Force a new editor instance for every selection to exercise its initial handshake.
  await page.getByRole('tab',{name:'Label Set Editor',exact:true}).click();
  const editor=page.frameLocator('#pdf-editor-frame');await editor.locator('#editor-search').waitFor();
  const state=await editor.locator('html').evaluate(e=>({...e.dataset}));
  if(state.skin!==skin||state.theme!==mode||state.simpleVisuals!=='true'||state.highContrast!=='true')throw Error('Editor reset '+JSON.stringify({skin,mode,state}));
  await page.getByRole('tab',{name:'Box Label Printer',exact:true}).click();
  const printer=page.frameLocator('#box-printer');await printer.locator('#items a').first().waitFor({state:'attached'});
  const pstate=await printer.locator('html').evaluate(e=>({...e.dataset}));
  if(pstate.skin!==skin||pstate.theme!==mode||pstate.simpleVisuals!=='true'||pstate.highContrast!=='true')throw Error('Printer theme mismatch '+JSON.stringify({skin,mode,pstate}));
  const count=await printer.locator('#items a').count();if(count<268)throw Error('Lost listing links for '+skin);
  await printer.locator('#search').fill('W1');await printer.locator('#items .item input[type=checkbox]').check();
  await printer.locator('.preview-area .sheet').waitFor();
  await printer.locator('#search').fill('');
  await page.getByRole('tab',{name:'Shipping Matcher',exact:true}).click();checks++;
 }
 if(errors.length)throw Error(errors.join('\n'));
 console.log(JSON.stringify({themeModeChecks:checks,editorInitialSettings:true,printerSettings:true,listingLinksRetained:true,printerSelection:true,runtimeErrors:0,serverMutations:0}));
}finally{await browser.close();}
