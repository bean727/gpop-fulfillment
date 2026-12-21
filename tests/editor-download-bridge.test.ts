import {readFileSync} from 'node:fs';
import {runInNewContext} from 'node:vm';
import {expect,it,vi} from 'vitest';
it('starts editor downloads through the containing tool and rejects messages from other windows',()=>{
 const handlers:Function[]=[];const downloads=vi.fn(),ack=vi.fn();
 const frame={contentWindow:{postMessage:ack},addEventListener:vi.fn(),style:{}};
 const elements:any={'pdf-editor-frame':frame,'editor-upload-file':{},'editor-upload-drop':{}};
 const context:any={pdfEditorMode:false,$:(id:string)=>elements[id],window:{addEventListener:(_type:string,fn:Function)=>handlers.push(fn)},parent:{},document:{documentElement:{dataset:{theme:'light'}}},location:{href:'https://example.test/depop-tools/'},ArrayBuffer,download:downloads};
 runInNewContext(readFileSync(new URL('../public/depop-tools/pdf-editor.js',import.meta.url),'utf8'),context);
 const bytes=new ArrayBuffer(8),data={type:'gpop:editor-download',id:'one',bytes};
 for(const handler of handlers)handler({source:{},data});expect(downloads).not.toHaveBeenCalled();
 for(const handler of handlers)handler({source:frame.contentWindow,data});
 expect(downloads).toHaveBeenCalledExactlyOnceWith(bytes,'gpop-edited-label-set.pdf','application/pdf');
 expect(ack).toHaveBeenCalledWith({type:'gpop:editor-downloaded',id:'one',error:''},'*');
});
