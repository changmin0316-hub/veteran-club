// Use identical display settings in Next.js SSR and the browser.
const locale = "ko-KR";
const timeZone = "Asia/Seoul";
const date = new Intl.DateTimeFormat(locale, { timeZone });
const dateTime = new Intl.DateTimeFormat(locale, {
  timeZone, year: "numeric", month: "numeric", day: "numeric",
  hour: "numeric", minute: "2-digit", second: "2-digit", hour12: true,
});
const sessionTime = new Intl.DateTimeFormat(locale, {
  timeZone, month: "numeric", day: "numeric",
  hour: "2-digit", minute: "2-digit", hour12: true,
});

export const koreanDate = (iso: string) => date.format(new Date(iso));
export const koreanDateTime = (iso: string) => dateTime.format(new Date(iso));
export const koreanSessionTime = (iso: string) => sessionTime.format(new Date(iso));
export const compareKorean = new Intl.Collator(locale).compare;
