// Detect the repeated party-card grid from full health bars. Empty/dark bars
// still use the same grid, so check every cell for both level and name text.
export function partyCells(a: Uint8ClampedArray, w: number, h: number) {
  const bars: { x: number; y: number; len: number }[] = [];
  for (let y = Math.floor(h * 0.14); y < h * 0.83; y++) {
    let start = -1;
    for (let x = 0; x <= w; x++) {
      const i = (y * w + x) * 4;
      if (x < w && a[i] > 88 && a[i] > a[i + 1] * 1.75 && a[i] > a[i + 2] * 1.42) {
        if (start < 0) start = x;
        continue;
      }
      if (start < 0) continue;
      const len = x - start;
      if (len > h * 0.135 && len < h * 0.26) bars.push({ x: start, y, len });
      start = -1;
    }
  }
  if (!bars.length) return [];
  const median = (ns: number[]) => ns.sort((a, b) => a - b)[Math.floor(ns.length / 2)];
  const size = median(bars.map((b) => b.len));
  const full = bars.filter((b) => Math.abs(b.len - size) < size * 0.035);
  const cluster = (ns: number[]) => {
    const groups: number[][] = [];
    for (const n of ns.sort((a, b) => a - b)) {
      const prev = groups[groups.length - 1];
      if (!prev || n - prev[0] > size * 0.12) groups.push([n]);
      else prev.push(n);
    }
    return groups.filter((g) => g.length >= 2).map(median);
  };
  const xs = cluster(full.map((b) => b.x)),
    ys = cluster(full.map((b) => b.y));
  if (xs.length < 2 || !ys.length) return [];
  function pitch(ns: number[], expected: number) {
    const values: number[] = [];
    for (const n of ns.slice(1)) {
      const d = n - ns[0],
        gap = Math.round(d / (size * expected));
      if (gap && Math.abs(d / gap - size * expected) < size * 0.045) values.push(d / gap);
    }
    return values.length ? median(values) : 0;
  }
  const dx = pitch(xs, 1.45),
    dy = pitch(ys, 0.595) || dx * 0.411;
  if (!dx) return [];
  const k = dx / 314;
  function grid(lo: number, hi: number, step: number) {
    const out: number[] = [];
    for (let p = lo - Math.floor(lo / step) * step; p < hi; p += step) out.push(Math.round(p));
    return out;
  }
  const cells: { x: number; y: number; k: number;active:boolean }[] = [];
  for (const x of grid(xs[0] - 25 * k, w - 95 * k, dx))
    for (const y of grid(ys[0], h * 0.83, dy)) {
      if (y < 85 * k) continue;
      const count = (l: number, r: number, t: number, b: number, limit: number) => {
        let n = 0;
        for (let j = Math.round(y + t * k); j < y + b * k; j++)
          for (let i = Math.round(x + l * k); i < Math.min(w, x + r * k); i++) {
            const p = (j * w + i) * 4;
            if (a[p + 1] > limit && a[p + 2] > limit) n++;
          }
        return n / (k * k);
      };
      if (
        count(53, 110, -58, -40, 100) < 48 ||
        count(54, 82, -34, -15, 125) < 42 ||
        count(84, 146, -34, -15, 115) < 28
      )
        continue;
      // Only a continuous red segment directly under this character counts.
      let redRows=0;
      for(let j=Math.round(y-5*k);j<=y+5*k;j++){
        let run=0;
        for(let i=x;i<Math.min(w,x+220*k);i++){
          const p=4*(w*j+i);
          run=a[p]>80 && a[p]-a[p+1]>36 && a[p]-a[p+2]>24 ? run+1:0;
          if(run>=10*k){redRows++;break}
        }
      }
      cells.push({ x, y, k, active:redRows>=Math.max(2,2*k) });
    }
  return cells.length >= 3 && cells.length <= 50 ? cells : [];
}

export function partySheet(src: HTMLCanvasElement, scale: number, contrast: number, offset = 81) {
  const ctx = src.getContext("2d")!,
    pixels = ctx.getImageData(0, 0, src.width, src.height);
  const all = partyCells(pixels.data, src.width, src.height);
  const cells=all.filter(c=>c.active);
  if (!cells.length) return null;
  const sheet = document.createElement("canvas");
  sheet.width = 180 * scale;
  sheet.height = (40 * cells.length + 12) * scale;
  const g = sheet.getContext("2d")!;
  g.fillStyle = "white";
  g.fillRect(0, 0, sheet.width, sheet.height);
  cells.forEach(({ x, y, k }, i) => {
    g.drawImage(
      src,
      x + k * offset,
      y - 36 * k,
      k * (233 - offset),
      24 * k,
      10 * scale,
      (12 + 40 * i) * scale,
      (233 - offset) * scale,
      24 * scale,
    );
  });
  const out = g.getImageData(0, 0, sheet.width, sheet.height);
  const a = out.data;
  for (let i = 0; i < a.length; i += 4) {
    if (a[i] === 255 && a[i + 1] === 255 && a[i + 2] === 255) continue;
    a[i] = a[i + 1] = a[i + 2] = 128 + (108 - a[i + 1]) * contrast;
  }
  g.putImageData(out, 0, 0);
  return { sheet, count: cells.length, cells, excluded:all.length-cells.length };
}
