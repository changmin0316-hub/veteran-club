// Only an unambiguous MMDD HHmm from this legacy import is a calendar hint.
// Never derive an attendance date from the database insertion timestamp alone.
export function historyHint(stamp:string,entered:string){
  const match=/^(\d{2})(\d{2})\s?([01]\d|2[0-3])([0-5]\d)$/.exec(stamp.trim());
  if(!match)return null;
  const day="2026-"+match[1]+"-"+match[2];
  const date=new Date(day+"T00:00:00Z");
  if(!Number.isFinite(+date)||date.toISOString().slice(0,10)!==day||
    day<"2026-10-21"||day>entered.slice(0,10))return null;
  return {day,time:match[3]+":"+match[4]};
}
export function specialCategory(name:string){
  return /^특별점수(?:\(|$)/.test(name.replace(/\s/g,""));
}
