import type { Member } from "@prisma/client";
import { readBatch, readRows, select } from "./menu-read";

// 세션의 회원 ID만 사용한다. 사진은 입력 폼과 동시에 읽고 응답 스트림으로 보낸다.
export async function readProfileImage(id: number, kind: "equip" | "heaven") {
  try {
    const [row] = await readRows<{image: string | null}>`
      SELECT CASE WHEN ${kind}::text = 'equip' THEN "equipImage" ELSE "heavenImage" END AS image
      FROM "Member" WHERE id = ${id}`;
    return row?.image ?? null;
  } catch {
    console.warn("Unable to read profile image");
    return null;
  }
}

type ProfileRow = Pick<Member, "name" | "job" | "attack" | "defense" | "accuracy" |
  "legendSkill" | "primal" | "myth1" | "myth2" | "myth3" | "skill1" |
  "skill2" | "pvpKills" | "itemCollection" | "bossKills"> & {
  hasEquip: boolean;
  hasHeaven: boolean;
};

export async function readProfileForm(id: number) {
  const [members, bosses] = await readBatch(
    select<ProfileRow>`SELECT name, job, attack, defense, accuracy, "legendSkill",
      primal, myth1, myth2, myth3, skill1, skill2, "pvpKills", "itemCollection", "bossKills",
      coalesce(octet_length("equipImage"),0)>0 AS "hasEquip",
      coalesce(octet_length("heavenImage"),0)>0 AS "hasHeaven"
      FROM "Member" WHERE id = ${id}`,
    select<{id: number; name: string}>`SELECT id, name FROM "BossMonster" ORDER BY "sortOrder"`,
  );
  return [members[0] ?? null, bosses] as const;
}
