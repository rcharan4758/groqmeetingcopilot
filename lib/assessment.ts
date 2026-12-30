import {BANK,type BankEntry} from "./interview-bank";
export const PLATFORMS=["General","HackerRank","Glider","iMocha","HireVue","Codility","CoderPad","CodeSignal","HackerEarth","TestGorilla","Karat"];
export const TOPICS=["Mixed","Java","Coding","Databases","Spring","Distributed systems","AWS","System design","Backend","DevOps","AI","Aptitude"];
export type Quiz={id:string;topic:string;prompt:string;options:string[];correct:number;explanation:string};
function choice(id:string,topic:string,prompt:string,answer:number,wrong:number[],explanation:string,seed:number):Quiz{
 const values=[...new Set([answer,...wrong])];let extra=answer+1;while(values.length<4){if(!values.includes(extra))values.push(extra);extra++}
 const opts=values.slice(0,4);const move=seed%4;const options=opts.slice(move).concat(opts.slice(0,move)).map(String);
 return {id,topic,prompt,options,correct:options.indexOf(String(answer)),explanation};
}
// Original parameterized drills, not leaked/live platform questions.
export function drills():Quiz[]{
 const out:Quiz[]=[];
 for(let i=0;i<120;i++){
  const a=4+i,b=2+(i%9),c=3+(i%5),d=10+i*2;
  const add=(key:string,topic:string,prompt:string,answer:number,wrong:number[],explanation:string)=>out.push(choice(key+"-"+i,topic,prompt,answer,wrong,explanation,i));
  add("int-div","Java",`Java int: what is (${a} / ${b}) * ${c}? (All operands are int.)`,Math.floor(a/b)*c,[Math.round(a/b*c),Math.floor(a*c/b),a%b*c],`Integer division truncates before multiplication: floor(${a}/${b}) × ${c} = ${Math.floor(a/b)*c}.`);
  add("loop","Coding",`How many times does this inner statement execute? for (int i=0; i<${a}; i++) for(int j=0; j<${b}; j++) count++;`,a*b,[a+b,a*b-1,a*a],`The outer loop executes ${a} times, inner ${b} per outer iteration: ${a*b}.`);
  add("binary","Coding",`A complete binary search tree has exactly ${a} nodes. What is its height in edges?`,Math.floor(Math.log2(a)),[Math.floor(Math.log2(a))+1,Math.floor(Math.log2(a))-1,b],`For a complete tree, height in edges is floor(log2(${a})) = ${Math.floor(Math.log2(a))}.`);
  add("sql-count","Databases",`A table has ${a+c} rows, ${c} with NULL in amount. What does SELECT COUNT(amount) FROM t return?`,a,[a+c,c,a-1],`COUNT(column) ignores NULL, so ${a+c} − ${c} = ${a}.`);
  add("sql-join","Databases",`One table has ${a} rows with key 7 and the other has ${b} rows with key 7. No other keys exist. How many rows does an INNER JOIN on the key produce?`,a*b,[a+b,a,b],`Each row on the left matches each row on the right: ${a} × ${b} = ${a*b}.`);
  add("retry","Distributed systems",`Each of ${a} clients makes one initial request and retries up to ${b} times if every attempt fails. How many total requests are made?`,a*(b+1),[a*b,a+b,b+1],`Each initial request counts as one plus ${b} retries, multiplied by ${a} clients.`);
  add("queue","AWS",`A queue starts empty. It receives ${d} messages/minute and consumers process ${a} messages/minute. With no retries, how many messages accumulate in ${b} minutes?`,(d-a)*b,[d*b,a*b,d-a],`Backlog grows by arrival rate minus service rate: (${d}−${a}) × ${b}.`);
  add("storage","System design",`At ${a} MB per event and ${d} events per minute, how many MB are stored in ${b} minutes, before replication?`,a*d*b,[a*d,d*b,a*b],`Multiply event size, event rate and time: ${a} × ${d} × ${b}.`);
  add("percent","Aptitude",`A task takes ${a*10} minutes. A change reduces the duration by 20%. What is the new duration in minutes?`,a*8,[a*2,a*10,a*12],`80% of ${a*10} is ${a*8}.`);
  add("react","Backend",`Starting with state ${a}, a React event handler queues ${b} functional updates setCount(x => x + 1). What is the eventual count after the updates?`,a+b,[a+1,a,a*b],`Each functional update receives the preceding state, so the eventual result is ${a+b}.`);
  add("batch","Spring",`A Spring Batch job processes ${a*b+c} items in chunks of ${b}, with no failures. How many non-empty chunks are needed?`,Math.ceil((a*b+c)/b),[a,a*b,a+b],`Round up total items divided by chunk size: ceil(${a*b+c}/${b}).`);
  add("latency","DevOps",`A sequential request makes ${b} non-overlapping calls of ${d} ms each and spends ${a} ms on local processing. What is total latency in ms?`,b*d+a,[b*d,d+a,a*b],`Sequential latencies add: ${b} × ${d} + ${a}.`);
  add("ai-cost","AI",`A retrieval pipeline passes ${b} chunks of ${d} tokens each to a model, plus ${a} prompt tokens. How many input tokens in this simplified calculation?`,b*d+a,[b*d,d+a,b*a],`Tokens add across chunks and prompt: ${b} × ${d} + ${a}.`);
 }
 return out;
}
export const QUIZZES=drills();
export const TECH_BANK=BANK.filter(b=>!["Recruiter","Behavioral"].includes(b.category));
const words=(s:string)=>s.toLowerCase().match(/[a-z0-9+#.]+/g)||[];
const normalized=(s:string)=>words(s).join(" ");
const stop=new Set("the a an what how is are does do you would of in to with for on and please explain question".split(" "));
export function searchReference(q:string,bank:BankEntry[]=TECH_BANK){
 const query=normalized(q);if(!query.trim())return [];
 const tokens=new Set(words(q).filter(w=>!stop.has(w)));
 return bank.map(e=>{
  let score=0;for(const a of [e.question,...e.aliases]){const v=normalized(a);if(v===query)score=Math.max(score,100);else {const terms=new Set(words(a).filter(w=>!stop.has(w)));const common=[...terms].filter(t=>tokens.has(t)).length;if(common>=2||(tokens.size===1&&common===1))score=Math.max(score,common/Math.max(terms.size,tokens.size)*10);}}
  return {entry:e,score};
 }).filter(x=>x.score>0).sort((a,b)=>b.score-a.score).slice(0,6);
}
export function chooseRound(topic:string,n:number,seed:number,weak:string[]=[]){
 let pool=topic==="Mixed"?QUIZZES:QUIZZES.filter(q=>q.topic===topic);
 if(!pool.length)pool=QUIZZES;
 // Deterministic shuffle with a different seed on each round.
 let state=seed>>>0;const entries=[...pool];for(let i=entries.length-1;i>0;i--){state=(Math.imul(state,1664525)+1013904223)>>>0;const j=state%(i+1);[entries[i],entries[j]]=[entries[j],entries[i]];}
 if(topic==="Mixed"&&weak.length)entries.sort((a,b)=>Number(weak.includes(b.topic))-Number(weak.includes(a.topic)));
 return entries.slice(0,n);
}
export type Attempt={date:string;platform:string;topic:string;correct:number;total:number;seconds:number;missed:string[]};
export function stats(history:Attempt[]){const total=history.reduce((s,x)=>s+x.total,0),correct=history.reduce((s,x)=>s+x.correct,0);const misses:Record<string,number>={};for(const a of history)for(const t of a.missed)misses[t]=(misses[t]||0)+1;return {total,correct,accuracy:total?Math.round(correct/total*100):0,weak:Object.keys(misses).sort((a,b)=>misses[b]-misses[a])};}
