import { visualMatcher } from "./visual";
import { partySheet } from "./party";
type Person = { id: number; name: string; guildId: number | null };
const normalize = (s: string) => s.normalize("NFKC").toLowerCase().replace(/\s+/g, "");
// OCR often reads the V as a pair of strokes and C as a bracket.
// Only replace leading glyphs. Require the full suffix to match one roster entry.
const prefix = /^(?:[vνⅴ√]|[\\/]{1,2})[c(<〈〔¢][’‘'"“”^<\x60]?/u;
export function matchNames(text: string, people: Person[], repair = true) {
  if (text.startsWith("파티 명단\n")) {
    const names = new Set(text.split("\n").slice(1));
    return people.filter((m) => names.has(m.name));
  }
  const lines = text
    .split(/\r?\n/)
    .flatMap((line) => [normalize(line), ...line.trim().split(/\s+/).map(normalize)]);
  const counts = new Map<string, number>();
  for (const m of people) {
    const key = normalize(m.name);
    counts.set(key, (counts.get(key) ?? 0) + 1);
  }
  const recovered = new Set<string>();
  if (repair) {
    for (const raw of text.split(/\r?\n/)) {
      const words = raw.trim().split(/\s+/);
      const candidates = [normalize(raw), ...words.map(normalize)];
      for (const token of candidates) {
        if (!token || counts.has(token)) continue;
        const suffix = token.replace(prefix, "");
        if (suffix === token || !suffix || counts.has(suffix)) continue;
        const full = "vc" + suffix;
        if (counts.get(full) === 1) recovered.add(full);
      }
    }
  }
  return people.filter((m) => {
    const key = normalize(m.name);
    if (!key || counts.get(key) !== 1) return false;
    if (recovered.has(key)) return true;
    return lines.some((line) => {
      const index = line.indexOf(key);
      if (index < 0) return false;
      const left = line.slice(0, index),
        right = line.slice(index + key.length);
      return !/[\p{L}\p{N}_]$/u.test(left) && !/^([\p{L}\p{N}_])/u.test(right);
    });
  });
}
async function enhance(file: File) {
  const img = new Image(),
    url = URL.createObjectURL(file);
  try {
    img.src = url;
    await img.decode();
    const scale = Math.min(1,3400/Math.max(img.naturalWidth,img.naturalHeight),Math.sqrt(6000000/(img.naturalWidth*img.naturalHeight)));
    const original=document.createElement("canvas");
    original.width=Math.max(1,Math.round(img.naturalWidth*scale));
    original.height=Math.max(1,Math.round(img.naturalHeight*scale));
    original.getContext("2d")!.drawImage(img,0,0,original.width,original.height);
    return original;
  } finally {
    URL.revokeObjectURL(url);
  }
}
export async function readPhoto(
  file: File,
  progress: (n: number) => void,
  signal: AbortSignal,
  people: Person[] = [],
) {
  const path = location.origin + "/ocr";
  const T = (await import("tesseract.js")).default;
  let worker: Awaited<ReturnType<typeof T.createWorker>> | undefined;
  let timer = 0,
    stopped = false;
  let fail: (e: Error) => void = () => {};
  const interrupted = new Promise<never>((_, reject) => {
    fail = reject;
  });
  const abort = () => fail(new Error("cancelled"));
  signal.addEventListener("abort", abort);
  timer = window.setTimeout(() => fail(new Error("timeout")), 45000);
  async function process() {
    const original = await enhance(file);
    const party = partySheet(original,1.5,2.5);
    if (!party) return "";
    let phase = 0;
    if (signal.aborted || stopped) throw Error("cancelled");
    progress(0.1);
    const w = await T.createWorker("kor", 1, {
      workerPath: path + "/worker.min.js",
      workerBlobURL: false,
      langPath: path,
      corePath: path,
      errorHandler: () => fail(new Error("ocr")),
      logger: (m) => {
        if (!stopped && m.status === "recognizing text")
          progress([0.3, 0.6, 0.8][phase] + [0.3, 0.2, 0.2][phase] * m.progress);
      },
    });
    if (stopped) {
      await w.terminate();
      throw Error("cancelled");
    }
    worker = w;
    progress(0.3);
    {
      await w.setParameters({ tessedit_pageseg_mode: T.PSM.SINGLE_BLOCK });
      const known = new Map<string, string[]>();
      for (const m of people) {
        const key = normalize(m.name);
        if (key.startsWith("vc")) known.set(key.slice(2), [...(known.get(key.slice(2)) ?? []), m.name]);
      }
      const passes: string[][] = [];
      const settings = [[1.5,2.5,81],[2.5,1.5,81],[1.5,2.5,76],[2.5,1.5,78],[1.5,2.5,83],[1,1.6,82]];
      for (const [index,[scale,contrast,offset]] of settings.entries()) {
        if(index>=2&&passes.length&&passes[0].every((_,i)=>passes.some(p=>known.has(p[i])))) break;
        const attempt=index===0?party:partySheet(original,scale,contrast,offset);
        if (!attempt) continue;
        const { data } = await w.recognize(attempt.sheet);
        // Align by vertical position so an unreadable card cannot shift its neighbours.
        const lines=party.cells.map((_,i)=>{
          const token=normalize(data.lines.filter(l=>Math.floor((l.bbox.y0+l.bbox.y1)/(80*scale))===i).map(l=>l.text).join(""));
          return known.has(token)?token:token.replace(/^[^\p{L}\p{N}]+/u,"");
        });
        passes.push(lines);
        phase=2;
      }
      let compare: ReturnType<typeof visualMatcher> | undefined;
      const names:string[]=[];
      async function resolveCell(cell:NonNullable<typeof party>["cells"][number],i:number){
        const readings=[...new Set(passes.map(p=>p[i]).filter(Boolean))];
        const candidates = new Set(readings.filter(t=>known.get(t)?.length===1));
        if (candidates.size===1) return known.get([...candidates][0])![0];
        if (!candidates.size) {
          compare ??= visualMatcher(original,[...known.keys()]);
          const shape=compare(cell);
          if (shape && known.get(shape)?.length===1) {
            if(shape.length===2 && !readings.length) {
              await w.setParameters({tessedit_pageseg_mode:T.PSM.SINGLE_WORD});
              const result=await w.recognize(party!.sheet,{rectangle:{left:0,top:60*i+15,width:90,height:45}});
              readings.push(normalize(result.data.text));
            }
            const agrees=readings.some(t=>{
              if(shape.length>=4) {
                return t.length===shape.length && [...shape].filter((ch,j)=>t[j]===ch).length>=shape.length-1;
              }
              // Repeated Hangul. Require both syllables to agree on two of three jamo.
              const code=shape.charCodeAt(0)-44032;
              if(!/^[가-힣]{2}/.test(t)) return false;
              const sameBase=[0,1].every(j=>Math.floor((t.charCodeAt(j)-44032)/28)===Math.floor(code/28));
              const sameRime=t[0]===t[1] && (t.charCodeAt(0)-44032)%588===code%588;
              return sameBase || sameRime;
            });
            if(agrees) return known.get(shape)![0];
          }
        }
        return "[확인필요:" + readings.join("/") + "]";
      }
      for(const [i,cell] of party.cells.entries()) names.push(await resolveCell(cell,i));
      return ["파티 명단","[빨간 바 "+party.count+"칸 · 비활성 "+party.excluded+"칸 제외]",...names].join("\n");
    }
  }
  try {
    return await Promise.race([process(), interrupted]);
  } finally {
    stopped = true;
    signal.removeEventListener("abort", abort);
    clearTimeout(timer);
    await worker?.terminate();
  }
}
