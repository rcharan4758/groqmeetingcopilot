type Message={role:string;content:string};
type Provider={name:string;key:string;model:string;url:string;rpm:number;daily:number};
type Ledger={calls:number[];blockedUntil:number};
const ledgers=new Map<string,Ledger>();
const minute=60000,day=86400000;
export class FreeAIError extends Error {
  constructor(message:string,public status=429,public retryAfter=60){super(message);}
}
function ledger(name:string):Ledger {
  let entry=ledgers.get(name);if(!entry){entry={calls:[],blockedUntil:0};ledgers.set(name,entry);}return entry;
}
export function reserve(name:string,rpm:number,daily:number,now=Date.now()):number {
  const state=ledger(name);
  state.calls=state.calls.filter(t=>now-t<day);
  if(state.blockedUntil>now)return Math.ceil((state.blockedUntil-now)/1000);
  if(state.calls.length>=daily)return Math.max(1,Math.ceil((state.calls[0]+day-now)/1000));
  const recent=state.calls.filter(t=>now-t<minute);
  if(recent.length>=rpm)return Math.max(1,Math.ceil((recent[0]+minute-now)/1000));
  state.calls.push(now);return 0;
}
export function waitAfter(header:string|null,now=Date.now()):number {
  if(!header)return 60;
  const numeric=Number(header);
  const seconds=Number.isFinite(numeric)?numeric:(Date.parse(header)-now)/1000;
  return Number.isFinite(seconds)?Math.max(1,Math.min(86400,Math.ceil(seconds))):60;
}
export function coolDown(name:string,seconds:number){const state=ledger(name);state.blockedUntil=Math.max(state.blockedUntil,Date.now()+seconds*1000);}
const GROQ_MODELS=new Set(["openai/gpt-oss-20b","openai/gpt-oss-120b"]);
function providers():Provider[]{
  const result:Provider[]=[];
  if(process.env.GROQ_API_KEY)result.push({name:"Groq",key:process.env.GROQ_API_KEY,model:GROQ_MODELS.has(process.env.GROQ_CHAT_MODEL||"")?process.env.GROQ_CHAT_MODEL!:"openai/gpt-oss-20b",url:"https://api.groq.com/openai/v1/chat/completions",rpm:8,daily:90});
  if(process.env.OPENROUTER_API_KEY)result.push({name:"OpenRouter",key:process.env.OPENROUTER_API_KEY,model:"openrouter/free",url:"https://openrouter.ai/api/v1/chat/completions",rpm:8,daily:45});
  return result;
}
export async function freeChat({messages,stream,tokens,signal}:{messages:Message[];stream:boolean;tokens:number;signal:AbortSignal}){
  const options=providers();
  if(!options.length)throw new FreeAIError("Configure GROQ_API_KEY or OPENROUTER_API_KEY in Vercel.",503,0);
  let retry=Infinity,limited=false,failed=false;
  for(const p of options){
    if(signal.aborted)throw new DOMException("Aborted","AbortError");
    const wait=reserve(p.name,p.rpm,p.daily);
    if(wait){limited=true;retry=Math.min(retry,wait);continue;}
    let response:Response;
    try{
      response=await fetch(p.url,{method:"POST",headers:{Authorization:`Bearer ${p.key}`,"Content-Type":"application/json"},body:JSON.stringify({
        model:p.model,messages,stream,temperature:.25,
        ...(p.name==="Groq"?{reasoning_effort:"low",max_completion_tokens:tokens}:{provider:{data_collection:"deny"},max_tokens:tokens})
      }),cache:"no-store",signal});
    }catch(e){if(signal.aborted)throw e;failed=true;continue;}
    if(response.ok&&response.body)return {response,provider:p.name};
    if(response.status===429){const seconds=waitAfter(response.headers.get("retry-after"));coolDown(p.name,seconds);limited=true;retry=Math.min(retry,seconds);}
    else failed=true;
    await response.body?.cancel().catch(()=>{});
  }
  if(limited)throw new FreeAIError("Free AI quota is temporarily unavailable. Try again later or configure the optional free OpenRouter fallback.",429,Number.isFinite(retry)?retry:60);
  throw new FreeAIError(failed?"Free AI provider is unavailable. Check your API key and model access.":"No free AI provider is available.",502,0);
}
