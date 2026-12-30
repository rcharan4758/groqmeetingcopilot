"use client";
import {useRef,useState,useEffect} from "react";
import {LocalWhisper} from "@/lib/local-whisper";
import {resampleMono} from "@/lib/audio";
export default function PracticeDictation({onText,onBusy}:{onText:(text:string)=>void;onBusy:(busy:boolean)=>void}){
 const [state,setState]=useState<"idle"|"loading"|"recording"|"processing">("idle");
 const [note,setNote]=useState("");
 const worker=useRef<LocalWhisper|null>(null),stream=useRef<MediaStream|null>(null),recorder=useRef<MediaRecorder|null>(null),timer=useRef<ReturnType<typeof setTimeout>|null>(null),alive=useRef(true);
 useEffect(()=>{alive.current=true;return()=>{alive.current=false;if(timer.current)clearTimeout(timer.current);if(recorder.current&&recorder.current.state!=="inactive"){recorder.current.onstop=null;recorder.current.stop();}stream.current?.getTracks().forEach(t=>t.stop());worker.current?.close();};},[]);
 const stop=()=>{if(recorder.current?.state==="recording")recorder.current.stop();};
 async function start(){
  if(state!=="idle")return;
  setState("loading");setNote("Preparing local speech model…");onBusy(true);
  try{
   if(!navigator.mediaDevices?.getUserMedia||!window.MediaRecorder)throw new Error("Microphone recording is not supported here. Type your answer instead.");
   if(!worker.current){worker.current=new LocalWhisper(n=>{if(alive.current)setNote(n);});await worker.current.prepare();}
   if(!alive.current)return;
   const s=await navigator.mediaDevices.getUserMedia({audio:true});
   if(!alive.current){s.getTracks().forEach(t=>t.stop());return;}stream.current=s;
   const r=new MediaRecorder(s);recorder.current=r;const chunks:Blob[]=[];
   r.ondataavailable=e=>{if(e.data.size)chunks.push(e.data);};
   r.onstop=async()=>{
    if(timer.current)clearTimeout(timer.current);s.getTracks().forEach(t=>t.stop());stream.current=null;
    if(!alive.current)return;
    setState("processing");setNote("Transcribing on your device…");
    let context:AudioContext|null=null;
    try{
     context=new AudioContext();const decoded=await context.decodeAudioData(await new Blob(chunks,{type:r.mimeType}).arrayBuffer());
     const mono=resampleMono(decoded.getChannelData(0),decoded.sampleRate);const parts=[];
     for(let i=0;i<mono.length;i+=320000){if(!alive.current)return;parts.push(await worker.current!.transcribe(mono.slice(i,i+320000)));}
     if(alive.current){const t=parts.join(" ").trim();if(t)onText(t);setNote(t?"Dictation added. Review the text before submitting.":"No speech detected. Try again or type.");}
    }catch(e){if(alive.current){setNote(e instanceof Error?e.message:"Could not transcribe. Type your answer.");worker.current?.close();worker.current=null;}}
    finally{if(context)void context.close();if(alive.current){setState("idle");onBusy(false);}}
   };
   r.start();setState("recording");setNote("Recording your answer, up to 90 seconds.");timer.current=setTimeout(stop,90000);
  }catch(e){stream.current?.getTracks().forEach(t=>t.stop());worker.current?.close();worker.current=null;if(alive.current){setNote(e instanceof Error?e.message:"Microphone unavailable.");setState("idle");onBusy(false);}}
 }
 return <div className="dictation"><button className="secondary-button" disabled={state==="loading"||state==="processing"} onClick={()=>state==="recording"?stop():void start()}>{state==="recording"?"Stop & transcribe":state==="loading"?"Preparing…":state==="processing"?"Transcribing…":"Dictate answer locally"}</button><span className="muted small" role="status">{note}</span></div>;
}
