import type {QuestionInput} from '@kanzus/shared';
/** Exact thousandths, never round an operator's input silently. */
export function units(value:string|number):number{
 const text=String(value);if(!/^(?:0|[1-9]\d{0,4})(?:\.\d{1,3})?$/.test(text))throw new Error('Invalid decimal points');
 const [whole,part='']=text.split('.');const n=Number(whole)*1000+Number(part.padEnd(3,'0'));if(!Number.isSafeInteger(n)||n>10000000)throw new Error('Points out of range');return n;
}
export const normalizeShort=(value:string)=>value.trim().normalize('NFC').toLowerCase().normalize('NFC');
export function scoreHundredths(earned:number,maximum:number){if(!Number.isSafeInteger(earned)||!Number.isSafeInteger(maximum)||maximum<=0||earned<0||earned>maximum)throw new Error('Invalid score totals');return Number((BigInt(earned)*20000n+BigInt(maximum))/(2n*BigInt(maximum)));}
export function automaticGrade(q:QuestionInput,answer:unknown):{maximum:number;earned:number|null;method:'AUTO';status:'PENDING'|'COMPLETE'}{
 const maximum=units(q.weight);let correct=false;
 if(q.type==='ESSAY'){if(typeof answer==='string'&&answer.trim()!=='')return {maximum,earned:null,method:'AUTO',status:'PENDING'};}
 else if(q.type==='SHORT_ANSWER')correct=typeof answer==='string'&&q.answers.some(key=>normalizeShort(answer)===normalizeShort(key));
 else if(q.type==='MULTIPLE_RESPONSE')correct=Array.isArray(answer)&&answer.length===q.correct_ids.length&&new Set(answer).size===answer.length&&answer.every(id=>q.correct_ids.includes(id));
 else correct=typeof answer==='string'&&q.correct_ids.length===1&&answer===q.correct_ids[0];
 return {maximum,earned:correct?maximum:0,method:'AUTO',status:'COMPLETE'};
}
export function totalGrades(grades:Array<{maximum_units:number;earned_units:number|null;method:string}>){
 let maximum=0,automatic=0,manual=0,pending=false;for(const g of grades){maximum+=g.maximum_units;if(g.earned_units===null)pending=true;else if(g.method==='AUTO')automatic+=g.earned_units;else manual+=g.earned_units;}
 const earned=pending?null:automatic+manual;return {maximum,automatic,manual,earned,score:earned===null?null:scoreHundredths(earned,maximum),status:pending?'PENDING_MANUAL' as const:'READY_TO_FINALIZE' as const};
}
