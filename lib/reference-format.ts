export const REFERENCE_LANGUAGES=["Java","Python","JavaScript","SQL","Other / conceptual"] as const;
export type ReferenceLanguage=typeof REFERENCE_LANGUAGES[number];
export const CAPTURE_AREAS=["Full frame","Left 40%","Left half","Right half","Right 60%"] as const;
export type CaptureArea=typeof CAPTURE_AREAS[number];
export function cropBounds(width:number,height:number,area:CaptureArea){
 const start=area==="Right half"?.5:area==="Right 60%"?.4:0;
 const end=area==="Left 40%"?.4:area==="Left half"?.5:1;
 const x=Math.floor(width*start),w=Math.max(1,Math.floor(width*end)-x);
 return {x,y:0,width:w,height};
}
export function splitExplanation(text:string):{kind:"text"|"code";text:string;language?:string}[]{
 const parts:{kind:"text"|"code";text:string;language?:string}[]=[];
 const re=/```([a-zA-Z0-9_+-]*)[^\S\n]*\n([\s\S]*?)(?:\n)?```/g;
 let start=0;for(const match of text.matchAll(re)){const i=match.index??0;if(i>start)parts.push({kind:"text",text:text.slice(start,i)});parts.push({kind:"code",text:match[2],language:match[1]||"code"});start=i+match[0].length;}
 if(start<text.length)parts.push({kind:"text",text:text.slice(start)});
 return parts;
}
