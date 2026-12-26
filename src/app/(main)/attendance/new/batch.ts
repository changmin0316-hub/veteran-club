import { readPhoto, matchNames } from "./photo";

type Person = Parameters<typeof matchNames>[1][number];

export async function scanBatch(files: File[], roster: Person[], signal: AbortSignal,
  progress: (index:number, total:number, fraction:number)=>void) {
  const unique = new Map<number, Person>();
  const details: string[] = [];
  let duplicates = 0, failed = 0, uncertain = 0;
  // Read sequentially to bound the worker and decoded image memory on phones.
  for(const [i,file] of files.entries()) {
    signal.throwIfAborted();
    const report = (fraction:number)=>progress(i+1, files.length, fraction);
    report(0);
    let raw = "";
    try {
      raw = await readPhoto(file, report, signal, roster);
    } catch {
      signal.throwIfAborted();
    }
    signal.throwIfAborted();
    if(!raw.startsWith("파티 명단\n")) {
      failed++;
      details.push((i+1)+"번 · 인식 불가 또는 빨간 바 없음");
      continue;
    }
    uncertain += raw.split("[확인필요:").length-1;
    details.push((i+1)+"번 · "+raw);
    for(const person of matchNames(raw,roster)) {
      if(person.guildId == null) continue;
      if(unique.has(person.id)) duplicates++;
      unique.set(person.id,person);
    }
  }
  const people = [...unique.values()];
  const status = "인식 완료 · "+files.length+"장 · "+people.length+"명 · 중복 "+duplicates+"건 제외"
    +(failed?" · 인식 불가 또는 빨간 바 없음 "+failed+"장":"")
    +(uncertain?" · 직접 확인 "+uncertain+"칸":"");
  return { people, status, raw:["파티 명단",...people.map(m=>m.name)].join("\n"), details:details.join("\n\n") };
}
