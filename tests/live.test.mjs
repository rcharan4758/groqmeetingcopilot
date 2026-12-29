import test from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
import vm from "node:vm";
import ts from "typescript";

const loadTs = async (file) => {
  const source=fs.readFileSync(new URL(file,import.meta.url),"utf8");
  const code=ts.transpileModule(source,{compilerOptions:{module:ts.ModuleKind.ESNext,target:ts.ScriptTarget.ES2022}}).outputText;
  return import("data:text/javascript;base64,"+Buffer.from(code).toString("base64"));
};
const {readLiveStream,parseDraft}=await loadTs("../lib/live-stream.ts");
const {encodeWav}=await loadTs("../lib/audio.ts");
const encoder=new TextEncoder();
const sse = (parts, finish=true) => {
  const text=parts.map(content=>"data: "+JSON.stringify({choices:[{delta:{content}}]})+"\n\n").join("")+(finish?"data: [DONE]\n\n":"");
  const bytes=encoder.encode(text);
  return new ReadableStream({start(c){for(let i=0;i<bytes.length;i+=11)c.enqueue(bytes.slice(i,i+11));c.close();}});
};
test("stream detects question and renders incremental first-person answer",async()=>{
  const updates=[];
  const actual=await readLiveStream(sse(["QUES","TION: Tell me about yourself.\n","ANS","WER: I work"," on Java and AWS."]),d=>updates.push(d));
  assert.deepEqual(actual,{question:"Tell me about yourself.",answer:"I work on Java and AWS."});
  assert.ok(updates.length>=2);
  assert.equal(updates[0].answer,"I work");
});
test("non-question is skipped without replacing the existing answer",async()=>{
  let called=false;
  assert.equal(await readLiveStream(sse(["SK","IP"]),()=>called=true),null);
  assert.equal(called,false);
  assert.equal(parseDraft("some unsupported text"),null);
});
test("truncated or malformed replies surface an error",async()=>{
  await assert.rejects(readLiveStream(sse(["QUESTION: Hi\nANSWER: Hello"],false),()=>{}),/ended early/);
  await assert.rejects(readLiveStream(sse(["not a structured reply"]),()=>{}),/could not be read/);
});
test("WAV has valid header, 16k sample rate and PCM data",async()=>{
  const file=encodeWav(new Float32Array(48000).fill(.25),48000);
  const bytes=Buffer.from(await file.arrayBuffer());
  assert.equal(bytes.toString("ascii",0,4),"RIFF");assert.equal(bytes.toString("ascii",8,12),"WAVE");
  assert.equal(bytes.readUInt32LE(24),16000);assert.equal(bytes.readUInt32LE(40),32000);assert.equal(bytes.length,32044);
});
test("audio segmentation ignores silence and emits a short voice turn after pause",()=>{
  let Worklet;
  const events=[];
  vm.runInNewContext(fs.readFileSync(new URL("../public/speech-capture.js",import.meta.url),"utf8"),{
    AudioWorkletProcessor:class{constructor(){this.port={postMessage:m=>events.push(m)};}},
    registerProcessor:(_,processor)=>{Worklet=processor;},sampleRate:48000,Float32Array,Math
  });
  const node=new Worklet();
  const feed=(n,amplitude)=>{
    for(let i=0;i<n;i++){const data=new Float32Array(960).fill(amplitude);node.process([[data]]);}
  };
  feed(80,0);assert.equal(events.length,0);
  feed(35,.08);feed(35,0);assert.equal(events.length,1);assert.equal(events[0].final,true);assert.ok(events[0].samples.length>0);
  feed(260,.08);assert.ok(events.some(e=>!e.final));
});
