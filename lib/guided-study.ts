import {QUIZZES,TECH_BANK,chooseRound} from "./assessment";
import {EXERCISES} from "./assessment-coding";
export type StudyCard={id:string;topic:string;question:string;options?:string[];answer:string;explanation:string;kind:"MCQ"|"Concept"|"Coding exercise"};
export const STUDY_MODES=["Mixed","Multiple choice","Technical concepts","Coding exercises"] as const;
export type StudyMode=typeof STUDY_MODES[number];
// Only application-owned practice content. No external capture or network.
export function studyCards(mode:StudyMode,seed:number,limit=20):StudyCard[]{
 const mcq=chooseRound("Mixed",Math.min(limit,QUIZZES.length),seed).map(q=>({id:q.id,topic:q.topic,question:q.prompt,options:q.options,answer:q.options[q.correct],explanation:q.explanation,kind:"MCQ" as const}));
 const concepts=TECH_BANK.map(q=>({id:q.id,topic:q.category,question:q.question,answer:q.answer,explanation:"Review the explanation, then explain the idea in your own words.",kind:"Concept" as const}));
 const coding=EXERCISES.map(q=>({id:q.id,topic:"Coding",question:q.title+" — "+q.description,answer:q.solution,explanation:"Test examples: "+q.tests.map(t=>JSON.stringify(t.args)+" → "+JSON.stringify(t.expected)).join("; "),kind:"Coding exercise" as const}));
 const rotate=<T,>(list:T[])=>{const n=(seed>>>0)%Math.max(1,list.length);return [...list.slice(n),...list.slice(0,n)];};
 const groups=[mcq,rotate(concepts),rotate(coding)];
 if(mode!=="Mixed")return groups[mode==="Multiple choice"?0:mode==="Technical concepts"?1:2].slice(0,limit);
 const result:StudyCard[]=[];for(let i=0;result.length<limit&&groups.some(g=>i<g.length);i++)for(const g of groups)if(g[i]&&result.length<limit)result.push(g[i]);
 return result;
}
