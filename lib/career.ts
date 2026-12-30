import {BANK,type BankEntry} from "./interview-bank";
export type Story={id:string;title:string;themes:string[];situation:string;task:string;action:string;result:string;verify:string;reviewed:boolean};
export type Skill={name:string;aliases:string[];category:string};
export const SKILLS:Skill[]=[
 ["Java","java;java 17;java 21","Java"],["Spring Boot","spring boot;springboot;spring framework;spring mvc","Spring"],["Spring Security","spring security;oauth2;oauth 2.0;openid connect","Spring"],
 ["JavaScript","javascript;js","Backend"],["TypeScript","typescript;ts","Backend"],["React","react;react.js;reactjs","Backend"],["Angular","angular","Backend"],["Node.js","node.js;nodejs;node","Backend"],["Python","python;fastapi;django","Backend"],["Go","golang;go programming;go language","Backend"],["C# / .NET","c#;.net;dotnet;asp.net","Backend"],["C++","c++","Backend"],["Kotlin","kotlin","Java"],
 ["REST APIs","rest api;rest apis;restful;rest services;rest","Backend"],["GraphQL","graphql","Backend"],["gRPC","grpc","Backend"],["Microservices","microservices;microservice;distributed services","Distributed systems"],["Distributed systems","distributed systems;event-driven;event driven;distributed architecture","Distributed systems"],["System design","system design;scalable systems;scalability;architecture","System design"],
 ["AWS","aws;amazon web services","AWS"],["SQS","sqs;simple queue service","AWS"],["SNS","sns;simple notification service","AWS"],["Lambda","lambda;serverless","AWS"],["S3","s3;object storage","AWS"],["API Gateway","api gateway;apigateway","AWS"],["Azure","azure","AWS"],["GCP","gcp;google cloud platform;google cloud","AWS"],
 ["Kafka","kafka;apache kafka","Distributed systems"],["RabbitMQ","rabbitmq","Distributed systems"],["Redis","redis","Distributed systems"],["SQL","sql;relational database;relational databases","Databases"],["PostgreSQL","postgresql;postgres","Databases"],["MySQL","mysql","Databases"],["Oracle DB","oracle database;oracle db;oracle","Databases"],["MongoDB","mongodb;mongo","Databases"],["DynamoDB","dynamodb","Databases"],["Snowflake","snowflake","Databases"],["Elasticsearch / OpenSearch","elasticsearch;opensearch","Databases"],["Hibernate / JPA","hibernate;jpa;spring data jpa","Spring"],
 ["Docker","docker;containers;containerization","DevOps"],["Kubernetes","kubernetes;k8s;eks","DevOps"],["CI/CD","ci/cd;continuous integration;continuous delivery;cicd;ci cd","DevOps"],["Jenkins","jenkins","DevOps"],["Terraform","terraform;infrastructure as code;iac","DevOps"],["Observability","observability;monitoring;cloudwatch;splunk;distributed tracing","DevOps"],["Testing","unit testing;test driven development;tdd;integration testing;automated testing;junit;testing","DevOps"],
 ["Data structures and algorithms","data structures;algorithms;algorithmic;leetcode","Coding"],["LLMs / Generative AI","llm;llms;large language models;generative ai;genai;gen ai","AI"],["RAG","retrieval augmented generation;retrieval-augmented generation;rag","AI"],["Vector search","vector search;embeddings;vector databases","AI"],["ML engineering","machine learning;ml engineering","AI"],["Security","security;secure coding;authentication;authorization;jwt;mtls","Backend"],
].map(([name,aliases,category])=>({name,aliases:aliases.split(";"),category}));
function escaped(s:string){return s.replace(/[.*+?^\u0024{}()|[\]\\]/g,"\\$&");}
function hit(text:string,alias:string){return new RegExp("(^|[^a-z0-9])"+escaped(alias)+"(?=$|[^a-z0-9])","i").test(text);}
function evidence(profile:string,skill:Skill){return profile.split(/\r?\n/).filter(line=>skill.aliases.some(a=>hit(line,a))).slice(0,2).map(s=>s.trim().slice(0,340));}
export function analyzeJob(jd:string,profile:string,personal:BankEntry[]=[]){
 const detected=SKILLS.filter(s=>s.aliases.some(a=>hit(jd,a))).map(s=>({...s,evidence:evidence(profile,s)}));
 const matched=detected.filter(s=>s.evidence.length),unverified=detected.filter(s=>!s.evidence.length);
 const cats=new Set(detected.map(s=>s.category));
 const pool=[...personal,...BANK];const scored=pool.map(q=>{
  const strong=detected.filter(s=>s.aliases.some(a=>hit(q.question,a)||hit(q.aliases.join(" "),a))).length;
  return {q,score:strong*4+(cats.has(q.category)?1:0)+(q.category==="Recruiter"?.2:0)};
 }).filter(x=>x.score>0).sort((a,b)=>b.score-a.score);
 const questions=scored.slice(0,12).map(x=>x.q);
 const intro=profile.split(/\n/).map(x=>x.trim()).find(x=>x.length>35&&!x.startsWith("-")&&!/PROFILE|CORE SKILLS|CURRENT ROLE|EXPERIENCE|GUIDANCE|PROJECTS/.test(x))||"Use your verified professional experience as the introduction.";
 const summary=matched.length?matched.slice(0,8).map(s=>s.name).join(", "):"No recognized skill overlap was found; review your profile and the description manually.";
 const talkingPoints=[...new Set(matched.flatMap(s=>s.evidence))].slice(0,6);
 return {detected,matched,unverified,questions,intro,summary,talkingPoints};
}
export type Track="Recruiter"|"Behavioral"|"Technical"|"System design"|"Coding"|"Mixed";
const TRACKS:Record<Track,string[]>={Recruiter:["Recruiter","Experience"],Behavioral:["Behavioral"],Technical:["Java","Spring","AWS","Databases","Distributed systems","Backend","DevOps","AI"],"System design":["System design"],Coding:["Coding"],Mixed:["Recruiter","Behavioral","Java","System design","Coding","Distributed systems"]};
export const TRACK_NAMES=Object.keys(TRACKS) as Track[];
export const COMPANIES:Record<string,string>={"General":"Role-specific fundamentals and communication","Amazon":"Practice ownership, customer focus, behavioral stories, coding and systems","Google":"Practice algorithmic reasoning, scalable design and communication","Meta":"Practice coding, system design and project impact","Microsoft":"Practice collaboration, technical fundamentals and system design","Capital One":"Practice Java, cloud services, reliability and behavioral stories","Anthropic":"Practice backend/API engineering, AI integration and reliability"};
const COMPANY_CATS:Record<string,string[]>={Amazon:["Behavioral","Coding","System design","AWS"],Google:["Coding","System design"],Meta:["Coding","System design","Behavioral"],Microsoft:["Behavioral","Java","System design"],"Capital One":["Java","Spring","AWS","Behavioral"],Anthropic:["AI","Backend","Distributed systems","System design"]};
export function mockQuestions(track:Track,company:string,count:number,personal:BankEntry[],jobQuestions:BankEntry[]=[],seed=0){
 const cats=TRACKS[track]||TRACKS.Mixed;
 const all=[...personal,...BANK];
 const jobIds=new Set(jobQuestions.map(q=>q.id));
 const focus=COMPANY_CATS[company]||[];
 const ordered=all.filter(q=>cats.includes(q.category)).map((q,i)=>({q,score:(jobIds.has(q.id)?5:0)+(focus.includes(q.category)?2:0)+(q.personal?1:0),tie:(i+seed*17)%all.length})).sort((a,b)=>b.score-a.score||a.tie-b.tie);
 const result:BankEntry[]=[];
 // Mixed and technical tracks sample categories before filling remaining slots.
 for(const cat of cats){const entry=ordered.find(x=>x.q.category===cat&&(!result.some(q=>q.id===x.q.id)));if(entry&&result.length<count)result.push(entry.q);}
 for(const {q} of ordered)if(result.length<count&&!result.some(x=>x.id===q.id))result.push(q);
 return result;
}
const STOP=new Set("what how does do you your i we they the a an and or with of for to in on is are was were it this that be as at from by if when where which could would should have has had use using can".split(" "));
function tokens(t:string){return new Set(t.toLowerCase().match(/[a-z0-9]{3,}/g)?.filter(w=>!STOP.has(w))||[]);}
export type Feedback={wordCount:number;estimatedSeconds:number;mentions:string[];missing:string[];tips:string[];star:{label:string;signal:boolean}[]};
export function localFeedback(question:BankEntry,answer:string):Feedback{
 const words=answer.trim().split(/\s+/).filter(Boolean).length,actual=tokens(answer),reference=tokens(question.answer);
 const mentions=[...reference].filter(x=>actual.has(x)).slice(0,12),missing=[...reference].filter(x=>!actual.has(x)).slice(0,8);
 const behavioral=question.category==="Behavioral"||question.category==="Experience";
 const star=behavioral?[{label:"Situation / context",signal:/\b(?:when|during|at|context|situation|project)\b/i.test(answer)},{label:"Task / responsibility",signal:/\b(?:task|goal|responsib|needed|challenge|objective)/i.test(answer)},{label:"Personal action",signal:/\bI\s+(?:designed|built|worked|investigated|implemented|identified|led|created|tested|analyzed|proposed|fixed|reviewed|decided|helped|used)\b/i.test(answer)},{label:"Result / learning",signal:/\b(?:result|impact|outcome|learned|improved|reduced|increased|delivered|verified|measured|resolved)\b/i.test(answer)}]:[];
 const tips:string[]=[];
 if(words<35)tips.push("Consider explaining your reasoning or concrete example in more detail.");
 if(words>260&&question.category!=="System design")tips.push("Consider a shorter opening answer; offer details when asked.");
 if(behavioral&&star.some(s=>!s.signal))tips.push("Check the STAR structure and clearly state your personal contribution and verified outcome.");
 if(question.category==="System design")tips.push("Check requirements, architecture, data model, bottlenecks, consistency, failure recovery and trade-offs.");
 if(question.category==="Coding")tips.push("Check correctness, edge cases, time and space complexity; this is not code execution.");
 if(!mentions.length)tips.push("Compare your answer with the reference themes; a different valid approach may still be correct.");
 if(!tips.length)tips.push("Review the reference and practice explaining the main point concisely.");
 return {wordCount:words,estimatedSeconds:Math.round(words/130*60),mentions,missing,tips,star};
}
