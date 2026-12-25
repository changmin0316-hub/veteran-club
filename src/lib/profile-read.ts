import type { Member } from "@prisma/client";
import { readBatch, readRows, select } from "./menu-read";

import { createHash } from "node:crypto";
import { startFirstPhotos, takeFirstPhoto, notePhotoRequest, type PreviewRow } from "./profile-pending";

type Kind = "equip" | "heaven";
type Photo = { version: string; image: string | null };
type Entry = Photo & { until: number };
// 한 서버 인스턴스에서만 공유. 세션·폼은 보관하지 않고 매번 DB 행 버전을 확인한다.
const cache = new Map<string, Entry>();
const lifetime = 90_000;
const limit = 12_000_000; // 문자 수
let size = 0;

function discard(key: string) {
  size -= cache.get(key)?.image?.length ?? 0;
  cache.delete(key);
}

function remember(key: string, photo: Photo) {
  discard(key);
  const length = photo.image?.length ?? 0;
  if (length > limit) return;
  for (const k of cache.keys()) {
    if (size + length <= limit && cache.size < 64) break;
    discard(k);
  }
  const until = Date.now() + lifetime;
  cache.set(key, { ...photo, until });
  size += length;
  setTimeout(() => {
    if (cache.get(key)?.until === until) discard(key);
  }, lifetime).unref();
}

// 최초 조회는 기존과 같이 사진당 한 번만 요청한다.
async function fetchPhoto(id: number, kind: Kind) {
  try {
    const [row] = await readRows<Photo>`
      SELECT xmin::text || ':' || "updatedAt"::text AS version,
        CASE WHEN ${kind}::text = 'equip' THEN "equipImage" ELSE "heavenImage" END AS image
      FROM "Member" WHERE id = ${id}`;
    return row ?? null;
  } catch {
    console.warn("Unable to read profile image");
    return null;
  }
}

export function photoTag(id: number, kind: Kind, version: string) {
  return createHash("sha256").update(JSON.stringify(["preview-v2", id, kind, version])).digest("hex");
}

export function photoUrl(id: number, kind: Kind, version: string) {
  return `/api/me/photo?kind=${kind}&v=${photoTag(id, kind, version)}`;
}

export function prepareProfilePhotos(id: number, demand = false) {
  startFirstPhotos(id, requested => readRows<PreviewRow>`
    SELECT m.xmin::text || ':' || m."updatedAt"::text AS version, p.kind, p.body, p."rawSize"
    FROM "PhotoPreview" p JOIN "Member" m ON m.id=p."memberId"
    WHERE p."memberId"=${id} AND p.kind=coalesce(${requested}::text,p.kind)
      AND octet_length(p.body)<=262144 LIMIT 2`, demand);
}

export async function loadPhoto(id: number, kind: Kind, tag: string, conditional: boolean, original = false) {
  if (!original) notePhotoRequest(id);
  if (!original && !conditional) {
    prepareProfilePhotos(id, true);
    const early = await takeFirstPhoto(id, kind);
    if (early && photoTag(id, kind, early.version) === tag)
      return { status: 200 as const, data: early.body, rawSize: early.rawSize, hit: true };
    const [row] = await readRows<{version: string; body: string; rawSize: number}>`
      SELECT m.xmin::text || ':' || m."updatedAt"::text AS version, p.body, p."rawSize"
      FROM "PhotoPreview" p JOIN "Member" m ON m.id=p."memberId"
      WHERE p."memberId"=${id} AND p.kind=${kind}`;
    if (row) {
      if (photoTag(id, kind, row.version) !== tag) return null;
      return { status: 200 as const, data: row.body, rawSize: row.rawSize, hit: false };
    }
  }
  const key = id + ":" + kind;
  const old = cache.get(key);
  if (conditional || (old && old.until > Date.now())) {
    const [live] = await readRows<{version: string}>`
      SELECT xmin::text || ':' || "updatedAt"::text AS version
      FROM "Member" WHERE id = ${id} AND coalesce(octet_length(
        CASE WHEN ${kind}::text = 'equip' THEN "equipImage" ELSE "heavenImage" END),0)>0`;
    if (!live || photoTag(id, kind, live.version) !== tag) return null;
    if (conditional) return { status: 304 as const };
    if (old?.image && old.version === live.version && old.until > Date.now())
      return { status: 200 as const, data: old.image, hit: true };
  }
  const result = await fetchPhoto(id, kind);
  if (!result?.image || photoTag(id, kind, result.version) !== tag) return null;
  remember(key, { version: result.version, image: result.image });
  return { status: 200 as const, data: result.image, hit: false };
}

type ProfileRow = Pick<Member, "name" | "job" | "attack" | "defense" | "accuracy" |
  "legendSkill" | "primal" | "myth1" | "myth2" | "myth3" | "skill1" |
  "skill2" | "pvpKills" | "itemCollection" | "bossKills"> & {
  hasEquip: boolean;
  hasHeaven: boolean;
  version: string;
};

export async function readProfileForm(id: number) {
  const [members, bosses] = await readBatch(
    select<ProfileRow>`SELECT xmin::text || ':' || "updatedAt"::text AS version,
      name, job, attack, defense, accuracy, "legendSkill",
      primal, myth1, myth2, myth3, skill1, skill2, "pvpKills", "itemCollection", "bossKills",
      coalesce(octet_length("equipImage"),0)>0 AS "hasEquip",
      coalesce(octet_length("heavenImage"),0)>0 AS "hasHeaven"
      FROM "Member" WHERE id = ${id}`,
    select<{id: number; name: string}>`SELECT id, name FROM "BossMonster" ORDER BY "sortOrder"`,
  );
  return [members[0] ?? null, bosses] as const;
}
