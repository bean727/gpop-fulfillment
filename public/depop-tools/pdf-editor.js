/* A separate editing session: never sends order completion or weekly-sales messages. */
if(pdfEditorMode){
 document.querySelector('.app-tabs').hidden=true;
 for(const child of [...$('shipping-tool').children])child.hidden=true;
 const editor=create('section');editor.id='pdf-editor';
 editor.innerHTML=`<h2>Label Set Editor</h2><p>Open an already matched PDF to find labels by item and remove the ones you don’t need. Shipping pages and their printed text stay unchanged.</p>
 <label class="drop"><strong>Open matched PDF</strong><small>Choose a PDF, or drop it here. You can add more PDFs to this set.</small><input id="editor-file" type="file" accept="application/pdf,.pdf"></label>
 <div id="editor-progress"></div><div id="editor-stats" class="stats"></div>
 <div class="controls uploads"><input id="editor-search" type="search" aria-label="Search labels by item or recipient" placeholder="Search item, code, recipient or tracking"><select id="editor-item" aria-label="Filter labels by item"><option value="">All items</option></select><label><input id="editor-removed" type="checkbox"> Show removed labels</label></div>
 <div class="controls uploads"><button id="editor-select">Select all shown</button><button id="editor-unselect">Clear selection</button><button id="editor-remove">Remove selected</button><button id="editor-restore" hidden>Restore selected</button></div>
 <p id="editor-count" role="status"></p><p class="muted">Bundles appear under each item they contain. Removing a label removes its whole shipping page. Removed labels can be restored in this session.</p>
 <div class="scroll"><table><thead><tr><th>Select</th><th>Label</th><th>Recipient</th><th>Items</th><th>Actions</th></tr></thead><tbody id="pdf-editor-list"></tbody></table></div>
 <div class="controls uploads"><button class="primary" id="editor-download">Download remaining PDF</button><button id="editor-download-selected">Download selected PDF</button></div><label><input id="editor-report" type="checkbox"> Add a refreshed packing report</label><p class="muted">Old packing-report pages are skipped. A refreshed report requires readable item matches for every included label. Downloads here don’t change fulfillment orders or weekly sales.</p>`;
 $('shipping-tool').append(editor);
 $('clear').textContent='Clear editor session';editor.querySelector('h2').after($('clear'));
 $('editor-progress').append($('dependencies'),$('activity'),$('progress-row'),$('issues'));
 for(const id of ['dependencies','activity'])$(id).hidden=false;
 const preview=create('dialog');preview.id='editor-preview';preview.innerHTML='<div class="row spread"><h2 id="editor-preview-title">Label preview</h2><button id="editor-preview-close">Close</button></div><p id="editor-preview-status" role="status"></p><canvas id="editor-preview-canvas" style="display:block;max-width:100%;height:auto;margin:auto;background:white"></canvas>';
 document.body.append(preview);
 $('editor-preview-close').onclick=()=>preview.close();
 $('editor-file').onchange=event=>{const file=event.target.files[0];event.target.value='';void importEditorPDF(file);};
 const drop=$('editor-file').closest('label');
 if(location.href==='about:srcdoc')drop.hidden=true;
 drop.ondragover=event=>event.preventDefault();drop.ondrop=event=>{event.preventDefault();const file=event.dataTransfer.files[0];if(file && /\.pdf$/i.test(file.name))void importEditorPDF(file);else $('activity').textContent='Choose a PDF file.';};
 for(const id of ['editor-search','editor-item','editor-removed'])$(id).addEventListener('input',renderPDFEditor);
 $('editor-select').onclick=()=>{for(const label of editorVisible())data.selected.add(label.id);renderPDFEditor();};
 $('editor-unselect').onclick=()=>{data.selected.clear();renderPDFEditor();};
 for(const [id,removed] of [['editor-remove',true],['editor-restore',false]])$(id).onclick=()=>{if(operation)return;for(const label of data.labels)if(data.selected.has(label.id))label.editorRemoved=removed;data.selected.clear();renderPDFEditor();};
 $('editor-download').onclick=()=>void downloadEditorPDF(false);
 $('editor-download-selected').onclick=()=>void downloadEditorPDF(true);
 document.body.style.visibility='';
 renderPDFEditor();
 if(parent!==window)parent.postMessage({type:'gpop:editor-ready'},'*');
 window.addEventListener('message',event=>{if(event.source!==parent||event.data?.type!=='gpop:editor-file'||!(event.data.bytes instanceof ArrayBuffer)||typeof event.data.name!=='string')return;void importEditorPDF(new File([event.data.bytes],event.data.name,{type:'application/pdf'}));});
}
function editorVisible(){return GPOPLabelSet.visible(data.labels,{query:$('editor-search').value,code:$('editor-item').value,removed:$('editor-removed').checked});}
function renderPDFEditor(){
 if(!pdfEditorMode||!$('pdf-editor-list'))return;
 const itemSelect=$('editor-item'),previous=itemSelect.value;
 const codes=[...new Set(data.labels.flatMap(label=>label.items.map(item=>item.catalogCode||item.sku)).filter(Boolean))].sort((a,b)=>a.localeCompare(b,undefined,{numeric:true}));
 itemSelect.replaceChildren(new Option('All items',''),new Option('Unreadable / no item match','?'),...codes.map(code=>new Option(code+' — '+(catalogDisplayName(code)||code),code)));
 itemSelect.value=[...itemSelect.options].some(option=>option.value===previous)?previous:'';
 const shown=editorVisible(),remaining=GPOPLabelSet.exportable(data.labels),selected=GPOPLabelSet.exportable(data.labels,data.selected),removed=data.labels.filter(label=>label.editorRemoved);
 $('editor-stats').replaceChildren(...Object.entries({'Labels opened':data.labels.length,'Remaining':remaining.length,'Removed':removed.length,'Selected':data.selected.size}).map(([name,count])=>{const tile=create('div','','stat');tile.append(create('b',count),create('small',name));return tile;}));
 $('editor-count').textContent=shown.length+' shown · '+data.selected.size+' selected · '+remaining.length+' shipping pages remaining';
 const rows=shown.map(label=>{
  const row=create('tr'),cell=create('td'),check=create('input');check.type='checkbox';check.checked=data.selected.has(label.id);check.disabled=!!operation;check.setAttribute('aria-label','Select '+(label.info.name||label.source.name)+' page '+label.n);check.onchange=()=>{check.checked?data.selected.add(label.id):data.selected.delete(label.id);renderPDFEditor();};cell.append(check);
  const items=label.items.map(item=>(item.catalogCode||item.sku)+' — '+(catalogDisplayName(item.catalogCode||item.sku)||item.desc)+(item.quantity>1?' × '+item.quantity:''));
  row.append(cell,create('td',label.source.name+' · p. '+label.n),create('td',label.info.name||'Unknown recipient'),create('td',items.join('\n')||'No readable item match — search label text or preview'));
  const actions=create('td'),buttons=create('div','','controls');buttons.append(action('Preview',()=>void previewEditorLabel(label)),action(label.editorRemoved?'Restore':'Remove',()=>{if(operation)return;label.editorRemoved=!label.editorRemoved;data.selected.delete(label.id);renderPDFEditor();}));actions.append(buttons);row.append(actions);return row;
 });
 if(!rows.length){const row=create('tr'),cell=create('td',data.labels.length?'No labels match this filter.':'Open a matched PDF to see its shipping labels.');cell.colSpan=5;row.append(cell);rows.push(row);}
 $('pdf-editor-list').replaceChildren(...rows);
 $('editor-remove').hidden=$('editor-removed').checked;$('editor-restore').hidden=!$('editor-removed').checked;
 for(const id of ['editor-remove','editor-restore','editor-unselect'])$(id).disabled=!!operation||!data.selected.size;
 $('editor-select').disabled=!!operation||!shown.length;
 $('editor-file').disabled=!!operation;
 if(parent!==window)parent.postMessage({type:'gpop:editor-busy',busy:!!operation},'*');
 $('editor-download').disabled=!!operation||!remaining.length;
 $('editor-download-selected').disabled=!!operation||!selected.length;
}
async function previewEditorLabel(label){
 const dialog=$('editor-preview'),canvas=$('editor-preview-canvas');$('editor-preview-title').textContent=label.source.name+' · page '+label.n;$('editor-preview-status').textContent='Loading preview…';dialog.showModal();
 try{const page=await label.source.doc.getPage(label.n),viewport=page.getViewport({scale:Math.min(2,1000/page.getViewport({scale:1}).width)});canvas.width=Math.ceil(viewport.width);canvas.height=Math.ceil(viewport.height);await page.render({canvasContext:canvas.getContext('2d'),viewport,background:'#fff'}).promise;$('editor-preview-status').textContent='Original printed label';}catch(error){$('editor-preview-status').textContent=error.message;}
}
async function downloadEditorPDF(onlySelected){
 if(operation)return;
 const labels=GPOPLabelSet.exportable(data.labels,onlySelected?data.selected:null),includeReport=$('editor-report').checked;
 if(!labels.length)return;
 if(includeReport&&labels.some(label=>!label.items.length||label.editorItemReview)){$('activity').textContent='Some included labels have no readable items. Turn off the refreshed report to download their original pages.';return;}
 await run(async op=>{
  const lib=ensure('PDFLib','pdf-lib'),doc=await lib.PDFDocument.create(),sources=new Map();doc.setTitle('GPOP edited label set');doc.catalog.getOrCreateViewerPreferences().setPrintScaling(lib.PrintScaling.None);
  for(const [index,label] of labels.entries()){cancelled(op);working('Preparing label '+(index+1)+' of '+labels.length+'…',index,labels.length);await tick();if(!sources.has(label.source))sources.set(label.source,await lib.PDFDocument.load(label.source.bytes));const [page]=await doc.copyPages(sources.get(label.source),[label.n-1]);doc.addPage(page);}
  if(includeReport)await GPOPPackingReport.append(doc,labels,lib,{canonical:canonicalCode,name:catalogName,totalLabels:labels.length,check:()=>cancelled(op)});
  const bytes=await doc.save();cancelled(op);await saveEditorPDF(bytes);$('activity').textContent=labels.length+' shipping label(s) ready to download'+(includeReport?' with a refreshed packing report.':'.');
 });
}
// Keep catalog names current without sharing imported files, selections, or download actions.
if(!pdfEditorMode){
 const editorFrame=$('pdf-editor-frame'),upload=$('editor-upload-file');
 const sendFile=async file=>{if(!file||upload.disabled)return;if(!/\.pdf$/i.test(file.name)){upload.value='';return;}upload.disabled=true;try{const bytes=await file.arrayBuffer();editorFrame.contentWindow.postMessage({type:'gpop:editor-file',name:file.name,bytes},'*',[bytes]);}catch{upload.disabled=false;}};
 upload.onchange=event=>{const file=event.target.files[0];event.target.value='';void sendFile(file);};
 $('editor-upload-drop').ondragover=event=>event.preventDefault();$('editor-upload-drop').ondrop=event=>{event.preventDefault();void sendFile(event.dataTransfer.files[0]);};
 const sendEditorCatalog=()=>editorFrame.contentWindow?.postMessage({type:'gpop:catalog',names:workspaceCatalogNames,entries:workspaceCatalogEntries,listings:defaultCatalog.listings,aliases:workspaceCodeAliases,editable:false},'*');
 const sendEditorTheme=()=>editorFrame.contentWindow?.postMessage({type:'gpop:theme',theme:document.documentElement.dataset.theme,skin:document.documentElement.dataset.skin,comfort:{simpleVisuals:document.documentElement.dataset.simpleVisuals==='true',highContrast:document.documentElement.dataset.highContrast==='true'}},'*');
 editorFrame.addEventListener('load',()=>{sendEditorCatalog();sendEditorTheme();if(parent!==window)parent.postMessage({type:'gpop:get-viewport'},'*');});
 window.addEventListener('message',event=>{
  if(event.source===parent&&['gpop:theme','gpop:viewport'].includes(event.data?.type))editorFrame.contentWindow?.postMessage(event.data,'*');
  if(event.source!==editorFrame.contentWindow)return;
  if(event.data?.type==='gpop:editor-download'&&event.data.bytes instanceof ArrayBuffer&&event.data.bytes.byteLength<=150*1024*1024){
   let error='';try{download(event.data.bytes,'gpop-edited-label-set.pdf','application/pdf');}catch(failure){error=failure.message;}
   editorFrame.contentWindow.postMessage({type:'gpop:editor-downloaded',id:event.data.id,error},'*');
  }
  if(event.data?.type==='gpop:editor-ready')upload.disabled=false;
  if(event.data?.type==='gpop:editor-busy')upload.disabled=event.data.busy===true;
  if(event.data?.type==='gpop:tools-height'&&Number.isFinite(event.data.height)&&event.data.height>0&&event.data.height<1000000)editorFrame.style.height=(event.data.height+48)+'px';
  if(event.data?.type==='gpop:tools-modal'&&parent!==window)parent.postMessage({type:'gpop:tools-modal',open:event.data.open===true},'*');
 });
 window.addEventListener('message',event=>{if(event.source===parent&&['gpop:catalog','gpop:catalog-saved'].includes(event.data?.type))sendEditorCatalog();});
}

async function importEditorPDF(file){
 if(!file||operation)return;
 if(file.size>100*1024*1024){$('activity').textContent='Choose a PDF smaller than 100 MB.';renderPDFEditor();return;}
 await run(async op=>{
  const bytes=new Uint8Array(await file.arrayBuffer()),key=await fingerprint(bytes);cancelled(op);
  if(data.pdfSeen.has(key)){$('activity').textContent='This PDF is already in the editor.';return;}
  const loading=loadPDF(bytes);op.abort=()=>loading.destroy();let doc;
  try{doc=await loading.promise;}finally{op.abort=null;}
  const source={name:file.name,doc,bytes,count:0,key,pdfLib:null},before=data.labels.length;let reports=0,unreadable=0,carrierSkipped=0;
  data.pdf.push(source);data.pdfSeen.add(key);
  try{
   for(let n=1;n<=doc.numPages;n++){
    cancelled(op);working('Reading page '+n+' of '+doc.numPages+'…',n-1,doc.numPages);if(n%4===1)await tick();
    const page=await doc.getPage(n);
    try{
     const content=await page.getTextContent();
      if(!globalThis.GPOPCarrierPolicy)throw Error('Carrier checks did not load. Refresh before opening labels.');
      const carrierReason=GPOPCarrierPolicy.exclusion(content.items.map(item=>item.str||'').join(' '));
      if(carrierReason){carrierSkipped++;issue(file.name+' · p. '+n,carrierReason);continue;}cancelled(op);
     if(GPOPMatchedPDF.isReport(content.items.map(item=>item.str||'').join(' '))){reports++;continue;}
     const result=GPOPMatchedPDF.footer(content.items,page.getViewport({scale:1}).height,defaultCatalog.names,canonicalCode);
     const fields=Object.fromEntries(Object.keys(F).map(key=>[key,'']));
     const items=result.items.map(item=>({...fields,id:++serial,catalogCode:item.code,sku:item.code,workspaceItem:true,workspaceName:catalogDisplayName(item.code)||item.code,quantity:item.quantity,count:String(item.quantity),desc:catalogDisplayName(item.code)||item.code}));
     const info=parseLabel(textRows(page,content));
     const matched=items.length>0&&items.reduce((sum,item)=>sum+item.quantity,0)===result.expected;
     if(!matched)unreadable++;
     data.labels.push({id:++serial,source,n,info,items,candidates:[],edits:new Map(),custom:'',mode:'short',manual:true,excluded:false,status:matched?'Confirmed':'Needs review',editorItemReview:!matched,reason:matched?'Printed items recovered.':'Item text could not be fully verified. The original page is preserved.'});source.count++;
    }finally{page.cleanup();}
   }
   $('activity').textContent=(data.labels.length-before)+' shipping labels opened; '+reports+' old report pages skipped.'+(carrierSkipped?' '+carrierSkipped+' FedEx label(s) excluded; see Import messages.':'')+(unreadable?' '+unreadable+' label(s) have unverified item text; use Preview to check them.':' All printed item counts verified.');
  }finally{
   if(!source.count){data.pdf=data.pdf.filter(item=>item!==source);data.pdfSeen.delete(key);await doc.destroy().catch(()=>{});}
  }
 });
}

let editorDownloadSequence=0;
async function saveEditorPDF(bytes){
 if(location.href!=='about:srcdoc'){download(bytes,'gpop-edited-label-set.pdf','application/pdf');return;}
 const id='editor-'+Date.now()+'-'+(++editorDownloadSequence);
 await new Promise((resolve,reject)=>{
  const done=event=>{if(event.source!==parent||event.data?.type!=='gpop:editor-downloaded'||event.data.id!==id)return;clearTimeout(timer);window.removeEventListener('message',done);event.data.error?reject(Error(event.data.error)):resolve();};
  const timer=setTimeout(()=>{window.removeEventListener('message',done);reject(Error('The download did not start. Please try again.'));},10000);
  window.addEventListener('message',done);
  const buffer=bytes.buffer.slice(bytes.byteOffset,bytes.byteOffset+bytes.byteLength);
  parent.postMessage({type:'gpop:editor-download',id,bytes:buffer},'*',[buffer]);
 });
}
