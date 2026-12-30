import {QUIZZES,TECH_BANK,chooseRound} from "./assessment";
import {EXERCISES} from "./assessment-coding";
export type StudyBar={label:string;value:number};
export type StudyCard={id:string;topic:string;question:string;options?:string[];answer:string;explanation:string;kind:"MCQ"|"Concept"|"Coding exercise"|"Chart";chart?:StudyBar[];unit?:string};
export const STUDY_MODES=["Mixed","Multiple choice","Technical concepts","Coding exercises","Chart practice"] as const;
export type StudyMode=typeof STUDY_MODES[number];
// Original, deterministic chart drills. All data and answers are generated locally.
export function chartCards():StudyCard[]{
 return Array.from({length:24},(_,i)=>{
  const base=20+i*3, values=[base+12,base+8,base+24,base+16];
  const offset=i%4;
  const labels=["North","East","South","West"];
  const chart=labels.map((label,j)=>({label,value:values[(j+offset)%4]}));
  const max=chart.reduce((a,b)=>a.value>b.value?a:b);
  const min=chart.reduce((a,b)=>a.value<b.value?a:b);
  if(i%3===0)return {id:"chart-"+i,topic:"Data interpretation",question:"Which region recorded the highest number of completed support requests?",options:labels,answer:max.label,explanation:max.label+" recorded "+max.value+" requests, the highest bar.",kind:"Chart",chart,unit:"Completed requests"};
  if(i%3===1)return {id:"chart-"+i,topic:"Data interpretation",question:"How many more requests did the highest region complete than the lowest?",answer:String(max.value-min.value),explanation:max.value+" − "+min.value+" = "+(max.value-min.value)+" requests.",kind:"Chart",chart,unit:"Completed requests"};
  const total=chart.reduce((sum,row)=>sum+row.value,0);
  return {id:"chart-"+i,topic:"Data interpretation",question:"How many support requests were completed across all four regions?",answer:String(total),explanation:chart.map(row=>row.value).join(" + ")+" = "+total+" requests.",kind:"Chart",chart,unit:"Completed requests"};
 });
}
// Only application-owned practice content. No external capture or network.
export function studyCards(mode:StudyMode,seed:number,limit=20):StudyCard[]{
 const mcq=chooseRound("Mixed",Math.min(limit,QUIZZES.length),seed).map(q=>({id:q.id,topic:q.topic,question:q.prompt,options:q.options,answer:q.options[q.correct],explanation:q.explanation,kind:"MCQ" as const}));
 const concepts=TECH_BANK.map(q=>({id:q.id,topic:q.category,question:q.question,answer:q.answer,explanation:"Review the explanation, then explain the idea in your own words.",kind:"Concept" as const}));
 const coding=EXERCISES.map(q=>({id:q.id,topic:"Coding",question:q.title+" — "+q.description,answer:q.solution,explanation:"Test examples: "+q.tests.map(t=>JSON.stringify(t.args)+" → "+JSON.stringify(t.expected)).join("; "),kind:"Coding exercise" as const}));
 const rotate=<T,>(list:T[])=>{const n=(seed>>>0)%Math.max(1,list.length);return [...list.slice(n),...list.slice(0,n)];};
 const groups=[mcq,rotate(concepts),rotate(coding)];
 if(mode==="Chart practice")return rotate(chartCards()).slice(0,limit);
 if(mode!=="Mixed")return groups[mode==="Multiple choice"?0:mode==="Technical concepts"?1:2].slice(0,limit);
 const result:StudyCard[]=[];for(let i=0;result.length<limit&&groups.some(g=>i<g.length);i++)for(const g of groups)if(g[i]&&result.length<limit)result.push(g[i]);
 return result;
}
