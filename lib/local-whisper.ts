type Reply={id?:number;type:string;text?:string;message?:string;file?:string;percent?:number};
export class LocalWhisper {
  private worker: Worker;
  private next=0;
  private pending=new Map<number,{resolve:(value:string)=>void;reject:(reason:Error)=>void;timer:ReturnType<typeof setTimeout>}>();
  constructor(progress:(message:string)=>void){
    this.worker=new Worker("/local-whisper.worker.js",{type:"module"});
    this.worker.onmessage=({data}:MessageEvent<Reply>)=>{
      if(data.type==="progress"){progress("Downloading "+(data.file||"model")+(data.percent===undefined?"…":` · ${data.percent}%`));return;}
      const job=this.pending.get(data.id??-1);if(!job)return;
      clearTimeout(job.timer);this.pending.delete(data.id!);
      if(data.type==="error")job.reject(new Error(data.message||"Local speech recognition failed."));else job.resolve(data.text||"");
    };
    this.worker.onerror=()=>this.close("Local speech worker stopped. Prepare the model again.");
  }
  private request(type:string,samples?:Float32Array,timeout=120000){
    const id=++this.next;
    return new Promise<string>((resolve,reject)=>{
      const timer=setTimeout(()=>this.close("Local model timed out. Prepare again or select Groq audio."),timeout);
      this.pending.set(id,{resolve,reject,timer});
      try{this.worker.postMessage({id,type,samples},samples?[samples.buffer as ArrayBuffer]:[]);}
      catch(e){clearTimeout(timer);this.pending.delete(id);reject(e);}
    });
  }
  prepare(){return this.request("prepare",undefined,300000);}
  transcribe(samples:Float32Array){return this.request("transcribe",samples,45000);}
  close(message="Local speech worker closed."){
    this.worker.terminate();
    for(const job of this.pending.values()){clearTimeout(job.timer);job.reject(new Error(message));}
    this.pending.clear();
  }
}
