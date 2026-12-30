import test from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
import ts from "typescript";
function url(file,imports={}){let code=ts.transpileModule(fs.readFileSync(new URL(file,import.meta.url),"utf8"),{compilerOptions:{module:ts.ModuleKind.ESNext,target:ts.ScriptTarget.ES2022}}).outputText;for(const [k,v] of Object.entries(imports))code=code.replaceAll('"'+k+'"','"'+v+'"');return "data:text/javascript;base64,"+Buffer.from(code).toString("base64");}
const {QUIZZES,TECH_BANK,chooseRound,searchReference,stats}=await import(url("../lib/assessment.ts",{"./interview-bank":url("../lib/interview-bank.ts")}));
test("generated variants have unique prompts, IDs and valid answer indices",()=>{assert.equal(QUIZZES.length,1560);assert.equal(new Set(QUIZZES.map(q=>q.id)).size,1560);assert.equal(new Set(QUIZZES.map(q=>q.prompt)).size,1560);for(const q of QUIZZES){assert.equal(new Set(q.options).size,4);assert.ok(q.correct>=0&&q.correct<4);assert.ok(q.explanation.length>10);}});
test("rounds respect topic and adaptive weak-area focus",()=>{const r=chooseRound("Java",10,11);assert.equal(r.length,10);assert.ok(r.every(x=>x.topic==="Java"));assert.equal(new Set(r.map(x=>x.id)).size,10);assert.ok(chooseRound("Mixed",10,11,["AWS"]).every(x=>x.topic==="AWS"));});
test("exact local reference, no arbitrary unmatched result",()=>{assert.ok(TECH_BANK.length>=100);assert.equal(searchReference("How does HashMap work")[0].score,100);assert.equal(searchReference("xxzxwxzz").length,0);});
test("history accuracy and missed topic calculation",()=>{assert.deepEqual(stats([{correct:2,total:5,missed:["Java","Java","AWS"]}]),{total:5,correct:2,accuracy:40,weak:["Java","AWS"]});});
const assessmentURL=url("../lib/assessment.ts",{"./interview-bank":url("../lib/interview-bank.ts")});
const {studyCards}=await import(url("../lib/guided-study.ts",{"./assessment":assessmentURL,"./assessment-coding":url("../lib/assessment-coding.ts")}));
test("guided study reveals original MCQ, technical and coding explanations with no duplicate IDs",()=>{
 const cards=studyCards("Mixed",123,20);
 assert.equal(cards.length,20);assert.equal(new Set(cards.map(c=>c.id)).size,20);
 assert.deepEqual(new Set(cards.map(c=>c.kind)),new Set(["MCQ","Concept","Coding exercise"]));
 assert.ok(cards.every(c=>c.answer&&c.explanation));
 assert.ok(cards.filter(c=>c.kind==="MCQ").every(c=>c.options.includes(c.answer)));
 assert.ok(studyCards("Coding exercises",123,20).every(c=>c.kind==="Coding exercise"));
});
const {cropBounds,splitExplanation}=await import(url("../lib/reference-format.ts"));
test("manual crop isolates a selected question pane at actual source resolution",()=>{
 assert.deepEqual(cropBounds(2048,1129,"Left 40%"),{x:0,y:0,width:819,height:1129});
 assert.deepEqual(cropBounds(2048,1129,"Full frame"),{x:0,y:0,width:2048,height:1129});
 assert.deepEqual(cropBounds(2048,1129,"Right 60%"),{x:819,y:0,width:1229,height:1129});
});
test("formatted explanation preserves code and prose",()=>{
 const raw="Approach\n```java\nclass Main {}\n```\nComplexity";
 const parts=splitExplanation(raw);
 assert.equal(parts.length,3);assert.equal(parts[1].kind,"code");assert.equal(parts[1].language,"java");assert.equal(parts[1].text,"class Main {}");assert.match(parts[2].text,/Complexity/);
});
const {validatedImage,MAX_IMAGE_DATA_LENGTH,VISION_COACH}=await import(url("../lib/practice-vision.ts"));
test("vision input rejects oversized, non-image and invalid data URLs",()=>{
 assert.equal(validatedImage("https://example.com/chart.png"),null);
 assert.equal(validatedImage("data:image/svg+xml;base64,PHN2Zz4="),null);
 assert.equal(validatedImage("data:image/png;base64,YWJjZA=="),null);
 assert.equal(validatedImage("data:image/jpeg;base64,"+"A".repeat(MAX_IMAGE_DATA_LENGTH)),null);
 assert.equal(validatedImage("data:image/png;base64,abcd="),null);
 const jpeg=Buffer.from([255,216,255,217]).toString("base64");
 assert.equal(validatedImage("data:image/jpeg;base64,"+jpeg).base64,jpeg);
 const png=Buffer.from([137,80,78,71,13,10,26,10]).toString("base64");
 assert.equal(validatedImage("data:image/png;base64,"+png).base64,png);
 assert.match(VISION_COACH,/after an attempt/);
 assert.match(VISION_COACH,/rather than guessing/);
});
test("vision route requires authorization and explicit practice review, and uses free-only image request",async()=>{
 const dataURL=code=>"data:text/javascript;base64,"+Buffer.from(code).toString("base64");
 const route=await import(url("../app/api/practice-vision/route.ts",{
  "next/server":dataURL("export const NextResponse={json:(data,init)=>Response.json(data,init)};"),
  "@/lib/auth":dataURL("export async function isAuthorized(){return globalThis.__visionAuthorized===true;}"),
  "@/lib/free-ai":url("../lib/free-ai.ts"),
  "@/lib/practice-vision":url("../lib/practice-vision.ts")
 }));
 const image="data:image/jpeg;base64,"+Buffer.from([255,216,255,217]).toString("base64");
 const body={image,question:"Compare chart values",attempt:"I compared two bars",practiceReview:true,provider:"cloud"};
 const request=p=>new Request("http://localhost/api/practice-vision",{method:"POST",body:JSON.stringify(p),headers:{"Content-Type":"application/json"}});
 const previousFetch=globalThis.fetch,previousKey=process.env.OPENROUTER_API_KEY;
 let calls=0;
 globalThis.fetch=async (url,options)=>{calls++;assert.equal(url,"https://openrouter.ai/api/v1/chat/completions");const data=JSON.parse(options.body);assert.equal(data.model,"openrouter/free");assert.equal(data.messages[1].content[1].image_url.url,image);assert.equal(data.provider.data_collection,"deny");return Response.json({choices:[{message:{content:"Check the chart legend first."}}]});};
 process.env.OPENROUTER_API_KEY="test-key";
 try{
  globalThis.__visionAuthorized=false;assert.equal((await route.POST(request(body))).status,401);
  globalThis.__visionAuthorized=true;assert.equal((await route.POST(request({...body,practiceReview:false}))).status,400);
  assert.equal((await route.POST(request({...body,attempt:""}))).status,400);
  assert.equal((await route.POST(request({...body,provider:"local"}))).status,503);
  assert.equal(calls,0);
  const result=await route.POST(request(body));assert.equal(result.status,200);assert.equal((await result.json()).answer,"Check the chart legend first.");assert.equal(calls,1);
 }finally{delete globalThis.__visionAuthorized;globalThis.fetch=previousFetch;if(previousKey===undefined)delete process.env.OPENROUTER_API_KEY;else process.env.OPENROUTER_API_KEY=previousKey;}
});
test("original chart study deck uses valid chart values and locally computed answers",()=>{
 const cards=studyCards("Chart practice",0,24);
 assert.equal(cards.length,24);
 assert.equal(new Set(cards.map(c=>c.id)).size,24);
 for(const [i,card] of cards.entries()){
  assert.equal(card.kind,"Chart");
  assert.equal(card.chart.length,4);
  const nums=card.chart.map(r=>r.value);
  if(i%3===0)assert.equal(card.answer,card.chart.find(r=>r.value===Math.max(...nums)).label);
  else if(i%3===1)assert.equal(card.answer,String(Math.max(...nums)-Math.min(...nums)));
  else assert.equal(card.answer,String(nums.reduce((a,b)=>a+b,0)));
 }
});
test("footer follows package version, visual review remains in reference workspace",()=>{
 const component=file=>fs.readFileSync(new URL(file,import.meta.url),"utf8");
 assert.match(component("../components/MeetingCopilot.tsx"),/v\{appVersion\}/);
 assert.match(component("../components/MeetingCopilot.tsx"),/import packageInfo.*package\.json/);
 assert.match(component("../components/MeetingCopilot.tsx"),/appVersion=packageInfo\.version/);
 assert.doesNotMatch(component("../components/AssessmentStudio.tsx"),/\["vision","Visual practice"\]/);
 assert.match(component("../components/AssessmentReference.tsx"),/permission\?<div className="panel career-panel">[\s\S]+:<PracticeVision onExpire=\{onExpire\}/);
});
