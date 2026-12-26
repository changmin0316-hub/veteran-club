export type Guide = "pc" | "android" | "ios";

export function deviceGuide(ua: string, touch: number): Guide {
  if (/iPhone|iPad|iPod/i.test(ua) || (/Macintosh/i.test(ua) && touch > 1)) return "ios";
  return /Android/i.test(ua) ? "android" : "pc";
}

export function isIPad(ua: string, touch: number) {
  return /iPad/i.test(ua) || (/Macintosh/i.test(ua) && touch > 1);
}

// Safari-like user agents can also occur in embedded browsers. Keep a manual copy option.
export function looksLikeSafari(ua: string) {
  return /Version\/\d/i.test(ua) && /Safari\//i.test(ua)
    && !/CriOS|FxiOS|EdgiOS|OPiOS|DuckDuckGo|GSA\/|KAKAOTALK|NAVER|FBAN|FBAV|Instagram|Line\//i.test(ua);
}
