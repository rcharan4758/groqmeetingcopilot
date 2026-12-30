import test from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
import ts from "typescript";
function url(file,imports={}){
 let code=ts.transpileModule(fs.readFileSync(new URL(file,import.meta.url),"utf8"),{compilerOptions:{module:ts.ModuleKind.ESNext,target:ts.ScriptTarget.ES2022}}).outputText;
 for(const [k,v] of Object.entries(imports))code=code.replaceAll('"'+k+'"','"'+v+'"');
 return "data:text/javascript;base64,"+Buffer.from(code).toString("base64");
}
const {BANK}=await import(url("../lib/interview-bank.ts"));
const {analyzeJob,mockQuestions,localFeedback}=await import(url("../lib/career.ts",{"./interview-bank":url("../lib/interview-bank.ts")}));
const {STARTER_STORIES}=await import(url("../lib/career-stories.ts"));
test("job matcher distinguishes Java and JavaScript; reports gaps as unverified",()=>{
 const a=analyzeJob("Java, Spring Boot, Kafka and C++ required","JavaScript and Spring Boot");
 assert.ok(a.matched.some(s=>s.name==="Spring Boot"));
 assert.ok(a.unverified.some(s=>s.name==="Java"));
 assert.ok(a.unverified.some(s=>s.name==="Kafka"));
 assert.ok(a.unverified.some(s=>s.name==="C++"));
 assert.ok(!a.detected.some(s=>s.name==="JavaScript"));
 assert.ok(a.questions.length>0);
});
test("mock rounds respect tracks, avoid duplicates and contain mixed categories",()=>{
 const q=mockQuestions("Technical","Capital One",8,[]);assert.equal(q.length,8);assert.equal(new Set(q.map(x=>x.id)).size,8);assert.ok(!q.some(x=>x.category==="Behavioral"));
 const m=mockQuestions("Mixed","Amazon",5,[]);assert.ok(new Set(m.map(x=>x.category)).size>=4);
 assert.ok(mockQuestions("Behavioral","General",3,[]).every(x=>x.category==="Behavioral"));
});
test("local coaching counts words, provides signals and does not invent a score",()=>{
 const q=BANK.find(q=>q.category==="Behavioral");const feedback=localFeedback(q,"During a project, my goal was delivery. I designed a fix. As a result we verified the outcome.");
 assert.equal(feedback.star.length,4);assert.ok(feedback.star.every(s=>s.signal));assert.ok(!("score" in feedback));assert.ok(feedback.wordCount>0);
});
test("resume stories require explicit verification",()=>{
 assert.equal(STARTER_STORIES.length,7);assert.ok(STARTER_STORIES.every(s=>!s.reviewed&&s.verify.length>20));
});
