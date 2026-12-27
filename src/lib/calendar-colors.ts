export const palette = [
  ["파랑","#93c5ff"],["초록","#85e9ad"],["보라","#d0b0ff"],
  ["분홍","#ffb5df"],["하늘","#78e4f8"],["노랑","#ffe783"],
  ["연두","#cdf68d"],["은색","#e0e6f0"],
] as const;
export type Colors = {tones:number[];version:number};
export type ColorSettings = Colors & {editable:number[]};
export function hue(tones:number[], order:number) {
  return palette[tones[order-1]]?.[1] ?? "#e0e6f0";
}
