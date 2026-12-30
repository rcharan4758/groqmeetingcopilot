import { BANK, type BankEntry } from "./interview-bank";
export type Learned={id:string;question:string;answer:string;profile:string;date:string;reviewed:boolean};
export type Match={question:string;answer:string;source:"Preloaded"|"Learned"|"Reviewed";id:string};
export const STORAGE_KEY="meeting-copilot-learned-v1";
export function normalize(q:string){
  return q.toLowerCase().normalize("NFKC").replace(/['’]/g,"").replace(/n\s*\+\s*1/g,"n plus one").replace(/[^a-z0-9\s]/g," ").replace(/\s+/g," ").trim()
    .replace(/^(?:hi|hey|hello|okay|ok|so|well|please)\b\s*/g,"")
    .replace(/^(?:can|could|would) you\s+/,"").replace(/\s+(?:please|for me)$/,"").trim();
}
const stop=new Set("a an the is are do does did you your me us i we of to in on with for and or about how what explain describe tell give would could can".split(" "));
const synonym:Record<string,string>={failed:"failure",failures:"failure",failing:"failure",messages:"message",queues:"queue",handling:"handle",handles:"handle",retries:"retry",retrying:"retry",differences:"difference",versus:"vs",compare:"vs",comparisons:"vs",designing:"design",designed:"design",technologies:"technology",systems:"system",questions:"question",experienced:"experience"};
function words(q:string){return new Set(normalize(q).split(" ").filter(t=>t&&!stop.has(t)).map(t=>synonym[t]||t));}
function overlap(a:Set<string>,b:Set<string>){const both=[...a].filter(t=>b.has(t)).length;return {both,score:both/Math.max(1,new Set([...a,...b]).size)};}
export function profileFingerprint(text:string){
  // A local namespace, not a cryptographic signature or privacy protection.
  let h=2166136261;for(let i=0;i<text.length;i++)h=Math.imul(h^text.charCodeAt(i),16777619);
  return (h>>>0).toString(16)+":"+text.length;
}
export function cacheable(question:string){
  const q=normalize(question);
  // Never automatically learn dynamic facts, contextual follow-ups, compensation or employer commitments.
  return q.length>=12&&q.length<=240&&/^(?:explain|define|describe your experience|tell me about your|compare|design|implement|what (?:is|are)|how (?:does|do you|would you)|why (?:is|does)|when would you|difference between|walk me through)\b/.test(q)&&!/\b(?:today|yesterday|tomorrow|last week|next week|deadline|salary|compensation|visa|availability|notice period|current|currently|this|that|it|them|that example|what about|how about|follow up|mentioned|earlier|above|previous answer|those|these|estimate|exactly how many)\b/.test(q)&&((question.match(/\?/g)||[]).length<=1);
}
export function lookup(question:string,learned:Learned[],profile:string,defaultProfile:string,personalBank:BankEntry[]=[]):Match|null{
  const q=normalize(question);
  if(!q||q.length>300||(question.match(/\?/g)||[]).length>1)return null;
  const fp=profileFingerprint(profile);
  const own=learned.find(e=>e.profile===fp&&normalize(e.question)===q);
  if(own)return {id:own.id,question:own.question,answer:own.answer,source:own.reviewed?"Reviewed":"Learned"};
  const entries=profile===defaultProfile?[...personalBank,...BANK]:BANK;
  for(const e of entries)if([e.question,...e.aliases].some(a=>normalize(a)===q))return {id:e.id,question:e.question,answer:e.answer,source:"Preloaded"};
  // Conservative paraphrase matching: only use nearly identical meaningful words,
  // avoid negation/constraints and ambiguous ties. Learned drafts are exact-only by design.
  if(/\b(?:not|never|without|except|instead|why|when|tradeoffs|trade offs|follow up|what about|how about|example|specific|your experience)\b/.test(q))return null;
  const tokens=words(q);if(tokens.size<3)return null;
  const candidates=entries.map(e=>{
    const best=Math.max(...[e.question,...e.aliases].map(a=>{const b=words(a),o=overlap(tokens,b);return o.both>=3&&o.both===tokens.size&&b.size<=tokens.size+1?o.score:0;}));
    return {e,best};
  }).sort((a,b)=>b.best-a.best);
  const first=candidates[0],second=candidates[1];
  if(first&&first.best>=.80&&first.best-(second?.best||0)>=.10)return {id:first.e.id,question:first.e.question,answer:first.e.answer,source:"Preloaded"};
  return null;
}
export function references(question:string,profile:string,defaultProfile:string,personalBank:BankEntry[]=[]){
  const tokens=words(question);
  if(tokens.size<2)return [];
  const entries=profile===defaultProfile?[...personalBank,...BANK]:BANK;
  return entries.map(e=>({e,score:Math.max(...[e.question,...e.aliases].map(a=>{const o=overlap(tokens,words(a));return o.both>=2?o.score:0;}))}))
    .filter(x=>x.score>=.35).sort((a,b)=>b.score-a.score).slice(0,2)
    .map(({e})=>({question:e.question,answer:e.answer.slice(0,850)}));
}
export function readLearned():Learned[]{
  try{const raw=JSON.parse(localStorage.getItem(STORAGE_KEY)||"[]");return Array.isArray(raw)?raw.filter((x:Learned)=>typeof x?.id==="string"&&typeof x.question==="string"&&typeof x.answer==="string"&&typeof x.profile==="string").slice(0,350):[];}catch{return [];}
}
export function writeLearned(items:Learned[]){try{localStorage.setItem(STORAGE_KEY,JSON.stringify(items.slice(0,350)));return true;}catch{return false;}}
export function addLearned(items:Learned[],question:string,answer:string,profile:string,reviewed=false):Learned[]{
  const fp=profileFingerprint(profile),q=normalize(question);
  if(!q||!answer.trim())return items;
  const old=items.find(e=>e.profile===fp&&normalize(e.question)===q);
  const entry:Learned={id:old?.id||`learned-${Date.now()}-${Math.random().toString(36).slice(2,8)}`,question:question.trim().slice(0,1000),answer:answer.trim().slice(0,8000),profile:fp,date:new Date().toISOString(),reviewed};
  return [entry,...items.filter(e=>e.id!==entry.id)].slice(0,350);
}
export { BANK };
export type {BankEntry};
