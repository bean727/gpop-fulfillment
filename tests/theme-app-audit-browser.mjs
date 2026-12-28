import path from 'node:path';
import fs from 'node:fs/promises';
const {webkit}=await import(process.env.GPOP_PLAYWRIGHT_MODULE||'playwright');
const {createServer}=await import('../node_modules/vite/dist/node/index.js');
const fixture=await fs.readFile('tests/convenience-app-browser.mjs','utf8');
const originalMock=fixture.match(/const mock = `([\s\S]*?)`;/)?.[1];
const mock=originalMock?.replace("async rpc(name){","async rpc(name){if(name==='weekly_sales_report')return {data:{week_start:'2026-12-21',week_end:'2026-12-27',orders:0,items:[]},error:null};if(name==='weekly_sales_insights')return {data:{weeks:[],sellers:[],unassigned_orders:0},error:null};if(name==='label_share_settings')return {data:null,error:{message:'Sharing unavailable in isolated fixture'}};");
if(!mock)throw Error('Existing isolated account fixture not found');
const server=await createServer({server:{host:'127.0.0.1',port:5191,strictPort:true},plugins:[{name:'isolated-theme-audit',enforce:'pre',load(id){if(path.normalize(id)===path.resolve('src/api.ts'))return mock;}}]});
await server.listen();const browser=await webkit.launch({headless:true});
try{
 const context=await browser.newContext({viewport:{width:390,height:844},isMobile:true,hasTouch:true,reducedMotion:'reduce'});
 const page=await context.newPage(),errors=[],failures=[];page.on('pageerror',e=>errors.push(e.message));
 await page.goto('http://127.0.0.1:5191/tests/convenience-app-browser.html#Settings');
 await page.getByRole('heading',{name:'Appearance',exact:true}).waitFor();
 const themes=(await page.evaluate(()=>GPOPThemes.themes.map(t=>({id:t.id,name:t.name})))).filter(t=>!process.env.GPOP_AUDIT_SKIN||t.id===process.env.GPOP_AUDIT_SKIN);
 let checked=0;
 const routes={admin:['Overview','Products','Inventory','Sellers','Payment Verification','Credit Requests','Fulfillment','Activity Logs','Reports','Depop Tools','Settings'],seller:['Dashboard','Browse Products','My Credits','Credit Requests','Submit Shipping Label','My Orders','Activity','Depop Tools','Settings']};
 for(const role of ['admin','seller']){
  if(role==='seller'){await page.evaluate(()=>window.fixtureSignIn('10000000-0000-0000-0000-000000000002'));await page.waitForFunction(()=>location.hash==='#Dashboard');}
  for(const {id,name}of themes)for(const mode of ['light','dark']){
   await page.evaluate(({id,mode})=>{localStorage.setItem('gpop-workspace-theme',id);localStorage.setItem('gpop-appearance',mode);window.dispatchEvent(new StorageEvent('storage',{key:'gpop-workspace-theme'}));window.dispatchEvent(new StorageEvent('storage',{key:'gpop-appearance'}));},{id,mode});
   await page.waitForFunction(({id,mode})=>document.documentElement.dataset.skin===id&&document.documentElement.dataset.theme===mode,{id,mode});
   for(const route of routes[role]){
    await page.evaluate(route=>location.hash=route,route);await page.locator('.page-heading h1').filter({hasText:route==='Dashboard'?'Welcome':route}).waitFor();
    for(const size of [{width:390,height:844},{width:1280,height:900}]){
     await page.setViewportSize(size);
     const issues=await page.evaluate(async()=>{
      await new Promise(r=>requestAnimationFrame(()=>requestAnimationFrame(r)));
      const issues=[];if(document.documentElement.scrollWidth>innerWidth+1)issues.push('horizontal page overflow');
      for(const el of document.querySelectorAll('button,a,input,select,textarea')){
       if(el.closest('[hidden],.sidebar:not(.open)')&&innerWidth<761)continue;
       const r=el.getBoundingClientRect(),s=getComputedStyle(el);if(!r.width||!r.height||s.visibility==='hidden'||s.display==='none'||el.disabled)continue;
       if(el.tagName==='BUTTON'&&!el.matches('.account-trigger')&&el.textContent.trim()&&parseFloat(s.fontSize)<11.9)issues.push('unreadably small action: '+el.textContent.trim().slice(0,35));
       if((el.tagName==='INPUT'||el.tagName==='SELECT'||el.tagName==='TEXTAREA')&&innerWidth<761&&!['checkbox','radio','range','file','hidden'].includes(el.type)&&parseFloat(s.fontSize)<15.9)issues.push('phone input zoom risk: '+(el.getAttribute('aria-label')||el.name));
      }
      return [...new Set(issues)];
     });checked++;if(issues.length){const failure={role,theme:name,mode,route,width:size.width,issues};if(failures.length<2)console.log(JSON.stringify(failure));failures.push(failure);}
    }
   }
  }
  console.log(JSON.stringify({role,checked,failures:failures.length}));
  await fs.writeFile('.local-checks/theme-app-audit.json',JSON.stringify({checked,failures,errors},null,2));
 }
 console.log(JSON.stringify({checked,themes:themes.length,roles:2,widths:2,failures:failures.slice(0,8),failureCount:failures.length,errors},null,2));
 if(failures.length||errors.length)throw Error('Theme app audit found failures');
}finally{await browser.close();await server.close();}
