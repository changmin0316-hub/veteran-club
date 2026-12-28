export type Rules={special:boolean;war:boolean;other:boolean;version:number};
export const extras=[["special","특별점수"],["war","쟁 출석"],["other","기타 출석"]] as const;
export function required(rules:Rules,shift:boolean,special:boolean,war:boolean){
 return shift || (special ? rules.special : war ? rules.war : rules.other);
}
export function requiredIds(members:{id:number;guildId:number|null;role:string}[],guild:number,enabled:boolean){
 return new Set(enabled?members.filter(m=>m.guildId===guild&&(m.role==="ADMIN"||m.role==="COMMANDER")).map(m=>m.id):[]);
}
export function validStaff(current:Set<number>,shown:number[],selected:number[]){
 return current.size===shown.length && [...current].every(id=>shown.includes(id)&&selected.includes(id));
}
