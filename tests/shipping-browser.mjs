import path from 'node:path';import fs from 'node:fs/promises';import * as PDFLib from 'pdf-lib';
const {chromium}=await import(process.env.GPOP_PLAYWRIGHT_MODULE||'playwright');const {createServer}=await import('../node_modules/vite/dist/node/index.js');
const server=await createServer({server:{host:'127.0.0.1',port:5191,strictPort:true},plugins:[{name:'isolated-shipping-api',enforce:'pre',load(id){if(path.normalize(id)===path.resolve('src/api.ts'))return `export const configured=false,needsPasswordFlow=false,invitationFunction='test';export const authPersistence={choose(){},remembered(){return true;}};export const db={auth:{async getSession(){return {data:{session:{access_token:'isolated-test-session'}},error:null};}}};export async function read(){return [];}export async function command(){return {};}export async function signedLabel(){return '';}export async function upload(bucket,file){window.uploadedFiles??=[];window.uploadedFiles.push(file.name);return 'test/'+file.name;}`;}}]});await server.listen();
const browser=await chromium.launch({channel:'chrome',headless:true});
try{
 const page=await browser.newPage({viewport:{width:390,height:844}});page.on('pageerror',e=>console.log('PAGE ERROR:',e.message));page.on('console',message=>{if(message.type()==='error')console.log('CONSOLE:',message.text());});page.on('response',response=>{if(response.status()>=400)console.log('HTTP',response.status(),response.url());});
 const pdf=await PDFLib.PDFDocument.create();pdf.addPage([288,432]).drawText('Test shipping label',{x:15,y:400});const bytes=await pdf.save();
 await page.route('**/api/label-link',route=>route.fulfill({status:200,contentType:'application/pdf',headers:{'Content-Disposition':'inline; filename="link-only.pdf"'},body:Buffer.from(bytes)}));
 await page.goto('http://127.0.0.1:5191/tests/shipping-browser.html');
 
 await page.getByLabel(/^Product & variant/).selectOption('watch');await page.getByRole('button',{name:'Save favorite',exact:true}).click();
 await page.getByRole('button',{name:'Add another item',exact:true}).click();await page.getByLabel(/^Product & variant for item 2/).selectOption('chain');
 await page.getByText('Save this bundle for next time',{exact:true}).click();await page.getByLabel('Bundle name',{exact:true}).fill('Watch + chain');await page.getByRole('button',{name:'Save bundle preset',exact:true}).click();
 await page.locator('.bundle-item > summary').click();if(await page.getByLabel(/^Product & variant for item 2/).isVisible())throw Error('Bundle card did not collapse');await page.locator('.bundle-item > summary').click();
 await page.getByRole('button',{name:'Continue',exact:true}).click();
 await page.getByRole('group',{name:'Quick quantities for item 1',exact:true}).getByRole('button',{name:'5',exact:true}).click();if(await page.locator('input[type=number]').nth(0).inputValue()!=='5')throw Error('Quick quantity did not update item 1');
 await page.locator('input[type=number]').nth(0).fill('2');await page.locator('input[type=number]').nth(1).fill('3');
 await page.getByRole('button',{name:'Save shipping draft',exact:true}).click();await page.reload();await page.getByRole('button',{name:'Restore shipping draft',exact:true}).click();
 await page.getByRole('button',{name:'Continue',exact:true}).click();
 if(await page.locator('input[type=number]').nth(0).inputValue()!=='2')throw Error('Primary quantity was not recovered');
 if(await page.locator('input[type=number]').nth(1).inputValue()!=='3')throw Error('Bundle quantity was not recovered');
 if(await page.getByRole('button',{name:'Add another item',exact:true}).count())throw Error('Add another item appeared after step 1');
 await page.getByRole('button',{name:'Continue',exact:true}).click();
 await page.getByLabel('Or paste a Vinted label link',{exact:true}).fill('https://svc-shipping-labels.s3.eu-central-1.amazonaws.com/test');await page.getByRole('button',{name:'Import PDF from link',exact:true}).click();
 await page.getByText(/Label imported and ready/).waitFor();
 if(await page.locator('input[type=file]').evaluateAll(inputs=>inputs.some(input=>input.files.length)))throw Error('Link test unexpectedly has a selected file');
 await page.getByRole('button',{name:'Continue',exact:true}).click();await page.getByRole('combobox',{name:/^Marketplace/}).selectOption('Depop');await page.getByRole('button',{name:'Continue',exact:true}).click();
 await fs.mkdir('.local-checks',{recursive:true});await page.screenshot({path:'.local-checks/shipping-review-mobile.png',fullPage:true});
 await page.getByRole('button',{name:/Submit.*fulfillment|Submit.*request/i}).click();await page.waitForFunction(()=>window.didSubmit);
 const result=await page.evaluate(()=>({payload:window.submittedPayload,uploads:window.uploadedFiles,overflow:document.documentElement.scrollWidth>innerWidth}));
 if(result.payload.items.map(item=>item.quantity).join(',')!=='2,3'||result.payload.labels.length!==1)throw Error('Submission did not preserve bundle or link label');console.log(JSON.stringify(result));
}finally{await browser.close();await server.close();}

