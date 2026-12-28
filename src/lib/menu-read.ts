import { Prisma, type Week, type Member, type Guild, type AttendanceCategory, type BossMonster } from "@prisma/client";
import { menuSql } from "./neon-transport";
import { prisma } from "@/lib/db";

// 읽기 전용. Neon에서는 HTTP로 묶어 전송하고, 다른 DB나 연결 장애 시 Prisma 사용.
const sql = menuSql();

async function read<T>(
  query: (db: NonNullable<typeof sql>) => Promise<T>,
  fallback: () => Promise<T>,
): Promise<T> {
  if (sql) {
    try {
      return await query(sql);
    } catch {
      console.warn("Menu read failed over HTTP. Retrying with Prisma.");
    }
  }
  return fallback();
}

export function readMemberCount() {
  return read(async db => {
    const [row] = await db`SELECT count(*)::int AS total FROM "Member"`;
    return row.total as number;
  }, () => prisma.member.count());
}

export function readLogs() {
  const fallback = () => Promise.all([
    prisma.activityLog.findMany({ orderBy: { createdAt: "desc" }, take: 1000 }),
    prisma.member.findMany({
      select: { id: true, name: true },
      orderBy: [{ role: "desc" }, { name: "asc" }],
    }),
  ]);
  return read(async db => {
    const result = await db.transaction([
      // Prisma stores timestamps without a zone as UTC. Avoid local-time parsing.
      db`SELECT id, "actorId", "actorName", action, detail, "targetMemberId",
                "createdAt" AT TIME ZONE 'UTC' AS "createdAt"
         FROM "ActivityLog" ORDER BY "createdAt" DESC LIMIT 1000`,
      db`SELECT id, name FROM "Member" ORDER BY role DESC, name ASC`,
    ]);
    return result as Awaited<ReturnType<typeof fallback>>;
  }, fallback);
}

export function readProfile(id: number) {
  const fallback = () => Promise.all([
    prisma.member.findUnique({
      where: { id },
      select: {
        name: true, job: true, attack: true, defense: true, accuracy: true,
        legendSkill: true, primal: true, myth1: true, myth2: true, myth3: true,
        skill1: true, skill2: true, pvpKills: true, itemCollection: true,
        bossKills: true, equipImage: true, heavenImage: true,
      },
    }),
    prisma.bossMonster.findMany({
      select: { id: true, name: true }, orderBy: { sortOrder: "asc" },
    }),
  ]);
  return read(async db => {
    const [members, bosses] = await db.transaction([
      db`SELECT name, job, attack, defense, accuracy, "legendSkill", primal,
                myth1, myth2, myth3, skill1, skill2, "pvpKills", "itemCollection",
                "bossKills", "equipImage", "heavenImage"
         FROM "Member" WHERE id = ${id}`,
      db`SELECT id, name FROM "BossMonster" ORDER BY "sortOrder" ASC`,
    ]);
    return [members[0] ?? null, bosses] as Awaited<ReturnType<typeof fallback>>;
  }, fallback);
}

// SQL과 바인딩 값을 분리한 채 두 드라이버에 같은 조회를 전달한다.
// 날짜 필드는 Postgres의 UTC timestamp를 AT TIME ZONE 'UTC'로 명시한다.
type Select<Row> = Prisma.Sql & { readonly rowType?: Row };

export function select<Row>(strings: TemplateStringsArray, ...values: Prisma.Sql["values"]): Select<Row> {
  return Prisma.sql(strings, ...values);
}

export function readBatch<T extends unknown[]>(
  ...queries: { [K in keyof T]: Select<T[K]> }
): Promise<{ [K in keyof T]: T[K][] }> {
  type Result = { [K in keyof T]: T[K][] };
  return read(
    async db => await db.transaction(
      queries.map(q => db.query(q.text, q.values)), { readOnly: true }
    ) as Result,
    async () => await prisma.$transaction(queries.map(q => prisma.$queryRaw(q))) as Result,
  );
}

export async function readRows<Row>(strings: TemplateStringsArray, ...values: Prisma.Sql["values"]) {
  const [rows] = await readBatch(select<Row>(strings, ...values));
  return rows;
}

// Only for a single read-only preview SELECT. Keep the same HTTP/Prisma fallback.
export function readPreviewRows<Row>(strings: TemplateStringsArray, ...values: Prisma.Sql["values"]) {
  const query = select<Row>(strings, ...values);
  return read(
    async db => await db.query(query.text, query.values) as Row[],
    () => prisma.$queryRaw<Row[]>(query),
  );
}

export const weeksQuery = select<Pick<Week, "id" | "number" | "name" | "settled">>
  `SELECT id, number, name, settled FROM "Week" ORDER BY number DESC`;
export const guildsQuery = select<Pick<Guild, "id" | "name" | "order">>
  `SELECT id, name, "order" FROM "Guild" ORDER BY "order"`;
export const categoriesQuery = select<Pick<AttendanceCategory, "id" | "name" | "weight" | "sortOrder">>
  `SELECT id, name, weight, "sortOrder" FROM "AttendanceCategory" ORDER BY "sortOrder"`;
export const bossesQuery = select<Pick<BossMonster, "id" | "name" | "sortOrder">>
  `SELECT id, name, "sortOrder" FROM "BossMonster" ORDER BY "sortOrder"`;
export const attendedQuery = select<{ memberId: number; weekId: number }>
  `SELECT DISTINCT "memberId", "weekId" FROM "AttendanceRecord" WHERE count > 0`;
export type MemberOption = Pick<Member, "id" | "name" | "guildId">;
