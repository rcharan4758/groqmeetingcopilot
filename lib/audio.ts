export function resampleMono(samples:Float32Array,rate:number):Float32Array {
  const ratio=rate/16000,count=Math.max(1,Math.floor(samples.length/ratio));
  const result=new Float32Array(count);
  for(let i=0;i<count;i++){
    const lo=Math.floor(i*ratio),hi=Math.max(lo+1,Math.min(samples.length,Math.floor((i+1)*ratio)));
    let total=0;for(let j=lo;j<hi;j++)total+=samples[j]||0;
    result[i]=Math.max(-1,Math.min(1,total/(hi-lo)));
  }
  return result;
}
export function encodeWav(samples:Float32Array, rate:number):Blob {
  // Resample to 16 kHz mono PCM. Small uploads are compatible with Groq and Vercel.
  const target=16000;
  const ratio=rate/target;
  const count=Math.max(1,Math.floor(samples.length/ratio));
  const bytes=new ArrayBuffer(44+count*2);
  const view=new DataView(bytes);
  const label=(offset:number,value:string)=>{for(let i=0;i<value.length;i++) view.setUint8(offset+i,value.charCodeAt(i));};
  label(0,"RIFF");view.setUint32(4,36+count*2,true);label(8,"WAVE");label(12,"fmt ");
  view.setUint32(16,16,true);view.setUint16(20,1,true);view.setUint16(22,1,true);
  view.setUint32(24,target,true);view.setUint32(28,target*2,true);view.setUint16(32,2,true);view.setUint16(34,16,true);
  label(36,"data");view.setUint32(40,count*2,true);
  for(let i=0;i<count;i++){
    const lo=Math.floor(i*ratio),hi=Math.max(lo+1,Math.min(samples.length,Math.floor((i+1)*ratio)));
    let total=0;for(let j=lo;j<hi;j++)total+=samples[j]||0;
    const sample=Math.min(1,Math.max(-1,total/(hi-lo)));
    view.setInt16(44+i*2,sample<0?sample*32768:sample*32767,true);
  }
  return new Blob([bytes],{type:"audio/wav"});
}
