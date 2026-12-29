export type Draft = { question: string; answer: string };
export function parseDraft(text:string): Draft | null {
  const match = text.match(/^\s*QUESTION:\s*([^\r\n]+)\r?\n\s*ANSWER:[ \t]*([\s\S]*)$/i);
  if (!match) return null;
  return {question:match[1].trim(), answer:match[2].trimStart()};
}
export async function readLiveStream(stream:ReadableStream<Uint8Array>, onDraft:(draft:Draft)=>void) {
  const reader=stream.getReader();
  const decoder=new TextDecoder();
  let buffer="", output="", done=false;
  function line(raw:string) {
    if (!raw.startsWith("data:")) return;
    const payload=raw.slice(5).trim();
    if (payload==="[DONE]") {done=true;return;}
    if (!payload) return;
    const event=JSON.parse(payload);
    if (event.error) throw new Error(event.error.message || "Groq stream failed.");
    const text=event.choices?.[0]?.delta?.content;
    if(typeof text==="string") {
      output+=text;
      const draft=parseDraft(output);
      if(draft) onDraft(draft);
    }
  }
  try {
    while(!done) {
      const chunk=await reader.read();
      if(chunk.done) break;
      buffer+=decoder.decode(chunk.value,{stream:true});
      const lines=buffer.split("\n");buffer=lines.pop() || "";
      for(const raw of lines) line(raw.trimEnd());
    }
    buffer+=decoder.decode();
    if(buffer.trim()) line(buffer.trimEnd());
    if(!done) throw new Error("The answer stream ended early. Try again.");
    if(/^SKIP\s*$/i.test(output.trim())) return null;
    const draft=parseDraft(output);
    if(!draft?.answer.trim()) throw new Error("The response could not be read. Try Answer latest.");
    return {question:draft.question,answer:draft.answer.trim()};
  } finally {
    await reader.cancel().catch(()=>{});
    reader.releaseLock();
  }
}
