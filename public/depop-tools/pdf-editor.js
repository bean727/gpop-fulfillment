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
 $('editor-progress').append($('dependencies'),$('activity'),$('progress-row'));
 for(const id of ['dependencies','activity'])$(id).hidden=false;
 const preview=create('dialog');preview.id='editor-preview';preview.innerHTML='<div class="row spread"><h2 id="editor-preview-title">Label preview</h2><button id="editor-preview-close">Close</button></div><p id="editor-preview-status" role="status"></p><canvas id="editor-preview-canvas" style="display:block;max-width:100%;height:auto;margin:auto;background:white"></canvas>';
 document.body.append(preview);
 $('editor-preview-close').onclick=()=>preview.close();
 $('editor-file').onchange=event=>{const file=event.target.files[0];event.target.value='';void reopenMatchedPDF(file);};
 const drop=$('editor-file').closest('label');
 drop.ondragover=event=>event.preventDefault();drop.ondrop=event=>{event.preventDefault();const file=event.dataTransfer.files[0];if(file && /\.pdf$/i.test(file.name))void reopenMatchedPDF(file);else $('activity').textContent='Choose a PDF file.';};
 for(const id of ['editor-search','editor-item','editor-removed'])$(id).addEventListener('input',renderPDFEditor);
 $('editor-select').onclick=()=>{for(const label of editorVisible())data.selected.add(label.id);renderPDFEditor();};
 $('editor-unselect').onclick=()=>{data.selected.clear();renderPDFEditor();};
 for(const [id,removed] of [['editor-remove',true],['editor-restore',false]])$(id).onclick=()=>{if(operation)return;for(const label of data.labels)if(data.selected.has(label.id))label.editorRemoved=removed;data.selected.clear();renderPDFEditor();};
 $('editor-download').onclick=()=>void downloadEditorPDF(false);
 $('editor-download-selected').onclick=()=>void downloadEditorPDF(true);
 renderPDFEditor();
}
function editorVisible(){return GPOPLabelSet.visible(data.labels,{query:$('editor-search').value,code:$('editor-item').value,removed:$('editor-removed').checked});}
function renderPDFEditor(){
 if(!pdfEditorMode||!$('pdf-editor-list'))return;
 const itemSelect=$('editor-item'),previous=itemSelect.value;
 const codes=[...new Set(data.labels.flatMap(label=>label.items.map(item=>item.catalogCode||item.sku)).filter(Boolean))].sort((a,b)=>a.localeCompare(b,undefined,{numeric:true}));
 itemSelect.replaceChildren(new Option('All items',''),new Option('Unreadable / no item match','?'),...codes.map(code=>new Option(code+' — '+(catalogDisplayName(code)||code),code)));
 itemSelect.value=[...itemSelect.options].some(option=>option.value===previous)?previous:'';
 const shown=editorVisible(),remaining=GPOPLabelSet.exportable(data.labels),selected=GPOPLabelSet.exportable(data.labels,data.selected),removed=data.labels.filter(label=>label.editorRemoved);
 $('editor-stats').replaceChildren(...Object.entries({'Labels opened':data.labels.length,'Remaining':remaining.length,'Removed':removed.length,'Selected':selected.length}).map(([name,count])=>{const tile=create('div','','stat');tile.append(create('b',count),create('small',name));return tile;}));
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
 if(includeReport&&labels.some(label=>!label.items.length)){$('activity').textContent='Some included labels have no readable items. Turn off the refreshed report to download their original pages.';return;}
 await run(async op=>{
  const lib=ensure('PDFLib','pdf-lib'),doc=await lib.PDFDocument.create(),sources=new Map();doc.setTitle('GPOP edited label set');doc.catalog.getOrCreateViewerPreferences().setPrintScaling(lib.PrintScaling.None);
  for(const [index,label] of labels.entries()){cancelled(op);working('Preparing label '+(index+1)+' of '+labels.length+'…',index,labels.length);await tick();if(!sources.has(label.source))sources.set(label.source,await lib.PDFDocument.load(label.source.bytes));const [page]=await doc.copyPages(sources.get(label.source),[label.n-1]);doc.addPage(page);}
  if(includeReport)await GPOPPackingReport.append(doc,labels,lib,{canonical:canonicalCode,name:catalogName,totalLabels:labels.length,check:()=>cancelled(op)});
  const bytes=await doc.save();cancelled(op);download(bytes,'gpop-edited-label-set.pdf','application/pdf');$('activity').textContent=labels.length+' shipping label(s) ready to download'+(includeReport?' with a refreshed packing report.':'.');
 });
}
// Keep catalog names current without sharing imported files, selections, or download actions.
if(!pdfEditorMode){
 const editorFrame=$('pdf-editor-frame');
 const sendEditorCatalog=()=>editorFrame.contentWindow?.postMessage({type:'gpop:catalog',names:workspaceCatalogNames,aliases:workspaceCodeAliases,editable:false},location.origin);
 const sendEditorTheme=()=>editorFrame.contentWindow?.postMessage({type:'gpop:theme',theme:document.documentElement.dataset.theme},location.origin);
 editorFrame.addEventListener('load',()=>{sendEditorCatalog();sendEditorTheme();if(parent!==window)parent.postMessage({type:'gpop:get-viewport'},'*');});
 window.addEventListener('message',event=>{
  if(event.source===parent&&['gpop:theme','gpop:viewport'].includes(event.data?.type))editorFrame.contentWindow?.postMessage(event.data,location.origin);
  if(event.source!==editorFrame.contentWindow||event.origin!==location.origin)return;
  if(event.data?.type==='gpop:tools-height'&&Number.isFinite(event.data.height)&&event.data.height>0&&event.data.height<1000000)editorFrame.style.height=(event.data.height+48)+'px';
  if(event.data?.type==='gpop:tools-modal'&&parent!==window)parent.postMessage({type:'gpop:tools-modal',open:event.data.open===true},'*');
 });
 window.addEventListener('message',event=>{if(event.source===parent&&['gpop:catalog','gpop:catalog-saved'].includes(event.data?.type))sendEditorCatalog();});
}
