// The sandboxed printer embeds its screen styles, so it needs no remote resources.
import fs from 'node:fs/promises';
const source=new URL('../public/depop-tools/index.html',import.meta.url);
const [html,library,designs,catalogLibrary]=await Promise.all([fs.readFile(source,'utf8'),fs.readFile(new URL('../public/workspace-themes.js',import.meta.url),'utf8'),fs.readFile(new URL('../public/workspace-designs.css',import.meta.url),'utf8'),fs.readFile(new URL('../public/catalog-sync.js',import.meta.url),'utf8')]);
const match=html.match(/const boxPrinterDocument=[^"\n]*"([^"]+)"/);
if(!match)throw Error('Embedded printer document not found');
let printer=Buffer.from(match[1],'base64').toString('utf8');
if(!printer.includes('<style id="gpop-workspace-designs">')||!printer.includes('</head>'))throw Error('Printer theme boundaries changed; review before syncing');
// Remove every older copy: a later legacy copy would otherwise overwrite the new API.
let removed=0;
printer=printer.replace(/<script>([\s\S]*?)<\/script>/g,(whole,body)=>{if(/root\.GPOPThemes\s*=/.test(body)){removed++;return '';}return whole;});
if(!removed)throw Error('Printer theme library not found; review before syncing');
// The opaque-origin printer has its own global scope; parent helpers are unavailable.
printer=printer.replace(/<script>([\s\S]*?)<\/script>/g,(whole,body)=>/root\.GPOPCatalogSync\s*=/.test(body)?'':whole);
printer=printer.replace('</head>','<script>'+library+'</script><script>'+catalogLibrary+'</script></head>');
printer=printer.replace(/<style id="gpop-workspace-designs">[\s\S]*?<\/style>/,'<style id="gpop-workspace-designs">'+designs+'</style>');
const next=html.slice(0,match.index)+match[0].replace(match[1],Buffer.from(printer).toString('base64'))+html.slice(match.index+match[0].length);
if(next!==html)await fs.writeFile(source,next);
console.log('Printer theme library and screen designs synchronized.');
