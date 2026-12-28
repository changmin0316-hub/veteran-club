export const choices = [
 ["금색","#ffcc62"],["에메랄드","#50e3ad"],["흰색","#f1f5f9"],
 ["하늘","#80daff"],["보라","#c9acff"],["분홍","#ffaaca"],["연두","#c0eb83"],["주황","#ffad81"]
] as const;
export const labels = ["최고관리자","일반 운영진","일반 길드원"];
export const rank=(role?:string)=>role==="ADMIN"?0:role==="COMMANDER"?1:2;
export type Settings={tones:number[];version:number};
