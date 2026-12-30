import test from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
import ts from "typescript";
const moduleURL=(file,imports={})=>{
 let code=ts.transpileModule(fs.readFileSync(new URL(file,import.meta.url),"utf8"),{compilerOptions:{module:ts.ModuleKind.ESNext,target:ts.ScriptTarget.ES2022}}).outputText;
 for(const [key,val] of Object.entries(imports))code=code.replaceAll('"'+key+'"','"'+val+'"');
 return "data:text/javascript;base64,"+Buffer.from(code).toString("base64");
};
const bankURL=moduleURL("../lib/interview-bank.ts");
const personalURL=moduleURL("../lib/personal-bank.ts");
const {PERSONAL_BANK}=await import(personalURL);
const {BANK,lookup,addLearned,cacheable,references,readLearned,writeLearned}=await import(moduleURL("../lib/knowledge.ts",{"./interview-bank":bankURL}));
const profile="resume v1";
test("starter bank has unique IDs, large topic breadth and no personalized data in public bank",()=>{
 const all=[...BANK,...PERSONAL_BANK];assert.ok(all.length>=150);assert.equal(new Set(all.map(x=>x.id)).size,all.length);
 assert.ok(BANK.every(e=>!e.personal&&!e.answer.includes("Gartner")));assert.ok(PERSONAL_BANK.some(e=>e.answer.includes("Gartner")));
 assert.ok(all.every(x=>x.aliases.length>0&&x.answer.length>60));
});
test("resume-based introduction and known technical paraphrase resolve locally",()=>{
 assert.equal(lookup("Can you tell me a little about yourself?",[],profile,profile,PERSONAL_BANK).id,"intro");
 assert.equal(lookup("How do you handle failed messages in SQS?",[],profile,profile,PERSONAL_BANK).id,"aws-sqs");
 assert.equal(lookup("Explain Java virtual threads",[],profile,profile,PERSONAL_BANK).id,"java-virtual");
 assert.equal(lookup("Describe your experience with generative AI",[],profile,profile,PERSONAL_BANK).source,"Preloaded");
});
test("specific follow-up and compound queries do not incorrectly reuse a generic answer",()=>{
 assert.equal(lookup("How do you handle failed SQS messages without a DLQ?",[],profile,profile,PERSONAL_BANK),null);
 assert.equal(lookup("Tell me about yourself? How do you design a URL shortener?",[],profile,profile,PERSONAL_BANK),null);
 assert.equal(lookup("How would you tune a virtual thread executor for this workload?",[],profile,profile,PERSONAL_BANK),null);
 assert.equal(lookup("Tell me about yourself",[],"changed",profile,PERSONAL_BANK),null);
 assert.ok(references("How do you handle failed SQS messages without a DLQ?",profile,profile,PERSONAL_BANK).length);
});
test("learned answer persists under its profile, exact repeat matches, edit and storage work",()=>{
 const q="Explain Java virtual thread pinning",answer="A blocking operation can pin a virtual thread in certain circumstances.";
 let saved=addLearned([],q,answer,profile);assert.equal(saved.length,1);
 assert.equal(lookup(q+"?",saved,profile,profile,PERSONAL_BANK).source,"Learned");
 assert.equal(lookup(q,saved,"different",profile,PERSONAL_BANK),null);
 assert.equal(lookup(q+" with a different JVM version",saved,profile,profile,PERSONAL_BANK),null);
 saved=addLearned(saved,q,"Updated verified example",profile,true);
 assert.equal(saved.length,1);assert.equal(lookup(q,saved,profile,profile,PERSONAL_BANK).source,"Reviewed");
 const storage=new Map();global.localStorage={getItem:k=>storage.get(k),setItem:(k,v)=>storage.set(k,v)};
 try{assert.equal(writeLearned(saved),true);assert.deepEqual(readLearned(),saved);}finally{delete global.localStorage;}
});
test("dynamic questions cannot be automatically cached",()=>{
 assert.equal(cacheable("What's the status of this project today?"),false);
 assert.equal(cacheable("What is your salary expectation?"),false);
 assert.equal(cacheable("Explain virtual thread pinning"),true);
});
