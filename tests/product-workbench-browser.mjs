import fs from 'node:fs/promises';
const {chromium}=await import(process.env.GPOP_PLAYWRIGHT_MODULE||'playwright');
const {createServer}=await import('../node_modules/vite/dist/node/index.js');
const server=await createServer({server:{host:'127.0.0.1',port:5191,strictPort:true}});await server.listen();
const browser=await chromium.launch({channel:'chrome',headless:true});
const page=await browser.newPage({viewport:{width:390,height:844}});
page.on('pageerror',error=>console.log('PAGE ERROR:',error.message));
try{
await page.goto('http://127.0.0.1:5191/tests/product-workbench-browser.html');
await page.getByLabel('Product name',{exact:true}).fill('Gold bracelet watch');
await page.getByRole('button',{name:'Use suggested category: Watches'}).click();
await page.getByLabel('Description',{exact:true}).fill('A watch for smoke testing.');
await page.getByLabel('Tags (optional)').fill('gold, classic');
const image=await page.evaluate(()=>{const canvas=document.createElement('canvas');canvas.width=800;canvas.height=1000;const context=canvas.getContext('2d');context.fillStyle='#dcae32';context.fillRect(0,0,800,1000);context.fillStyle='#222';context.fillRect(200,300,400,400);return canvas.toDataURL('image/png').split(',')[1];});
const chooser=page.locator('input[type=file][multiple]');
await chooser.setInputFiles([{name:'photo-one.png',mimeType:'image/png',buffer:Buffer.from(image,'base64')},{name:'photo-two.png',mimeType:'image/png',buffer:Buffer.from(image,'base64')}]);
await page.getByRole('button',{name:'Add cropped photo',exact:true}).click();
await page.getByRole('button',{name:'Add cropped photo',exact:true}).click();
await page.getByRole('button',{name:'Move photo 2 earlier',exact:true}).click();
await page.getByRole('button',{name:'Edit crop',exact:true}).first().click();
await page.getByRole('button',{name:'Add cropped photo',exact:true}).click();
await page.getByRole('button',{name:'Save draft',exact:true}).click();
await page.reload();
await page.getByRole('button',{name:'Restore draft',exact:true}).click();
if(await page.getByLabel('Product name',{exact:true}).inputValue()!=='Gold bracelet watch')throw Error('Draft name was lost');
if(await page.getByRole('button',{name:'Edit crop',exact:true}).count()!==2)throw Error('Draft photos were lost');
await page.getByRole('button',{name:'Preview as seller',exact:true}).click();
await fs.mkdir('.local-checks',{recursive:true});
await page.screenshot({path:'.local-checks/product-workbench-mobile.png',fullPage:true});
await page.getByRole('button',{name:'Save product',exact:true}).click();
await page.waitForFunction(()=>window.didSave===true);
await page.evaluate(()=>document.documentElement.dataset.textSize='larger');
if(await page.evaluate(()=>document.documentElement.scrollWidth>innerWidth))throw Error('Large text causes horizontal overflow');
console.log(JSON.stringify(await page.evaluate(()=>({saved:window.saved,overflow:document.documentElement.scrollWidth>innerWidth}))));
}finally{await browser.close();await server.close();}

