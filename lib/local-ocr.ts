type OcrWorker={recognize:(image:HTMLCanvasElement|File)=>Promise<{data:{text:string;confidence:number}}>;terminate:()=>Promise<void>};
type OcrAPI={createWorker:(language:string,oem:number,options:Record<string,unknown>)=>Promise<OcrWorker>};
let loading:Promise<OcrAPI>|undefined;
function load():Promise<OcrAPI>{
 const existing=(window as Window&{Tesseract?:OcrAPI}).Tesseract;if(existing)return Promise.resolve(existing);
 if(!loading)loading=new Promise((resolve,reject)=>{const script=document.createElement("script");script.src="/ocr/tesseract.min.js";script.onload=()=>{const api=(window as Window&{Tesseract?:OcrAPI}).Tesseract;if(api)resolve(api);else reject(new Error("OCR library did not load."));};script.onerror=()=>reject(new Error("Local OCR assets unavailable."));document.head.appendChild(script);}).catch(e=>{loading=undefined;throw e;}) as Promise<OcrAPI>;
 return loading;
}
export async function createOcr(onProgress:(text:string)=>void){const api=await load();return api.createWorker("eng",1,{workerPath:location.origin+"/ocr/worker.min.js",corePath:location.origin+"/ocr/tesseract-core-lstm.js",langPath:location.origin+"/ocr",gzip:true,workerBlobURL:false,cacheMethod:"none",logger:(m:{status:string;progress:number})=>onProgress(m.status+" "+Math.round((m.progress||0)*100)+"%")});}
export type {OcrWorker};
