export type Guide = "pc" | "android" | "ios";

export function deviceGuide(ua: string, touch: number): Guide {
  if (/iPhone|iPad|iPod/i.test(ua) || (/Macintosh/i.test(ua) && touch > 1)) return "ios";
  return /Android/i.test(ua) ? "android" : "pc";
}

export function isIPad(ua: string, touch: number) {
  return /iPad/i.test(ua) || (/Macintosh/i.test(ua) && touch > 1);
}
