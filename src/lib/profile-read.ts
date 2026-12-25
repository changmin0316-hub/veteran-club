import type { Member } from "@prisma/client";
import { readBatch, readRows, select } from "./menu-read";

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

export async function readProfile(id: number) {
  const details = readProfileForm(id);
  function photo(kind: Kind) {
    const key = id + ":" + kind;
    const old = cache.get(key);
    const pending = old && old.until > Date.now() ? null : fetchPhoto(id, kind);
    return details.then(async ([member]) => {
      if (!member) {
        discard(key);
        return null;
      }
      if (!(kind === "equip" ? member.hasEquip : member.hasHeaven)) {
        if (!old || old.version !== member.version || old.until <= Date.now()) {
          remember(key, { version: member.version, image: null });
        }
        return null;
      }
      if (old?.image && old.until > Date.now() && old.version === member.version) return old.image;
      const result = await (pending ?? fetchPhoto(id, kind));
      if (!result?.image || result.version !== member.version) return null;
      remember(key, result);
      return result.image;
    }, () => null);
  }
  const equip = photo("equip");
  const heaven = photo("heaven");
  const [member, bosses] = await details;
  return { member, bosses, equip, heaven };
}

type ProfileRow = Pick<Member, "name" | "job" | "attack" | "defense" | "accuracy" |
  "legendSkill" | "primal" | "myth1" | "myth2" | "myth3" | "skill1" |
  "skill2" | "pvpKills" | "itemCollection" | "bossKills"> & {
  hasEquip: boolean;
  hasHeaven: boolean;
  version: string;
};

async function readProfileForm(id: number) {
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
