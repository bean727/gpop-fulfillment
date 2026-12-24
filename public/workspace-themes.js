(function(root){
 const themes=[
  {id:'classic',name:'GPOP Original',description:'The signature red.',accent:'#b91c26',glow:'#ef5d65',light:['#f6f7f9','#ffffff','#f0f3f7','#233047','#172740','#52667d','#dce3ec','#fbe8e8','#a31820'],dark:['#10151e','#19212e','#232e3e','#e0e7f0','#f3f6fc','#aebdd0','#364357','#42232d','#ff9fa6']},
  {id:'cyber',name:'Cyber City',description:'Violet lights. Electric energy.',accent:'#6d28d9',glow:'#22d3ee',light:['#f5f2ff','#fefcff','#ebe5fa','#35264f','#24143f','#665379','#d8caee','#ede2ff','#6324bd'],dark:['#100c20','#1c1530','#2a2142','#e8dff9','#faf4ff','#c1addb','#49345f','#382150','#d3b4ff']},
  {id:'ocean',name:'Deep Space',description:'Cobalt, ink and a little starlight.',accent:'#1d4ed8',glow:'#60a5fa',light:['#f0f5fc','#ffffff','#e6eef9','#233753','#102643','#536987','#cfdded','#e1ebff','#1e40af'],dark:['#090f1e','#111e33','#1d2c45','#dfebff','#f1f7ff','#adc0df','#34496b','#1c3159','#a9c8ff']},
  {id:'forest',name:'Emerald Club',description:'Rich green with a golden finish.',accent:'#09664e',glow:'#d6b664',light:['#f0f6f2','#fcfffc','#e4efe7','#253e33','#123a2b','#536e60','#cbded1','#deefe4','#135e42'],dark:['#0a1713','#12271f','#20392d','#e1f1e7','#f4fff6','#adc7b7','#365545','#1f4334','#96dfb1']},
  {id:'solar',name:'Solar Flare',description:'Burnt orange and warm copper.',accent:'#a63e0c',glow:'#f5b544',light:['#fff8ef','#fffdfa','#f8eddf','#4e3425','#3e251a','#7b604c','#e7d3bd','#ffe9d4','#903808'],dark:['#20140e','#302117','#423024','#f7e9d9','#fff7ed','#d0b79e','#614632','#51301c','#ffc88c']},
  {id:'rose',name:'Rose Quartz',description:'Soft pink. Sharp details.',accent:'#aa2456',glow:'#ee8cae',light:['#fff3f7','#fffcfd','#f8e7ef','#4b2c3d','#3d1830','#7d566c','#e9cad9','#fce0ec','#a01c4e'],dark:['#20101b','#301c2a','#43283b','#f6e2ee','#fff4fa','#d2b0c6','#65435a','#51283e','#ffb1d1']},
  {id:'mono',name:'Carbon Studio',description:'Graphite. Chrome. Clean lines.',accent:'#374151',glow:'#a5b4c7',light:['#f4f4f5','#ffffff','#e9eaed','#30343d','#171a20','#606773','#d2d5db','#e4e7ed','#374151'],dark:['#101113','#1c1e22','#2b2e34','#e7e9ed','#fafafa','#bac0cb','#454a54','#333a46','#d2dceb']},
  {id:'greenthumb',name:'Dr. Green Thumb',description:'Retro green lab, leaf details, smoky textures.',accent:'#27632d',glow:'#b3f34c',light:['#edf5dd','#fffef2','#e1edd0','#20371e','#17331c','#49613d','#acbe93','#daedb8','#315921'],dark:['#07120a','#102218','#1b3523','#e1f4cf','#f3ffdd','#b4cda0','#3b5c35','#233f1f','#c2ee87']},
 ];
 const designs={
  classic:{radius:'10px',control:'8px',font:'"Segoe UI", -apple-system, BlinkMacSystemFont, sans-serif',heading:'inherit',space:'20px',shadow:'0 2px 3px #00000008'},
  cyber:{radius:'2px 18px 2px 18px',control:'3px 10px 3px 10px',font:'"Segoe UI", -apple-system, sans-serif',heading:'"Trebuchet MS", "Segoe UI", sans-serif',space:'18px',shadow:'0 0 0 1px var(--border), 0 8px 28px #00000016'},
  ocean:{radius:'26px',control:'999px',font:'"Segoe UI", -apple-system, sans-serif',heading:'"Trebuchet MS", "Segoe UI", sans-serif',space:'24px',shadow:'0 12px 36px #10264318'},
  forest:{radius:'6px',control:'5px',font:'"Segoe UI", -apple-system, sans-serif',heading:'Georgia, "Times New Roman", serif',space:'24px',shadow:'inset 0 0 0 3px var(--surface), inset 0 0 0 4px var(--border)'},
  solar:{radius:'4px',control:'4px',font:'"Segoe UI", -apple-system, sans-serif',heading:'"Arial Black", Impact, sans-serif',space:'22px',shadow:'5px 5px 0 var(--border)'},
  rose:{radius:'28px',control:'22px',font:'"Segoe UI", -apple-system, sans-serif',heading:'Georgia, "Times New Roman", serif',space:'26px',shadow:'0 8px 24px #aa245612'},
  mono:{radius:'0px',control:'2px',font:'ui-monospace, "SFMono-Regular", Consolas, monospace',heading:'Arial, Helvetica, sans-serif',space:'18px',shadow:'none'},
  greenthumb:{radius:'18px 5px 18px 5px',control:'6px 16px 6px 16px',font:'"Segoe UI", -apple-system, BlinkMacSystemFont, sans-serif',heading:'"Segoe UI", -apple-system, BlinkMacSystemFont, sans-serif',space:'22px',shadow:'0 0 0 1px var(--border), 0 8px 22px #27632d19'},
 };
 themes.forEach(theme=>theme.design=designs[theme.id]);
 themes.find(t=>t.id==='cyber').description='Angular panels, terminal details, neon grid.';
 themes.find(t=>t.id==='ocean').description='Floating cards, capsule controls, orbital glow.';
 themes.find(t=>t.id==='forest').description='Editorial type, fine frames, quiet space.';
 themes.find(t=>t.id==='solar').description='Poster type, bold outlines, offset shadows.';
 themes.find(t=>t.id==='rose').description='Sculpted cards, italic headings, soft layers.';
 themes.find(t=>t.id==='mono').description='Monospace details, square panels, ledger rows.';
 const keys=['page','surface','surface-raised','text','heading','muted','border','accent-soft','accent-text'];
 const get=id=>themes.find(theme=>theme.id===id)||themes[0];
 function apply(doc,id,mode){
  const theme=get(id),colors=theme[mode==='dark'?'dark':'light'],el=doc.documentElement;
  el.dataset.skin=theme.id;
  Object.entries(theme.design).forEach(([key,value])=>el.style.setProperty('--design-'+key,value));
  keys.forEach((key,index)=>el.style.setProperty('--'+key,colors[index]));
  el.style.setProperty('--brand-accent',theme.accent);el.style.setProperty('--theme-glow',theme.glow);
  const aliases={bg:0,panel:1,raised:2,ink:3,line:6,'accent-ink':8,'accent-border':6,blue:8};
  Object.entries(aliases).forEach(([key,index])=>el.style.setProperty('--'+key,colors[index]));
  el.style.setProperty('--theme-hero',`linear-gradient(120deg,${theme.accent},${mode==='dark'?colors[0]:'#201326'})`);
  doc.querySelector('meta[name="theme-color"]')?.setAttribute('content',colors[0]);
  return theme;
 }
 root.GPOPThemes={themes,get,apply};
})(globalThis);
