import {readableOfferText} from '@/lib/offer-document-parser.mjs';
// Browser-only reader. The file never leaves the browser until the athlete explicitly saves it.
const BASE='/offer-reader-v1';
const MAX_PAGES=10,MAX_PIXELS=12000000,MAX_TEXT=60000;
type Progress=(message:string)=>void;
function boundedSize(width:number,height:number){const scale=Math.min(2.5,Math.sqrt(MAX_PIXELS/Math.max(1,width*height)),4200/Math.max(width,height));return {width:Math.max(1,Math.floor(width*scale)),height:Math.max(1,Math.floor(height*scale))}}
export function lineText(items:any[]){
 const rows:{y:number;items:{x:number;text:string}[]}[]=[];
 for(const item of items){if(typeof item.str!=='string'||!Array.isArray(item.transform))continue;const text=item.str.replace(/[\u200b-\u200d\ufeff]/g,'').trim();if(!text)continue;const x=item.transform[4],y=item.transform[5];if(!Number.isFinite(x)||!Number.isFinite(y))continue;let row=rows.find(r=>Math.abs(r.y-y)<=2);if(!row){row={y,items:[]};rows.push(row)}row.items.push({x,text})}
 rows.sort((a,b)=>b.y-a.y);for(const row of rows)row.items.sort((a,b)=>a.x-b.x);
 const joined=(xs:{x:number;text:string}[])=>xs.map(x=>x.text).join(' ');
 const output:string[]=[];
 for(let i=0;i<rows.length;i++){
  const row=rows[i],line=joined(row.items);
  if(/(?:annual|yearly)\s+costs?/i.test(line)&&/estimated financial aid/i.test(line)){
   const right=row.items.findIndex((_,j)=>j>0&&/^estimated financial aid\b/i.test(joined(row.items.slice(j))));
   if(right>0){
    const split=row.items[right].x-4,left:string[]=[],aid:string[]=[];
    let j=i;
    for(;j<rows.length;j++){
     const next=rows[j],s=joined(next.items);
     if(j>i&&/^(?:estimated out.of.pocket cost|remaining balance|additional costs|payment options|supporting resources|disclaimer)/i.test(s))break;
     const a=joined(next.items.filter(x=>x.x<split)),b=joined(next.items.filter(x=>x.x>=split));
     if(a)left.push(a);if(b)aid.push(b);
     if(/^total aid\s*:/i.test(b)){j++;break}
    }
    output.push(...left,...aid);i=j-1;continue;
   }
  }
  output.push(line);
 }
 return output.join('\n');
}
export async function readOfferDocument(file:File,progress:Progress=()=>{}):Promise<{text:string;warnings:string[]}>{
 if(!file.size||file.size>3145728||!['application/pdf','image/jpeg','image/png','image/webp'].includes(file.type))throw Error('Choose a PDF, JPG, PNG or WebP file up to 3 MB.');
 const url=(p:string)=>new URL(BASE+p,window.location.origin).href;
 const warnings:string[]=[];const chunks:string[]=[];let worker:any=null;let pdf:any=null;let task:any=null;
 const recognize=async(canvas:HTMLCanvasElement)=>{
  if(!worker){
   progress('Preparing local image reader…');
   const lib=await import(/* webpackIgnore: true */ url('/ocr/tesseract.esm.min.js'));
   const createWorker=lib.createWorker||lib.default?.createWorker;
   worker=await createWorker('eng',1,{workerPath:url('/ocr/worker.min.js'),corePath:url('/ocr/core'),langPath:url('/ocr/lang'),workerBlobURL:false,cacheMethod:'none',logger:(m:any)=>{if(m.status==='recognizing text')progress('Reading image… '+Math.round((m.progress||0)*100)+'%')}});
  }
  let best={text:'',confidence:0};
  const attempt=async(source:HTMLCanvasElement,psm:string,rotateAuto:boolean)=>{
   await worker.setParameters({tessedit_pageseg_mode:psm,user_defined_dpi:'300'});
   const blob=await new Promise<Blob>((resolve,reject)=>source.toBlob(b=>b?resolve(b):reject(Error('Image encoding failed')),'image/png'));
   const result=await worker.recognize(blob,{rotateAuto});
   const text=String(result.data.text||''),confidence=Number(result.data.confidence)||0;
   if(readableOfferText(text)&&(!best.text||confidence>best.confidence))best={text,confidence};
  };
  await attempt(canvas,'3',false);
  if(best.confidence<85){
   progress('Retrying image with enhanced contrast…');
   const enhanced=document.createElement('canvas');enhanced.width=canvas.width;enhanced.height=canvas.height;
   const ctx=enhanced.getContext('2d');if(!ctx)throw Error('Image reader unavailable.');
   try{
    ctx.fillStyle='white';ctx.fillRect(0,0,enhanced.width,enhanced.height);ctx.filter='grayscale(1) contrast(1.45)';ctx.drawImage(canvas,0,0);ctx.filter='none';
    await attempt(enhanced,'6',true);
    if(best.confidence<70)await attempt(enhanced,'11',true);
    if(best.confidence<60){
     const rotated=document.createElement('canvas');rotated.width=enhanced.height;rotated.height=enhanced.width;
     const rc=rotated.getContext('2d');
     try{if(rc)for(const angle of [Math.PI/2,-Math.PI/2]){rc.setTransform(1,0,0,1,0,0);rc.fillStyle='white';rc.fillRect(0,0,rotated.width,rotated.height);rc.translate(rotated.width/2,rotated.height/2);rc.rotate(angle);rc.drawImage(enhanced,-enhanced.width/2,-enhanced.height/2);await attempt(rotated,'3',false);if(best.confidence>=80)break}}
     finally{rotated.width=0;rotated.height=0}
    }
   }finally{enhanced.width=0;enhanced.height=0}
  }
  if(!best.text||best.confidence<55){warnings.push('A page could not be read reliably. Review the original document for missing information.');return ''}
  if(best.confidence<85)warnings.push('Image text may contain recognition errors. Check every amount against the original.');
  return best.text;
 };
 try{
  if(file.type==='application/pdf'){
   progress('Opening PDF locally…');
   const lib=await import(/* webpackIgnore: true */ url('/pdf/pdf.mjs'));
   lib.GlobalWorkerOptions.workerSrc=url('/pdf/pdf.worker.mjs');
   task=lib.getDocument({data:new Uint8Array(await file.arrayBuffer()),cMapUrl:url('/pdf/cmaps/'),cMapPacked:true,standardFontDataUrl:url('/pdf/standard_fonts/'),wasmUrl:url('/pdf/wasm/'),iccUrl:url('/pdf/iccs/'),isEvalSupported:false,enableXfa:false,maxImageSize:MAX_PIXELS,stopAtErrors:true});
   pdf=await task.promise;
   const count=Math.min(pdf.numPages,MAX_PAGES);if(pdf.numPages>count)warnings.push('Only the first '+MAX_PAGES+' pages were read. Check the remaining pages manually.');
   for(let i=1;i<=count;i++){
    progress('Reading PDF page '+i+' of '+count+'…');const page=await pdf.getPage(i);
    try{
     const content=await page.getTextContent();let text=lineText(content.items);
     if(!readableOfferText(text)){
      const v=page.getViewport({scale:1});const scale=Math.min(5,Math.sqrt(MAX_PIXELS/(v.width*v.height)),4200/Math.max(v.width,v.height));
      const viewport=page.getViewport({scale});const canvas=document.createElement('canvas');canvas.width=Math.ceil(viewport.width);canvas.height=Math.ceil(viewport.height);const context=canvas.getContext('2d');if(!context)throw Error('Image reader is unavailable in this browser.');
      try{await page.render({canvas,canvasContext:context,viewport,annotationMode:0}).promise;text=await recognize(canvas)}finally{canvas.width=0;canvas.height=0}
     }
     chunks.push(text);
    }finally{page.cleanup()}
   }
  }else{
   progress('Opening image locally…');const bitmap=await createImageBitmap(file);
   const canvas=document.createElement('canvas');
   try{const size=boundedSize(bitmap.width,bitmap.height);canvas.width=size.width;canvas.height=size.height;const context=canvas.getContext('2d');if(!context)throw Error('Image reader is unavailable in this browser.');context.fillStyle='white';context.fillRect(0,0,canvas.width,canvas.height);context.drawImage(bitmap,0,0,canvas.width,canvas.height);chunks.push(await recognize(canvas))}
   finally{bitmap.close();canvas.width=0;canvas.height=0}
  }
  const raw=chunks.join('\n\n').trim();if(!raw)throw Error('No readable text found. Try the original email text, a higher-resolution image, or save the document without changing the offer.');
  if(raw.length>MAX_TEXT)warnings.push('Only the first '+MAX_TEXT.toLocaleString()+' characters were read.');
  return {text:raw.slice(0,MAX_TEXT),warnings:[...new Set(warnings)]};
 }catch(e){throw Error(e instanceof Error&&e.message.startsWith('No readable text')?e.message:'Could not read this document locally. You can save it or enter details manually.')}
 finally{if(worker)await worker.terminate().catch(()=>{});if(task)await task.destroy().catch(()=>{})}
}
