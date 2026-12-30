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
