"use client";
import {useEffect,useRef,useState} from "react";
import {splitExplanation} from "@/lib/reference-format";
type Provider="local"|"cloud";
type Draft={key:string;answer:string;provider:string};
const STORE="practice-image-review-v1";
export default function PracticeVision({onExpire}:{onExpire:()=>void}){
 const [image,setImage]=useState(""),[question,setQuestion]=useState(""),[attempt,setAttempt]=useState(""),[confirmed,setConfirmed]=useState(false),[provider,setProvider]=useState<Provider>("cloud"),[answer,setAnswer]=useState(""),[source,setSource]=useState(""),[busy,setBusy]=useState(false),[loading,setLoading]=useState(false),[error,setError]=useState(""),[status,setStatus]=useState(""),[draftKey,setDraftKey]=useState("");
 const req=useRef<AbortController|null>(null),version=useRef(0);
 useEffect(()=>()=>{req.current?.abort();version.current++;},[]);
 function reset(){req.current?.abort();req.current=null;setBusy(false);setAnswer("");setSource("");setDraftKey("");setError("");setStatus("");}
 async function upload(file:File){
  reset();setImage("");setConfirmed(false);setLoading(true);const id=++version.current;
  try{
   if(!["image/png","image/jpeg","image/webp"].includes(file.type)||file.size>12*1024*1024)throw new Error("Choose a PNG, JPEG or WebP image smaller than 12 MB.");
   const bitmap=await createImageBitmap(file);let data="";
   try{const scale=Math.min(1,1800/Math.max(bitmap.width,bitmap.height));const canvas=document.createElement("canvas");
    canvas.width=Math.max(1,Math.round(bitmap.width*scale));canvas.height=Math.max(1,Math.round(bitmap.height*scale));const ctx=canvas.getContext("2d");
    if(!ctx)throw new Error("Image preview unavailable.");
    ctx.fillStyle="#fff";ctx.fillRect(0,0,canvas.width,canvas.height);ctx.drawImage(bitmap,0,0,canvas.width,canvas.height);
    data=canvas.toDataURL("image/png");if(data.length>Math.ceil(2*1024*1024/3)*4)data=canvas.toDataURL("image/jpeg",.88);
    if(data.length>Math.ceil(2*1024*1024/3)*4)throw new Error("Image is too detailed. Crop it to the relevant figure and try again.");
   }finally{bitmap.close();}
   if(id===version.current)setImage(data);
  }catch(e){if(id===version.current)setError(e instanceof Error?e.message:"Unable to read image.");}finally{if(id===version.current)setLoading(false);}
 }
 async function review(){
  if(!confirmed||!image||!question.trim()||!attempt.trim()||busy||loading)return;
  reset();const controller=new AbortController();req.current=controller;setBusy(true);
  try{
   const hash=await crypto.subtle.digest("SHA-256",new TextEncoder().encode(JSON.stringify([image,question.trim(),attempt.trim()])));
   const key=Array.from(new Uint8Array(hash),x=>x.toString(16).padStart(2,"0")).join("");
   if(controller.signal.aborted)return;
   let cached:Draft|undefined;try{const items:Draft[]=JSON.parse(localStorage.getItem(STORE)||"[]");if(Array.isArray(items))cached=items.find(d=>d.key===key&&typeof d.answer==="string");}catch{}
   if(cached){setAnswer(cached.answer);setSource("Saved practice review");setDraftKey(key);return;}
   const r=await fetch("/api/practice-vision",{method:"POST",headers:{"Content-Type":"application/json"},body:JSON.stringify({image,question,attempt,practiceReview:true,provider}),signal:controller.signal});
   const data=await r.json();if(controller.signal.aborted)return;if(r.status===401&&data.code==="AUTH_REQUIRED"){onExpire();return;}if(!r.ok)throw new Error(data.error||"Vision unavailable.");
   setAnswer(data.answer);setSource(data.provider);setDraftKey(key);
  }catch(e){if(!controller.signal.aborted)setError(e instanceof Error?e.message:"Vision unavailable.");}finally{if(!controller.signal.aborted)setBusy(false);}
 }
 function save(){if(!draftKey||!answer)return;try{const raw=JSON.parse(localStorage.getItem(STORE)||"[]");const items:Array<Draft>=Array.isArray(raw)?raw:[];localStorage.setItem(STORE,JSON.stringify([{key:draftKey,answer,provider:source},...items.filter(d=>d.key!==draftKey)].slice(0,75)));setStatus("Reviewed explanation saved on this browser. Image not stored.");}catch{setError("Browser storage unavailable.");}}
 return <div className="career-grid"><section className="panel career-panel"><h2>Visual practice review</h2><p className="muted">Review a chart, diagram, table or coding screenshot from your own practice after attempting it. Upload only material you are allowed to share; crop out personal or employer information.</p>
 <label className="field-label">Practice image<input type="file" accept="image/png,image/jpeg,image/webp" disabled={loading} onChange={e=>{const f=e.target.files?.[0];if(f)void upload(f);e.target.value="";}}/></label>
 {/* eslint-disable-next-line @next/next/no-img-element */}
 {image&&<img className="practice-vision-preview" src={image} alt="Practice image selected for review"/>}
 {loading&&<p role="status">Preparing image…</p>}
 {image&&<button className="quiet" onClick={()=>{version.current++;reset();setImage("");setConfirmed(false);}}>Remove image</button>}
 <label className="field-label">Question or figure to review<textarea rows={3} maxLength={3000} value={question} onChange={e=>{reset();setQuestion(e.target.value);}} placeholder="What does the graph ask you to calculate?"/></label>
 <label className="field-label">Your attempt<textarea rows={3} maxLength={3000} value={attempt} onChange={e=>{reset();setAttempt(e.target.value);}} placeholder="Describe your calculation, chosen answer, or where you got stuck."/></label>
 <label className="field-label">Vision provider<select value={provider} onChange={e=>{reset();setConfirmed(false);setProvider(e.target.value as Provider);}}><option value="cloud">Free OpenRouter (Vercel)</option><option value="local">Local Ollama (Mac development)</option></select></label>
 <p className="muted small">{provider==="cloud"?"The selected image and your text will be sent to a free cloud model when you request review. Do not upload sensitive material.":"The image is processed by Ollama on the same Mac as the local development server. No cloud fallback."}</p>
 <label className="check-line"><input type="checkbox" checked={confirmed} onChange={e=>{reset();setConfirmed(e.target.checked);}}/>This is material I can use for post-attempt practice review, and I approve the selected provider.</label>
 <button className="primary-button" disabled={!image||!confirmed||!question.trim()||!attempt.trim()||busy||loading} onClick={()=>void review()}>{busy?"Reviewing image…":"Review my practice attempt"}</button>
 <button className="quiet" disabled={busy} onClick={()=>{try{localStorage.removeItem(STORE);setStatus("Saved visual reviews cleared.");}catch{setError("Browser storage unavailable.");}}}>Clear saved visual reviews</button>
 {error&&<p className="error-box" role="alert">{error}</p>}<p role="status" className="muted small">{status}</p></section>
 <section className="panel career-panel"><h2>Visual explanation</h2>{busy?<p role="status">Reading the selected figure and checking your approach…</p>:answer?<><div className="assessment-ai"><strong>{source} · verify values</strong><div className="reference-formatted">{splitExplanation(answer).map((p,i)=>p.kind==="code"?<pre key={i}><code>{p.text}</code></pre>:<p key={i} className="career-pre">{p.text}</p>)}</div></div><button className="secondary-button" onClick={save}>Save reviewed explanation</button></>:<p className="muted">The study explanation will appear here. Check any extracted values against the original image.</p>}</section></div>;
}
