// A short handoff between the authenticated document and its two image requests.
// No dependency on affinity between Vercel function instances.
export type PreviewRow = {
  kind: "equip" | "heaven";
  version: string;
  body: string;
  rawSize: number;
};
type Slot = {
  expires: number;
  used: Set<PreviewRow["kind"]>;
  rows: Promise<PreviewRow[]>;
};
const shared = globalThis as typeof globalThis & {
  vcFirstPhotos?: {
    pending: Map<number, Slot>;
    recent: Map<number, number>;
    pauseUntil: number;
    servedUntil: number;
  };
};
const pool = shared.vcFirstPhotos ??= {
  pending: new Map<number, Slot>(), recent: new Map<number, number>(), pauseUntil: 0, servedUntil: 0,
};

function rememberVisit(id: number, now: number) {
  if (pool.recent.size >= 512) pool.recent.delete(pool.recent.keys().next().value!);
  pool.recent.set(id, now + 300_000);
}

export function notePhotoRequest(id: number) {
  const now = Date.now();
  pool.servedUntil = now + 300_000;
  rememberVisit(id, now);
}

export function clearFirstPhotos(id: number) {
  pool.pending.delete(id);
  pool.recent.delete(id);
}

export function startFirstPhotos(id: number, read: (kind: PreviewRow["kind"] | null) => Promise<PreviewRow[]>, demand = false) {
  const now = Date.now();
  // On Vercel, do not guess whether a new page worker also handles image requests.
  // A photo-only worker can still combine two concurrent authenticated requests.
  if (pool.pending.size >= 8 || pool.pending.has(id)) return;
  if (!demand && ((process.env.VERCEL === "1" && pool.servedUntil <= now) ||
      now < pool.pauseUntil || (pool.recent.get(id) ?? 0) > now)) return;
  rememberVisit(id, now);
  const ttl = demand ? 1500 : 3000;
  const used = new Set<PreviewRow["kind"]>();
  // Only batch the two bodies on a photo worker if both were requested here.
  const rows = demand ? new Promise<void>(resolve => setTimeout(resolve, 12))
    .then(() => read(used.size === 1 ? [...used][0] : null)) : read(null);
  const slot: Slot = { expires: now + ttl, used, rows: rows.catch(() => []) };
  pool.pending.set(id, slot);
  setTimeout(() => {
    if (pool.pending.get(id) !== slot) return;
    pool.pending.delete(id);
    // If the browser used its own cache or another instance served the images,
    // stop speculative reads on this instance for five minutes.
    if (!slot.used.size) pool.pauseUntil = Date.now() + 300_000;
  }, ttl).unref();
}

export async function takeFirstPhoto(id: number, kind: PreviewRow["kind"]) {
  const slot = pool.pending.get(id);
  if (!slot || Date.now() >= slot.expires || slot.used.has(kind)) return;
  slot.used.add(kind);
  const rows = await slot.rows;
  if (pool.pending.get(id) !== slot || Date.now() >= slot.expires) return;
  return rows.find(row => row.kind === kind);
}
