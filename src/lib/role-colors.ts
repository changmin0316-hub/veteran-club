
export const choices = [
 ["금색","#ffcc62"],["에메랄드","#50e3ad"],["흰색","#f1f5f9"],
 ["하늘","#80daff"],["보라","#c9acff"],["분홍","#ffaaca"],["연두","#c0eb83"],["주황","#ffad81"]
] as const;
export const labels = ["최고관리자","일반 운영진","일반 길드원","마스터"];
export const rank=(role?:string)=>role==="MASTER"?3:role==="ADMIN"?0:role==="COMMANDER"?1:2;
export const defaults = [0,1,2,4];
// Existing rows keep their first three colors, including custom purple.
export function withMaster(settings:Settings):Settings {
  if(settings.tones.length===4) return settings;
  const used=new Set(settings.tones);
  const tone=[4,3,5,6,7,0,1,2].find(i=>!used.has(i)) ?? 4;
  return {...settings,tones:[...settings.tones,tone]};
}
export type Settings={tones:number[];version:number};
