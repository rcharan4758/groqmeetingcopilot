import {NextRequest,NextResponse} from "next/server";
import {isAuthorized} from "@/lib/auth";
import {reserve,coolDown,waitAfter} from "@/lib/free-ai";
import {MAX_IMAGE_DATA_LENGTH,validatedImage,VISION_COACH} from "@/lib/practice-vision";
export const runtime="nodejs";
export const maxDuration=60;
export async function POST(request:NextRequest){
 if(!(await isAuthorized()))return NextResponse.json({error:"Please sign in.",code:"AUTH_REQUIRED"},{status:401});
 try{
  const size=Number(request.headers.get("content-length")||0);
  if(size>MAX_IMAGE_DATA_LENGTH+12000)return NextResponse.json({error:"Image is too large."},{status:413});
  const body=await request.json();
  const image=validatedImage(body.image);
  if(!image||body.practiceReview!==true||typeof body.question!=="string"||!body.question.trim()||body.question.length>3000||typeof body.attempt!=="string"||!body.attempt.trim()||body.attempt.length>3000)return NextResponse.json({error:"Provide a valid practice image, your question, your attempt, and review confirmation."},{status:400});
  if(body.provider!=="local"&&body.provider!=="cloud")return NextResponse.json({error:"Choose a provider."},{status:400});
  const local=body.provider==="local";
  if(local&&(process.env.NODE_ENV!=="development"||process.env.ENABLE_LOCAL_VISION!=="true"))return NextResponse.json({error:"Local vision requires running the app on your Mac with ENABLE_LOCAL_VISION=true. It is not available on Vercel."},{status:503});
  if(!local&&!process.env.OPENROUTER_API_KEY)return NextResponse.json({error:"Set OPENROUTER_API_KEY in your deployment to use free cloud vision."},{status:503});
  const ledger=local?"Local vision":"OpenRouter";
  const wait=reserve(ledger,local?3:8,local?500:45);
  if(wait)return NextResponse.json({error:"Vision quota temporarily unavailable. Try again in "+wait+" seconds."},{status:429,headers:{"Retry-After":String(wait)}});
  const prompt=JSON.stringify({practiceQuestion:body.question.trim(),learnerAttempt:body.attempt.trim()});
  const payload=local?{model:"gemma3:4b",stream:false,messages:[{role:"system",content:VISION_COACH},{role:"user",content:prompt,images:[image.base64]}],options:{num_ctx:2048,num_predict:900,temperature:0.2},keep_alive:0}:{model:"openrouter/free",stream:false,provider:{data_collection:"deny"},max_tokens:1100,temperature:0.2,messages:[{role:"system",content:VISION_COACH},{role:"user",content:[{type:"text",text:prompt},{type:"image_url",image_url:{url:image.dataUrl}}]}]};
  const response=await fetch(local?"http://127.0.0.1:11434/api/chat":"https://openrouter.ai/api/v1/chat/completions",{method:"POST",headers:{"Content-Type":"application/json",...(!local?{Authorization:"Bearer "+process.env.OPENROUTER_API_KEY}:{})},body:JSON.stringify(payload),cache:"no-store",signal:AbortSignal.any([request.signal,AbortSignal.timeout(local?110000:52000)])});
  if(response.status===429){const seconds=waitAfter(response.headers.get("retry-after"));coolDown(ledger,seconds);return NextResponse.json({error:"Provider quota reached. Retry in "+seconds+" seconds."},{status:429,headers:{"Retry-After":String(seconds)}});}
  if(!response.ok){await response.body?.cancel().catch(()=>{});return NextResponse.json({error:local?"Ollama could not review the image. Check that gemma3:4b is installed.":"No free vision model is available for this request. Check your key or try later. No paid fallback was used."},{status:502});}
  const result=await response.json();
  const answer=local?result?.message?.content:result?.choices?.[0]?.message?.content;
  if(typeof answer!=="string"||!answer.trim())return NextResponse.json({error:"No visual explanation was returned."},{status:502});
  return NextResponse.json({answer:answer.trim().slice(0,18000),provider:local?"Local Ollama":"Free OpenRouter"});
 }catch{
  if(request.signal.aborted)return new Response(null,{status:499});
  return NextResponse.json({error:"Vision request failed or timed out. Check the provider and try again."},{status:502});
 }
}
