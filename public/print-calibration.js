(function(root){
 'use strict';
 async function build(lib){
  const doc=await lib.PDFDocument.create(),page=doc.addPage([288,432]);
  doc.setTitle('GPOP printer calibration');doc.catalog.getOrCreateViewerPreferences().setPrintScaling(lib.PrintScaling.None);
  const font=await doc.embedFont(lib.StandardFonts.Helvetica),bold=await doc.embedFont(lib.StandardFonts.HelveticaBold),black=lib.rgb(0,0,0);
  const text=(value,x,y,size=9,f=font)=>page.drawText(value,{x,y,size,font:f,color:black});
  text('GPOP PRINTER CHECK',18,405,15,bold);text('4 x 6 inch label / 101.6 x 152.4 mm',18,387,9);
  text('Print at Actual size / 100%. Turn off Fit to page.',18,364,8);
  page.drawRectangle({x:18,y:257,width:72,height:72,borderWidth:1,borderColor:black});text('1 inch',30,288,10,bold);text('25.4 mm',26,275,8);
  text('Measure the outside edges of the square.',18,243,8);
  page.drawLine({start:{x:18,y:205},end:{x:234,y:205},thickness:1,color:black});
  for(let i=0;i<=24;i++){const x=18+i*9;page.drawLine({start:{x,y:205},end:{x,y:i%8===0?188:i%4===0?194:199},thickness:.7,color:black});if(i%8===0)text(String(i/8)+' in',x-3,176,8);}
  text('Three-inch ruler. Small ticks are 1/8 inch.',18,158,8);
  for(const [x,y] of [[12,12],[276,12],[12,420],[276,420]]){page.drawLine({start:{x:x-4,y},end:{x:x+4,y},thickness:.5,color:black});page.drawLine({start:{x,y:y-4},end:{x,y:y+4},thickness:.5,color:black});}
  text('If the square is the wrong size, check print scaling.',18,119,8);text('If corner marks are cut off, check margins and alignment.',18,106,8);
  text('TEST PAGE - NOT A SHIPPING LABEL',18,30,8,bold);
  return doc.save();
 }
 root.GPOPPrintCalibration={build};
})(globalThis);
