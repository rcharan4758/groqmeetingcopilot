"use client";
import {useState} from "react";
import {BANK,profileFingerprint,type Learned,type Match,type BankEntry} from "@/lib/knowledge";
type Props={items:Learned[];profile:string;defaultProfile:string;personalBank:BankEntry[];onUpdate:(items:Learned[])=>void;onUse:(match:Match)=>void;enabled:boolean;onToggle:(b:boolean)=>void;hits:number};
export default function KnowledgeBank({items,profile,defaultProfile,personalBank,onUpdate,onUse,enabled,onToggle,hits}:Props){
  const [open,setOpen]=useState(false),[search,setSearch]=useState(""),[category,setCategory]=useState("All"),[edit,setEdit]=useState<string|null>(null),[answer,setAnswer]=useState("");
  const fp=profileFingerprint(profile),learned=items.filter(e=>e.profile===fp);
  const available=profile===defaultProfile?[...personalBank,...BANK]:BANK;
  const categories=["All","Learned",...new Set(available.map(e=>e.category))];
  const term=search.trim().toLowerCase();
  const matches=(q:string,a:string)=>!term||(q+" "+a).toLowerCase().includes(term);
  const seed=available.filter(e=>(category==="All"||category===e.category)&&matches(e.question,e.answer));
  const drafts=learned.filter(e=>(category==="All"||category==="Learned")&&matches(e.question,e.answer));
  function exportBank(){
    const data={version:1,preloaded:available.map(({category,question,answer})=>({category,question,answer})),learned:learned.map(({question,answer,reviewed,date})=>({question,answer,reviewed,date}))};
    const u=URL.createObjectURL(new Blob([JSON.stringify(data,null,2)],{type:"application/json"}));
    const a=document.createElement("a");a.href=u;a.download="meeting-copilot-interview-handbook.json";a.click();setTimeout(()=>URL.revokeObjectURL(u),1000);
  }
  return <section className="panel control-card"><div className="section-heading"><h2>Interview knowledge bank</h2><button className="quiet" onClick={()=>setOpen(v=>!v)}>{open?"Hide":"Browse"}</button></div>
    <p className="muted">{available.length} preloaded answers · {learned.length} learned · {hits} API calls avoided this session.</p>
    <label className="check-line"><input type="checkbox" checked={enabled} onChange={e=>onToggle(e.target.checked)}/> Search locally before calling AI</label>
    <p className="muted small">For practice or permitted interview assistance. Learned answers are drafts until reviewed. Stored in this browser; no cloud database.</p>
    {profile!==defaultProfile&&<p className="muted small">Personalized starter answers are hidden because your profile has changed. Generic answers and learned entries for this profile remain available.</p>}
    {open&&<><label className="field-label" htmlFor="bank-search">Search handbook</label><input id="bank-search" value={search} onChange={e=>setSearch(e.target.value)} placeholder="e.g. SQS, system design, ownership"/>
    <select aria-label="Knowledge category" value={category} onChange={e=>setCategory(e.target.value)}>{categories.map(c=><option key={c}>{c}</option>)}</select>
    <div className="answer-tools"><button className="quiet" onClick={exportBank}>Export handbook</button><button className="quiet" disabled={!learned.length} onClick={()=>{if(confirm("Forget learned answers for this profile?"))onUpdate(items.filter(e=>e.profile!==fp));}}>Clear learned</button></div>
    <div className="knowledge-list">{drafts.map(e=><details key={e.id}><summary>{e.question} <span className="muted small">{e.reviewed?"Reviewed":"Learned draft"}</span></summary>{edit===e.id?<><textarea value={answer} onChange={ev=>setAnswer(ev.target.value)} aria-label="Edit learned answer"/><button className="small-button" disabled={!answer.trim()} onClick={()=>{onUpdate(items.map(x=>x.id===e.id?{...x,answer:answer.trim(),reviewed:true}:x));setEdit(null);}}>Save & mark reviewed</button><button className="quiet" onClick={()=>setEdit(null)}>Cancel</button></>:<><p>{e.answer}</p><div className="answer-tools"><button className="quiet" onClick={()=>onUse({id:e.id,question:e.question,answer:e.answer,source:e.reviewed?"Reviewed":"Learned"})}>Practice answer</button><button className="quiet" onClick={()=>{setEdit(e.id);setAnswer(e.answer);}}>Review/edit</button><button className="quiet" onClick={()=>onUpdate(items.filter(x=>x.id!==e.id))}>Forget</button></div></>}</details>)}
    {seed.map(e=><details key={e.id}><summary>{e.question} <span className="muted small">{e.category}</span></summary><p>{e.answer}</p><button className="quiet" onClick={()=>onUse({id:e.id,question:e.question,answer:e.answer,source:"Preloaded"})}>Practice answer</button></details>)}
    {!seed.length&&!drafts.length&&<p className="muted">No matching questions.</p>}</div></>}
  </section>;
}
