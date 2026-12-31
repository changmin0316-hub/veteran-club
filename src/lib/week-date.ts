// Only explicit ISO start labels carry date semantics. Other labels keep their original order.
export function weekStart(label?:string|null) {
  const value = label?.trim().match(/^(\d{4}-\d{2}-\d{2})\s*[~～]?$/)?.[1];
  if (!value || !Number.isFinite(Date.parse(value))) return "";
  return new Date(value).toISOString().slice(0,10) === value ? value : "";
}
export const koreaDay = () => new Date(Date.now()+9*3600000).toISOString().slice(0,10);
export function attendanceOrder<T extends {name:string|null}>(weeks:T[],today:string) {
  return [...weeks].sort((a,b)=>Number(weekStart(a.name)>today)-Number(weekStart(b.name)>today));
}
