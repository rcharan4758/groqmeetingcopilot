/* global self */
// The worker downloads model weights once. Raw audio never leaves the device.
let modelPromise;
async function prepare(){
  if(!modelPromise) modelPromise=(async()=>{
    const {pipeline,env}=await import("./whisper-runtime/transformers.min.js");
    env.allowLocalModels=true;
    env.allowRemoteModels=false;
    env.localModelPath=new URL("./models/v1/",self.location.href).href;
    env.useBrowserCache=true;
    env.backends.onnx.wasm.numThreads=1;
    env.backends.onnx.wasm.proxy=false;
    env.backends.onnx.wasm.wasmPaths=new URL("./whisper-runtime/",self.location.href).href;
    return pipeline("automatic-speech-recognition","Xenova/whisper-tiny.en",{
      device:"wasm",dtype:"q8",revision:"79fb389fc764e7c395bd330e9531d9d32ada7049",progress_callback:p=>{
        if(p.status==="progress")self.postMessage({type:"progress",file:p.file,percent:Math.round(p.progress||0)});
        else if(p.status==="initiate")self.postMessage({type:"progress",file:p.file});
      }
    });
  })().catch(e=>{modelPromise=undefined;throw e;});
  return modelPromise;
}
self.onmessage=async({data})=>{
  try{
    const model=await prepare();
    if(data.type==="prepare"){self.postMessage({id:data.id,type:"ready"});return;}
    const result=await model(data.samples,{return_timestamps:false,max_new_tokens:128});
    self.postMessage({id:data.id,type:"result",text:result.text||""});
  }catch(e){self.postMessage({id:data.id,type:"error",message:e instanceof Error?e.message:String(e)});}
};
