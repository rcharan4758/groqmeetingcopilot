"use client";

import { FormEvent, useCallback, useEffect, useRef, useState } from "react";
import { createPortal } from "react-dom";
import packageInfo from "../package.json";
import KnowledgeBank from "./KnowledgeBank";
import CareerStudio from "./CareerStudio";
import AssessmentStudio from "./AssessmentStudio";
import type {Story} from "@/lib/career";
import {lookup,references,readLearned,writeLearned,addLearned,cacheable,type Learned,type Match,type BankEntry} from "@/lib/knowledge";
import { LocalWhisper } from "@/lib/local-whisper";
import { likelyQuestion } from "@/lib/question-filter";
import { encodeWav, resampleMono } from "@/lib/audio";
import { Draft, readLiveStream } from "@/lib/live-stream";

type Entry = Draft & { id: number; time: string; source?:string };
type Segment = { text: string; time: string };
type Capture = { context: AudioContext | null; streams: MediaStream[]; node: AudioWorkletNode | null };
type PiPBrowser = Window & {documentPictureInPicture?: {requestWindow(options:{width:number;height:number}):Promise<Window>}};
type Mode = "meeting" | "personal";
type AnswerJob = { latest:string; context:string; manual:boolean; forceAI?:boolean };
const appVersion=packageInfo.version;
const time = () => new Date().toLocaleTimeString([], {hour:"numeric",minute:"2-digit"});
const blankCapture = ():Capture => ({context:null,streams:[],node:null});

export default function MeetingCopilot({defaultProfile,personalBank,starterStories}:{defaultProfile:string;personalBank:BankEntry[];starterStories:Story[]}) {
  const [careerOpen,setCareerOpen]=useState(false);
  const [assessmentOpen,setAssessmentOpen]=useState(false);
  const [mode,setMode]=useState<Mode>("meeting");
  const [source,setSource]=useState<"tab"|"mic">("tab");
  const [includeMic,setIncludeMic]=useState(false);
  const [engine,setEngine]=useState<"local"|"cloud">("local");
  const [localState,setLocalState]=useState<"idle"|"loading"|"ready">("idle");
  const [localNote,setLocalNote]=useState("");
  const [provider,setProvider]=useState("");
  const [bankEnabled,setBankEnabled]=useState(true);
  const [learned,setLearned]=useState<Learned[]>([]);
  const [bankHits,setBankHits]=useState(0);
  const bankRef=useRef(true);
  const learnedRef=useRef<Learned[]>([]);
  const [consent,setConsent]=useState(false);
  const [status,setStatus]=useState<"Ready"|"Connecting"|"Listening"|"Paused">("Ready");
  const [profile,setProfile]=useState(defaultProfile);
  const [profileNote,setProfileNote]=useState("");
  const [showProfile,setShowProfile]=useState(false);
  const [transcript,setTranscript]=useState<Segment[]>([]);
  const [showTranscript,setShowTranscript]=useState(false);
  const [answers,setAnswers]=useState<Entry[]>([]);
  const [draft,setDraft]=useState<Draft|null>(null);
  const [generating,setGenerating]=useState(false);
  const [question,setQuestion]=useState("");
  const [auto,setAuto]=useState(true);
  const [font,setFont]=useState(17);
  const [error,setError]=useState("");
  const [floatNote,setFloatNote]=useState("");
  const [floatHost,setFloatHost]=useState<HTMLElement|null>(null);
  const [summary,setSummary]=useState("");
  const [summaryBusy,setSummaryBusy]=useState(false);
  const [signingOut,setSigningOut]=useState(false);
  const [captureBusy,setCaptureBusy]=useState(false);
  const [copyNote,setCopyNote]=useState("");

  const localRef=useRef<LocalWhisper|null>(null);
  const speechBuffer=useRef("");
  const speechContext=useRef("");
  const lastAnswerAt=useRef(0);
  const cloudNextAt=useRef(0);
  const modeRef=useRef<Mode>("meeting");
  const memories=useRef<Record<Mode,{transcript:Segment[];answers:Entry[];summary:string}>>({
    meeting:{transcript:[],answers:[],summary:""},personal:{transcript:[],answers:[],summary:""}
  });
  const captureRef=useRef<Capture>(blankCapture());
  const captureId=useRef(0);
  const sessionId=useRef(0);
  const active=useRef(false);
  const connecting=useRef(false);
  const signedOut=useRef(false);
  const requests=useRef(new Set<AbortController>());
  const transcriptRef=useRef<Segment[]>([]);
  const answersRef=useRef<Entry[]>([]);
  const profileRef=useRef(defaultProfile);
  const autoRef=useRef(true);
  const floatRef=useRef<Window|null>(null);
  const transcribeQueue=useRef(Promise.resolve());
  const backlog=useRef(0);
  const pending=useRef<AnswerJob|null>(null);
  const running=useRef(false);
  const nextId=useRef(0);
  const profileKey="meeting-copilot-profile-context";

  const releaseCapture=useCallback(()=>{
    captureId.current++;
    active.current=false;connecting.current=false;
    const capture=captureRef.current;
    captureRef.current=blankCapture();
    if(capture.node){capture.node.port.onmessage=null;capture.node.port.close();capture.node.disconnect();}
    for(const stream of capture.streams) for(const track of stream.getTracks()){track.onended=null;track.stop();}
    if(capture.context && capture.context.state!=="closed") void capture.context.close().catch(()=>{});
    localRef.current?.close();localRef.current=null;setLocalState("idle");setLocalNote("");
    speechBuffer.current="";speechContext.current="";
    backlog.current=0;
    transcribeQueue.current=Promise.resolve();
  },[]);
  const abortRequests=useCallback(()=>{
    sessionId.current++;
    for(const controller of requests.current) controller.abort();
    requests.current.clear();
    pending.current=null;running.current=false;
  },[]);
  const closeFloat=useCallback(()=>{
    floatRef.current?.close();floatRef.current=null;setFloatHost(null);
  },[]);
  const pause=useCallback(()=>{
    releaseCapture();abortRequests();setStatus("Paused");setGenerating(false);setDraft(null);setCaptureBusy(false);setSummaryBusy(false);
  },[abortRequests,releaseCapture]);
  const expire=useCallback(()=>{
    signedOut.current=true;releaseCapture();abortRequests();closeFloat();
    window.location.replace("/?expired=1");
  },[abortRequests,closeFloat,releaseCapture]);
  const api=useCallback(async (path:string,init:RequestInit,controller:AbortController)=>{
    const response=await fetch(path,{...init,signal:controller.signal,cache:"no-store"});
    if(!response.ok) {
      const body=await response.json().catch(()=>({}));
      if(response.status===401 && body.code==="AUTH_REQUIRED") expire();
      const error=new Error(body.error || "Request failed. Try again.") as Error & {status?:number};
      error.status=response.status;throw error;
    }
    const provider=response.headers.get("X-AI-Provider");
    if(provider)setProvider(provider);
    return response;
  },[expire]);
  const updateLearned=useCallback((items:Learned[])=>{
    learnedRef.current=items;setLearned(items);
    if(!writeLearned(items))setError("Browser storage is unavailable. Learned answers remain in this session only.");
  },[]);
  const addEntry=useCallback((result:Draft,source:string)=>{
    const entry={...result,id:++nextId.current,time:time(),source};
    answersRef.current=[entry,...answersRef.current].slice(0,100);
    setAnswers(answersRef.current);
  },[]);
  useEffect(()=>{
    learnedRef.current=readLearned();setLearned(learnedRef.current);
    try{const stored=localStorage.getItem(profileKey);if(stored!==null){profileRef.current=stored;setProfile(stored);}}catch{}
    return ()=>{releaseCapture();abortRequests();floatRef.current?.close();floatRef.current=null;};
  },[releaseCapture,abortRequests]);

  const drainAnswers=useCallback(async ()=>{
    if(running.current || signedOut.current) return;
    const generation=sessionId.current;
    running.current=true;
    try{
      while(pending.current && generation===sessionId.current){
        const job=pending.current;pending.current=null;
        const currentProfile=profileRef.current;
        const interview=modeRef.current==="meeting";
        if(interview&&bankRef.current&&!job.forceAI){
          const match=lookup(job.latest,learnedRef.current,currentProfile,defaultProfile,personalBank);
          if(match){
            addEntry({question:match.question,answer:match.answer},match.source);
            setBankHits(n=>n+1);setProvider("Local bank");setDraft(null);setGenerating(false);continue;
          }
        }
        const controller=new AbortController();requests.current.add(controller);
        setGenerating(true);setDraft(null);
        try{
          // Space automatic calls to protect the free RPM quota. Manual requests remain user-triggered.
          const wait=job.manual?0:Math.max(0,lastAnswerAt.current+8000-Date.now());
          if(wait)await new Promise<void>((resolve,reject)=>{
            const done=()=>{controller.signal.removeEventListener("abort",abort);resolve();};
            const timer=setTimeout(done,wait);
            const abort=()=>{clearTimeout(timer);reject(new DOMException("Aborted","AbortError"));};
            controller.signal.addEventListener("abort",abort,{once:true});
            if(controller.signal.aborted)abort();
          });
          if(controller.signal.aborted||generation!==sessionId.current)continue;
          if(!job.manual&&!autoRef.current)continue;
          lastAnswerAt.current=Date.now();
          const response=await api("/api/live",{
            method:"POST",headers:{"Content-Type":"application/json"},
            body:JSON.stringify({...job,mode:modeRef.current,profileContext:currentProfile,history:answersRef.current.slice(0,3),referenceAnswers:interview&&bankRef.current?references(job.latest,currentProfile,defaultProfile,personalBank):[]})
          },controller);
          if(!response.body) throw new Error("No answer stream received.");
          const result=await readLiveStream(response.body,(partial)=>{
            if(generation===sessionId.current)setDraft(partial);
          });
          if(result && generation===sessionId.current){
            addEntry(result,response.headers.get("X-AI-Provider")||"AI");
            // Save only interview-style independent questions. Follow-ups/status require fresh context.
            if(interview&&bankRef.current&&cacheable(job.latest)&&cacheable(result.question)){
              updateLearned(addLearned(learnedRef.current,job.latest,result.answer,currentProfile));
            }
          }
        }catch(e){
          if(!controller.signal.aborted && generation===sessionId.current){
            setError(e instanceof Error?e.message:"Answer failed.");
            if((e as {status?:number})?.status===429){autoRef.current=false;setAuto(false);pending.current=null;}
          }
        }finally{
          requests.current.delete(controller);
          if(generation===sessionId.current){setDraft(null);setGenerating(false);}
        }
      }
    }finally{if(generation===sessionId.current)running.current=false;}
  },[api,defaultProfile,personalBank,addEntry,updateLearned]);
  const enqueue=useCallback((job:AnswerJob)=>{
    if(signedOut.current) return;
    const old=pending.current;
    // Coalesce speech while an answer is streaming. Manual questions take precedence.
    if(old && !job.manual && old.manual) return;
    pending.current=old && !job.manual && !old.manual ? {...job, latest:(old.latest+" "+job.latest).slice(-6000),context:old.context} : job;
    void drainAnswers();
  },[drainAnswers]);

  const prepareLocal=async()=>{
    if(localRef.current||localState==="loading"||signedOut.current)return;
    setLocalState("loading");setLocalNote("Loading the English speech model. First download can take a few minutes.");setError("");
    let worker:LocalWhisper|null=null;
    try{
      worker=new LocalWhisper(message=>{if(localRef.current===worker)setLocalNote(message);});
      localRef.current=worker;
      await worker.prepare();
      if(localRef.current!==worker)return;
      setLocalState("ready");setLocalNote("Local speech model ready. Audio stays on this Mac.");
    }catch(e){
      if(localRef.current!==worker)return;
      worker?.close();localRef.current=null;setLocalState("idle");
      setLocalNote("");setError("Local model could not load. Try again in Chrome or choose Groq audio. "+(e instanceof Error?e.message:""));
    }
  };
  const submitAudio=useCallback((samples:Float32Array,rate:number,id:number,final:boolean,chosen:"local"|"cloud")=>{
    if(!active.current || id!==captureId.current || signedOut.current)return;
    if(backlog.current>=8){setError("Speech processing is falling behind. Some audio was skipped; pause and resume if needed.");return;}
    backlog.current++;
    transcribeQueue.current=transcribeQueue.current.then(async()=>{
      if(!active.current || id!==captureId.current) return;
      const controller=new AbortController();requests.current.add(controller);
      try{
        let text="";
        if(samples.length===0){ /* End-of-turn marker after a split. */ }else if(chosen==="local"){
          if(!localRef.current)throw new Error("Prepare the local speech model again.");
          text=await localRef.current.transcribe(resampleMono(samples,rate));
        }else{
          // Limit cloud audio to one request per 8s; default local mode never sends audio.
          const wait=Math.max(0,cloudNextAt.current-Date.now());
          if(wait)await new Promise<void>((resolve,reject)=>{
            const done=()=>{controller.signal.removeEventListener("abort",abort);resolve();};
            const timer=setTimeout(done,wait);
            const abort=()=>{clearTimeout(timer);reject(new DOMException("Aborted","AbortError"));};
            controller.signal.addEventListener("abort",abort,{once:true});
            if(controller.signal.aborted)abort();
          });
          if(controller.signal.aborted||id!==captureId.current)return;
          cloudNextAt.current=Date.now()+8000;
          const form=new FormData();form.append("audio",encodeWav(samples,rate),"speech.wav");
          const response=await api("/api/transcribe",{method:"POST",body:form},controller);
          text=String((await response.json()).text||"");
        }
        if(id!==captureId.current || !active.current)return;
        text=text.trim();
        if(text&&!/^\[.*\]$/.test(text)){
          if(!speechBuffer.current)speechContext.current=transcriptRef.current.map(s=>s.text).join("\n").slice(-5000);
          transcriptRef.current=[...transcriptRef.current,{text,time:time()}].slice(-500);
          setTranscript(transcriptRef.current);
          speechBuffer.current=(speechBuffer.current+" "+text).trim().slice(-3000);
        }
        // A final segment is emitted at the end of a spoken turn. Combine split chunks.
        if(final||speechBuffer.current.length>=1500){
          const latest=speechBuffer.current;speechBuffer.current="";
          if(autoRef.current&&likelyQuestion(latest,modeRef.current==="personal")){
            enqueue({latest,context:speechContext.current,manual:false});
          }
        }
      }catch(e){
        if(!controller.signal.aborted && id===captureId.current){
          pause();
          setError((e instanceof Error?e.message:"Speech recognition failed.")+" Listening paused; prepare local speech or choose an available engine.");
        }
      }finally{requests.current.delete(controller);if(id===captureId.current)backlog.current=Math.max(0,backlog.current-1);}
    });
  },[api,enqueue,pause]);

  const start=async()=>{
    if(!consent || connecting.current || active.current || signedOut.current || (engine==="local"&&localState!=="ready"))return;
    setError("");setStatus("Connecting");setCaptureBusy(true);
    connecting.current=true;
    const id=++captureId.current;
    const capture=blankCapture();captureRef.current=capture;
    const stale=()=>id!==captureId.current || signedOut.current;
    const add=(stream:MediaStream)=>{
      if(stale()){stream.getTracks().forEach(track=>track.stop());return false;}
      capture.streams.push(stream);return true;
    };
    try{
      if(source==="tab"){
        if(!navigator.mediaDevices?.getDisplayMedia)throw new Error("Use desktop Chrome or Edge for shared tab audio.");
        const stream=await navigator.mediaDevices.getDisplayMedia({video:true,audio:true});
        if(!add(stream))return;
        if(!stream.getAudioTracks().length)throw new Error("No audio was shared. Select the meeting tab and enable Share tab audio.");
      }
      if(source==="mic" || includeMic){
        const stream=await navigator.mediaDevices.getUserMedia({audio:{echoCancellation:true,noiseSuppression:true,autoGainControl:true}});
        if(!add(stream))return;
      }
      if(stale())return;
      const context=new AudioContext();capture.context=context;
      await context.resume();
      await context.audioWorklet.addModule("/speech-capture.js");
      if(stale())return;
      const node=new AudioWorkletNode(context,"speech-capture");capture.node=node;
      const mixer=context.createGain();
      mixer.gain.value=capture.streams.length>1?.5:1;
      for(const stream of capture.streams){
        context.createMediaStreamSource(new MediaStream(stream.getAudioTracks())).connect(mixer);
        for(const track of stream.getTracks())track.onended=()=>{if(id===captureId.current)pause();};
      }
      mixer.connect(node);
      const silent=context.createGain();silent.gain.value=0;node.connect(silent).connect(context.destination);
      node.port.onmessage=(event:MessageEvent<{samples:Float32Array;rate:number;final:boolean}>)=>submitAudio(event.data.samples,event.data.rate,id,event.data.final,engine);
      node.onprocessorerror=()=>{if(id===captureId.current){pause();setError("Audio processing stopped. Start listening again.");}};
      active.current=true;setStatus("Listening");
    }catch(e){
      if(!stale()){releaseCapture();setCaptureBusy(false);setStatus("Ready");setError(e instanceof Error?e.message:"Could not capture audio.");}
    }finally{
      if(id===captureId.current){connecting.current=false;setCaptureBusy(false);}
    }
  };
  const switchMode=(next:Mode)=>{
    if(next===modeRef.current)return;
    memories.current[modeRef.current]={transcript:transcriptRef.current,answers:answersRef.current,summary};
    pause();
    modeRef.current=next;setMode(next);
    const saved=memories.current[next];
    transcriptRef.current=saved.transcript;answersRef.current=saved.answers;
    setTranscript(saved.transcript);setAnswers(saved.answers);setSummary(saved.summary);
    setSource(next==="personal"?"mic":"tab");setIncludeMic(false);setConsent(false);
    setAuto(true);autoRef.current=true;setStatus("Ready");setQuestion("");setError("");setCopyNote("");
  };
  const manualAnswer=(event?:FormEvent)=>{
    event?.preventDefault();
    const latest=question.trim();
    if(!latest || generating)return;
    setError("");setQuestion("");
    enqueue({latest,context:transcriptRef.current.map(s=>s.text).join("\n"),manual:true});
  };
  const answerLatest=()=>{
    if(generating || !transcriptRef.current.length)return;
    setError("");
    const segments=transcriptRef.current;
    enqueue({latest:segments.slice(-3).map(s=>s.text).join(" "),context:segments.slice(0,-3).map(s=>s.text).join("\n"),manual:true});
  };
  const openFloat=async()=>{
    if(floatRef.current && !floatRef.current.closed){floatRef.current.focus();return;}
    setFloatNote("");
    try{
      const pip=(window as PiPBrowser).documentPictureInPicture;
      const popup=pip?await pip.requestWindow({width:430,height:520}):window.open("","meeting-copilot-float","popup,width=430,height=520");
      if(!popup)throw new Error("Allow pop-ups or use Chrome for always-on-top mode.");
      if(signedOut.current){popup.close();return;}
      floatRef.current=popup;
      popup.document.title="Meeting Copilot • Live answers";
      popup.document.documentElement.lang="en";
      for(const style of document.querySelectorAll("link[rel=stylesheet],style"))popup.document.head.appendChild(style.cloneNode(true));
      popup.document.body.className="float-body";
      const host=popup.document.createElement("div");popup.document.body.replaceChildren(host);
      setFloatHost(host);
      if(!pip)setFloatNote("Opened a regular pop-up. This browser does not support always-on-top. Use side-by-side windows or desktop Chrome.");
      popup.addEventListener("pagehide",()=>{if(floatRef.current===popup){floatRef.current=null;setFloatHost(null);}},{once:true});
    }catch(e){setFloatNote(e instanceof Error?e.message:"Could not open floating mode.");}
  };
  const signOut=async()=>{
    if(signedOut.current)return;
    signedOut.current=true;setSigningOut(true);pause();closeFloat();
    try{
      const response=await fetch("/api/auth",{method:"DELETE",cache:"no-store"});
      if(!response.ok)throw new Error("Sign out failed. Try again.");
      window.location.replace("/");
    }catch(e){signedOut.current=false;setSigningOut(false);setError(e instanceof Error?e.message:"Sign out failed.");}
  };
  const clearMeeting=()=>{
    if(!window.confirm("Clear the current conversation and answers? Your saved profile will be kept."))return;
    pause();transcriptRef.current=[];answersRef.current=[];setTranscript([]);setAnswers([]);setSummary("");setError("");setStatus("Ready");
  };
  const saveProfile=()=>{
    try{localStorage.setItem(profileKey,profile);setProfileNote("Saved on this browser.");}
    catch{setProfileNote("Browser storage is unavailable. Changes apply to this session only.");}
  };
  const recap=async()=>{
    if(!transcript.length || summaryBusy)return;
    const generation=sessionId.current,controller=new AbortController();requests.current.add(controller);setSummaryBusy(true);
    try{
      const response=await api("/api/assistant",{method:"POST",headers:{"Content-Type":"application/json"},body:JSON.stringify({mode:"summary",transcript:transcriptRef.current.map(s=>s.text).join("\n"),profileContext:profileRef.current})},controller);
      const data=await response.json();if(generation===sessionId.current)setSummary(String(data.answer||""));
    }catch(e){if(!controller.signal.aborted)setError(e instanceof Error?e.message:"Recap failed.");}
    finally{requests.current.delete(controller);if(generation===sessionId.current)setSummaryBusy(false);}
  };
  const current=draft||answers[0];
  const currentSource=draft?"AI streaming":answers[0]?.source;
  const useBankAnswer=(match:Match)=>{if(generating)return;addEntry({question:match.question,answer:match.answer},match.source);setProvider("Local bank");};
  const copy=async(doc?:Window)=>{
    if(!current?.answer)return;
    try{await (doc||window).navigator.clipboard.writeText(current.answer);setCopyNote("Copied");}
    catch{setCopyNote("Select and copy the text manually.");}
  };
  const answerCard=(floating=false)=>(
    <div className={floating?"float-card":"live-card"}>
      <div className="live-head"><div><div className="live-label">LIVE ANSWER</div><h2>{generating?"Thinking…":mode==="personal"?"AI response":"Your suggested response"}</h2></div><span className={status==="Listening"?"live-indicator active":"live-indicator"}><i/>{status}</span></div>
      {current?<><div className="detected"><span>{mode==="personal"?"You asked":"Question"}{currentSource?" · "+(currentSource==="Learned"?"Learned draft — verify":currentSource):""}</span><strong>{current.question}</strong></div><div className="response-text" style={{fontSize:font}} aria-live="polite">{current.answer || "Preparing a response…"}{draft&&<span className="stream-caret">▍</span>}</div></>:<div className="answer-empty"><span className="answer-symbol" aria-hidden="true">✳</span><h3>{mode==="personal"?"How can I help?":"Ready for the next question"}</h3><p>{mode==="personal"?"Type below or start your microphone to talk to your AI assistant.":"Speak or share meeting audio. A suggested first-person response will appear here automatically."}</p></div>}
      <div className="answer-tools">{currentSource&&["Preloaded","Learned","Reviewed"].includes(currentSource)&&<button className="quiet" disabled={generating} onClick={()=>enqueue({latest:current.question,context:transcriptRef.current.map(s=>s.text).join("\n"),manual:true,forceAI:true})}>Ask AI instead</button>}<button className="quiet" disabled={!current?.answer} onClick={()=>void copy(floating?floatRef.current||undefined:undefined)}>Copy answer</button><button className="quiet" disabled={!transcript.length||generating} onClick={answerLatest}>Answer latest</button><button className="quiet" aria-label="Smaller answer text" onClick={()=>setFont(v=>Math.max(13,v-1))}>A−</button><button className="quiet" aria-label="Larger answer text" onClick={()=>setFont(v=>Math.min(28,v+1))}>A+</button></div>
      {copyNote&&<p className="status-message" role="status">{copyNote}</p>}
      {floating&&<><div className="float-controls"><button className="quiet" onClick={()=>{autoRef.current=!auto;setAuto(!auto);if(auto && pending.current && !pending.current.manual)pending.current=null;}}>{auto?"Auto answers on":"Auto answers off"}</button><button className="quiet" disabled={status!=="Listening"&&status!=="Connecting"} onClick={pause}>Pause capture</button><button className="quiet" onClick={closeFloat}>Close</button></div><p className="muted small">{status==="Paused"?"Resume from the main tab.":status==="Ready"?"Start listening from the main tab.":mode==="personal"?"Speak naturally or ask in the main tab.":"Review suggestions before responding."}</p>{error&&<div className="error-box" role="alert">{error}</div>}{answers.length>1&&<details className="float-history"><summary>Previous answers</summary>{answers.slice(1,6).map(a=><div key={a.id}><strong>{a.question}</strong><p>{a.answer}</p></div>)}</details>}</>}
    </div>
  );
  if(assessmentOpen)return <AssessmentStudio onBack={()=>setAssessmentOpen(false)} onSignOut={signOut} onExpire={expire} signingOut={signingOut} error={error}/>;
  if(careerOpen)return <CareerStudio profile={profile} defaultProfile={defaultProfile} personalBank={personalBank} starterStories={starterStories} onBack={()=>setCareerOpen(false)} onSignOut={signOut} onExpire={expire} signingOut={signingOut} error={error}/>;
  return <main className="copilot-shell">
    <header className="copilot-top"><div className="brand"><span className="brand-mark">✳</span> Meeting Copilot</div><div className="top-actions"><span className="powered">{provider||"Free-tier AI"}</span><button className="quiet" onClick={signOut} disabled={signingOut}>{signingOut?"Signing out…":"Sign out"}</button></div></header>
    <section className="copilot-title"><div><h1>{mode==="personal"?"Your personal AI":"Think clearly. Respond naturally."}</h1><p>{mode==="personal"?"Talk to your AI or type a question.":"Live, personal answer suggestions based on your experience."}</p></div><button className="primary-button float-launch" onClick={()=>void openFloat()}>{floatHost?"Focus floating copilot":"Open floating copilot ↗"}</button></section>
    <div className="mode-switch" role="group" aria-label="Assistant mode"><button className={mode==="meeting"?"selected":""} aria-pressed={mode==="meeting"} onClick={()=>switchMode("meeting")}>Meeting copilot</button><button className={mode==="personal"?"selected":""} aria-pressed={mode==="personal"} onClick={()=>switchMode("personal")}>Personal AI</button><button onClick={()=>{pause();closeFloat();setError("");setCareerOpen(true);}}>Career studio</button><button onClick={()=>{pause();closeFloat();setError("");setAssessmentOpen(true);}}>Assessment studio</button></div>
    {floatNote&&<p className="status-message" role="status">{floatNote}</p>}
    {error&&<div className="error-box global-error" role="alert">{error}<button className="quiet" onClick={()=>setError("")}>Dismiss</button></div>}
    <div className="copilot-grid">
      <section className="answer-column">
        {answerCard()}
        <form className="panel quick-question" onSubmit={manualAnswer}><label htmlFor="manual-question">{mode==="personal"?"Chat with your AI":"Ask or test a question"}</label><div className="question-row"><input id="manual-question" value={question} onChange={e=>setQuestion(e.target.value)} placeholder={mode==="personal"?"Ask me anything…":"Tell me about yourself…"} /><button className="primary-button" disabled={!question.trim()||generating}>Answer</button></div></form>
        <div className="panel history-card"><div className="section-heading"><h2>Answer history</h2><span>{answers.length} answers</span></div>{!answers.length?<p className="muted">Completed responses will appear here.</p>:answers.map(a=><article className="history-entry" key={a.id}><div><time>{a.time}{a.source?" · "+a.source:""}</time><strong>{a.question}</strong></div><p>{a.answer}</p></article>)}</div>
      </section>
      <aside className="side-column">
        {mode==="meeting"&&<KnowledgeBank items={learned} profile={profile} defaultProfile={defaultProfile} personalBank={personalBank} onUpdate={updateLearned} onUse={useBankAnswer} enabled={bankEnabled} onToggle={b=>{bankRef.current=b;setBankEnabled(b);}} hits={bankHits}/>}
        <section className="panel control-card"><div className="section-heading"><h2>Audio session</h2><span className={status==="Listening"?"live-indicator active":"live-indicator"}><i/>{status}</span></div>
          <label className="field-label" htmlFor="speech-engine">Speech recognition</label><select id="speech-engine" value={engine} onChange={e=>{releaseCapture();setEngine(e.target.value as "local"|"cloud");setConsent(false);}} disabled={status==="Listening"||captureBusy||localState==="loading"}><option value="local">Local Whisper — no speech API calls</option><option value="cloud">Groq audio — limited free tier</option></select>
          {engine==="local"&&<><button type="button" className="secondary-button wide" disabled={localState!=="idle"||captureBusy||status==="Listening"} onClick={()=>void prepareLocal()}>{localState==="loading"?"Preparing local AI…":localState==="ready"?"Local AI ready":"Prepare local AI"}</button><p className="muted" role="status">{localNote||"One-time model download, then speech runs in the browser. Cloud answers use text only."}</p>{localState==="loading"&&<button type="button" className="quiet" onClick={releaseCapture}>Cancel model setup</button>}</>}
          <label className="field-label" htmlFor="source">Listen to</label><select id="source" value={source} onChange={e=>setSource(e.target.value as "tab"|"mic")} disabled={status==="Listening"||captureBusy}>{mode==="meeting"&&<option value="tab">Shared meeting tab / system audio</option>}<option value="mic">Microphone only</option></select>
          {source==="tab"&&<label className="check-line"><input type="checkbox" checked={includeMic} onChange={e=>setIncludeMic(e.target.checked)} disabled={status==="Listening"||captureBusy}/> Include my microphone</label>}
          <label className="check-line"><input type="checkbox" checked={consent} onChange={e=>setConsent(e.target.checked)} disabled={status==="Listening"||captureBusy}/> {mode==="personal"?(engine==="local"?"I agree to local speech processing and cloud text answers.":"I agree to send my microphone audio and text to Groq."):(engine==="local"?"I have permission to capture this conversation and send relevant text to AI.":"I have permission to send this conversation to Groq for processing.")}</label>
          {status==="Listening"||status==="Connecting"?<button className="secondary-button wide" onClick={pause}>Pause listening</button>:<button className="primary-button wide" disabled={!consent||captureBusy||signingOut||(engine==="local"&&localState!=="ready")} onClick={()=>void start()}>{status==="Paused"?"Resume listening":"Start listening"}</button>}
          <label className="check-line auto-switch"><input type="checkbox" checked={auto} onChange={e=>{autoRef.current=e.target.checked;setAuto(e.target.checked);if(!e.target.checked && pending.current && !pending.current.manual)pending.current=null;}}/> Generate answers automatically</label>
          <p className="muted">{mode==="personal"?"Speak through your microphone. Replies appear in text.":"Choose the Chime, Meet, Zoom or Teams tab and enable sharing audio. Headphones are recommended if mixing your mic."}</p><button className="quiet" onClick={clearMeeting}>{mode==="personal"?"Clear chat":"Clear meeting"}</button>
        </section>
        <section className="panel control-card"><div className="section-heading"><h2>Professional profile</h2><button className="quiet" onClick={()=>setShowProfile(v=>!v)}>{showProfile?"Hide":"Edit"}</button></div><p className="muted">Resume and current work context used for first-person answers.</p>{showProfile&&<><textarea aria-label="Professional profile and work context" value={profile} onChange={e=>{profileRef.current=e.target.value;setProfile(e.target.value);}}/><div className="answer-tools"><button className="small-button" onClick={saveProfile}>Save profile</button><button className="quiet" onClick={()=>{profileRef.current=defaultProfile;setProfile(defaultProfile);try{localStorage.removeItem(profileKey);}catch{}setProfileNote("Restored resume profile.");}}>Reset</button></div><p className="status-message">{profileNote}</p></>}</section>
        <section className="panel control-card"><div className="section-heading"><h2>Transcript</h2><button className="quiet" onClick={()=>setShowTranscript(v=>!v)}>{showTranscript?"Hide":"Show"}</button></div><p className="muted">{transcript.length} speech segments · Background context</p>{showTranscript&&<div className="secondary-transcript">{transcript.length?transcript.map((s,i)=><p key={i}><time>{s.time}</time>{s.text}</p>):<p>Nothing captured yet.</p>}</div>}</section>
        <section className="panel control-card"><div className="section-heading"><h2>{mode==="personal"?"Conversation recap":"Meeting recap"}</h2><button className="quiet" disabled={!transcript.length||summaryBusy} onClick={()=>void recap()}>{summaryBusy?"Generating…":"Generate"}</button></div>{summary?<p className="recap-text">{summary}</p>:<p className="muted">Decisions, action items and open questions.</p>}</section>
      </aside>
    </div>
    <footer className="copilot-footer">v{appVersion} · Local mode keeps audio on this device; answer text and profile context go to Groq or the configured OpenRouter fallback. Cloud audio is optional. Keep your meeting tab open; follow meeting consent and company AI-use rules. Verify suggestions before using them.</footer>
    {floatHost&&createPortal(answerCard(true),floatHost)}
  </main>;
}
