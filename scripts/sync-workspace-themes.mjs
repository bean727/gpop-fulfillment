// The sandboxed printer embeds its screen styles, so it needs no remote resources.
import fs from 'node:fs/promises';
const source=new URL('../public/depop-tools/index.html',import.meta.url);
const [html,library,designs]=await Promise.all([fs.readFile(source,'utf8'),fs.readFile(new URL('../public/workspace-themes.js',import.meta.url),'utf8'),fs.readFile(new URL('../public/workspace-designs.css',import.meta.url),'utf8')]);
const match=html.match(/const boxPrinterDocument=[^"\n]*"([^"]+)"/);
if(!match)throw Error('Embedded printer document not found');
let printer=Buffer.from(match[1],'base64').toString('utf8');
const start=printer.indexOf('<script>(function(root){'),end=printer.indexOf('</script>',start);
if(start<0||end<0||!printer.includes('<style id="gpop-workspace-designs">'))throw Error('Printer theme boundaries changed; review before syncing');
printer=printer.slice(0,start)+'<script>'+library+printer.slice(end);
printer=printer.replace(/<style id="gpop-workspace-designs">[\s\S]*?<\/style>/,'<style id="gpop-workspace-designs">'+designs+'</style>');
const next=html.slice(0,match.index)+match[0].replace(match[1],Buffer.from(printer).toString('base64'))+html.slice(match.index+match[0].length);
if(next!==html)await fs.writeFile(source,next);
console.log('Printer theme library and screen designs synchronized.');
