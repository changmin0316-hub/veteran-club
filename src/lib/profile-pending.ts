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
  };
};
const pool = shared.vcFirstPhotos ??= {
  pending: new Map<number, Slot>(), recent: new Map<number, number>(), pauseUntil: 0,
};

export function clearFirstPhotos(id: number) {
  pool.pending.delete(id);
  pool.recent.delete(id);
}

export function startFirstPhotos(id: number, read: () => Promise<PreviewRow[]>) {
  const now = Date.now();
  if (now < pool.pauseUntil || (pool.recent.get(id) ?? 0) > now || pool.pending.size >= 8) return;
  if (pool.recent.size >= 512) pool.recent.delete(pool.recent.keys().next().value!);
  pool.recent.set(id, now + 300_000);
  const slot: Slot = { expires: now + 3000, used: new Set(), rows: read().catch(() => []) };
  pool.pending.set(id, slot);
  setTimeout(() => {
    if (pool.pending.get(id) !== slot) return;
    pool.pending.delete(id);
    // If the browser used its own cache or another instance served the images,
    // stop speculative reads on this instance for five minutes.
    if (!slot.used.size) pool.pauseUntil = Date.now() + 300_000;
  }, 3000).unref();
}

export async function takeFirstPhoto(id: number, kind: PreviewRow["kind"]) {
  const slot = pool.pending.get(id);
  if (!slot || Date.now() >= slot.expires || slot.used.has(kind)) return;
  slot.used.add(kind);
  const rows = await slot.rows;
  if (pool.pending.get(id) !== slot || Date.now() >= slot.expires) return;
  return rows.find(row => row.kind === kind);
}
