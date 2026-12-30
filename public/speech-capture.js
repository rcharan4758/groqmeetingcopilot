/* global AudioWorkletProcessor, registerProcessor, sampleRate */
// Voice activity segmentation runs on the audio rendering thread, not a tab timer.
// Samples are mono Float32; output stays silent so meeting sound never feeds back.
class SpeechCapture extends AudioWorkletProcessor {
  constructor() {
    super();
    this.frame = new Float32Array(Math.round(sampleRate * .02));
    this.offset = 0;
    this.pre = [];
    this.parts = [];
    this.active = false;
    this.silence = 0;
    this.voiced = 0;
    this.loudRun = 0;
    this.noise = .001;
  }
  emit(final) {
    if (this.voiced >= 7 && this.parts.length) {
      const merged = new Float32Array(this.parts.reduce((n,p)=>n+p.length,0));
      let offset = 0;
      for (const part of this.parts) { merged.set(part,offset); offset += part.length; }
      this.port.postMessage({samples:merged, rate:sampleRate, final}, [merged.buffer]);
    }
    else if(final) this.port.postMessage({samples:new Float32Array(0),rate:sampleRate,final:true});
    this.parts = []; this.voiced = 0;
  }
  processFrame(frame) {
    let sum=0;
    for (const sample of frame) sum+=sample*sample;
    const rms=Math.sqrt(sum/frame.length);
    const loud = rms > Math.max(.004, Math.min(.018,this.noise*3.4));
    if (!this.active) {
      if (!loud) this.noise=.97*this.noise+.03*rms;
      this.pre.push(frame);
      if(this.pre.length>12) this.pre.shift();
      this.loudRun=loud?this.loudRun+1:0;
      if(this.loudRun>=3) {
        this.active=true;this.parts=this.pre;this.pre=[];this.silence=0;this.voiced=this.loudRun;
      }
      return;
    }
    this.parts.push(frame);
    if(loud) {this.voiced++;this.silence=0;} else this.silence++;
    if(this.silence>=30) { this.emit(true);this.active=false;this.loudRun=0;this.pre=[]; }
    else if(this.parts.length>=250) this.emit(false);
  }
  process(inputs) {
    const channels=inputs[0];
    if (!channels?.length) return true;
    const n=channels[0].length;
    for(let i=0;i<n;i++){
      let sample=0;
      for(const channel of channels) sample+=channel[i]/channels.length;
      this.frame[this.offset++]=sample;
      if(this.offset===this.frame.length) {this.processFrame(this.frame);this.frame=new Float32Array(this.frame.length);this.offset=0;}
    }
    return true;
  }
}
registerProcessor("speech-capture",SpeechCapture);
