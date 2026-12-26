import { readBatch, select, weeksQuery, guildsQuery } from "@/lib/menu-read";
import { readSessions } from "@/lib/attendance-read";
import type { SettlementResult, SettlementRow } from "@/lib/settlement";

type Viewer = { memberId: number; role: string };
export async function readAttendanceTable(me: Viewer, weekId: number | null, guildId: number | null) {
  const table = select<{
    guildId: number | null;
    inputs: Parameters<typeof calculateSettlement>[0];
  }>`
    WITH chosen AS (
      SELECT w.*, CASE WHEN ${weekId === null}
        THEN (SELECT id FROM "Guild" ORDER BY "order" LIMIT 1)
        ELSE ${guildId}::int END AS gid
      FROM "Week" w WHERE ${weekId === null} OR w.id=${weekId}::int
      ORDER BY number DESC LIMIT 1
    )
    SELECT w.gid AS "guildId", jsonb_build_object(
      'week', to_jsonb(w) - 'gid',
      'categories', ARRAY(SELECT to_jsonb(c) FROM "AttendanceCategory" c ORDER BY c."sortOrder"),
      'members', ARRAY(SELECT jsonb_build_object('id',m.id,'name',m.name,'guildId',m."guildId",
         'attack',m.attack,'defense',m.defense,'accuracy',m.accuracy)
        FROM "Member" m WHERE w.gid IS NULL OR m."guildId"=w.gid ORDER BY m."guildId", m.name),
      'records', ARRAY(SELECT to_jsonb(r) FROM "AttendanceRecord" r WHERE r."weekId"=w.id),
      'exclusions', ARRAY(SELECT to_jsonb(e) FROM "SettlementExclusion" e WHERE e."weekId"=w.id),
      'extraPays', ARRAY(SELECT to_jsonb(x) FROM "ExtraPay" x WHERE x."weekId"=w.id),
      'paidMarks', ARRAY(SELECT to_jsonb(p) FROM "SettlementPaid" p WHERE p."weekId"=w.id),
      'guildExclude', (SELECT to_jsonb(g) FROM "WeekGuildExclude" g
        WHERE g."weekId"=w.id AND g."guildId"=w.gid)
    ) AS inputs FROM chosen w`;
  const [[first]] = await readBatch(table);
  if (!first) return null;
  const data = calculateSettlement(first.inputs);
  // Operators manage everyone’s attendance. Only admins see financial fields.
  if (me.role !== "ADMIN" && me.role !== "COMMANDER") {
    data.rows = data.rows.filter(r => r.memberId === me.memberId);
  }
  if (me.role !== "ADMIN") {
    data.rows = data.rows.map(r => ({
      ...r, shareRatio: 0, share: 0, extra: 0, paid: false, excluded: false,
    }));
    data.week.diamond = data.week.excludeRatio = 0;
    data.pool = data.distributable = data.excludeAmount = data.totalScore = 0;
  }
  return { guildId: first.guildId, data };
}

export async function readFirstAttendance(me: Viewer) {
  const [[weeks, guilds], records, first] = await Promise.all([
    readBatch(weeksQuery, guildsQuery),
    readSessions(null),
    readAttendanceTable(me, null, null),
  ]);
  const data = first && first.guildId === (guilds[0]?.id ?? null)
    && first.data.week.id === weeks[0]?.id ? first.data : null;
  return { weeks, guilds, records, data };
}

// Read-only projection. Keep the calculation identical to lib/settlement.ts.
function calculateSettlement({
  week, categories, members, records, exclusions, extraPays, paidMarks, guildExclude,
}: {
  week: SettlementResult["week"];
  categories: SettlementResult["categories"];
  members: { id: number; name: string; guildId: number | null; attack: number; defense: number; accuracy: number }[];
  records: { memberId: number; categoryId: number; count: number }[];
  exclusions: { memberId: number }[];
  extraPays: { memberId: number; amount: number }[];
  paidMarks: { memberId: number }[];
  guildExclude: { ratio: number | null; diamond: number | null } | null;
}): SettlementResult {
  // 군별 설정이 있으면 우선, 없으면 주차 전체값으로 폴백
  const excludeRatio = guildExclude?.ratio ?? week.excludeRatio;
  const guildDiamond = guildExclude?.diamond ?? week.diamond;

  const weightById = new Map(categories.map((c) => [c.id, c.weight]));
  const excludedSet = new Set(exclusions.map((e) => e.memberId));
  const extraById = new Map(extraPays.map((e) => [e.memberId, e.amount]));
  const paidSet = new Set(paidMarks.map((p) => p.memberId));

  // 멤버별 카테고리 카운트 집계
  const countsByMember = new Map<number, Record<number, number>>();
  for (const r of records) {
    if (!countsByMember.has(r.memberId)) countsByMember.set(r.memberId, {});
    countsByMember.get(r.memberId)![r.categoryId] = r.count;
  }

  const base = members.map((m) => {
    const counts = countsByMember.get(m.id) ?? {};
    let applied = 0;
    let score = 0;
    for (const [cid, cnt] of Object.entries(counts)) {
      applied += cnt;
      score += cnt * (weightById.get(Number(cid)) ?? 0);
    }
    return {
      member: m,
      counts,
      applied,
      score,
      excluded: excludedSet.has(m.id),
    };
  });

  const maxScore = Math.max(0, ...base.map((b) => b.score));
  const totalScore = base
    .filter((b) => !b.excluded)
    .reduce((s, b) => s + b.score, 0);

  const pool = guildDiamond;
  const excludeAmount = Math.floor((pool * excludeRatio) / 100);
  const distributable = pool - excludeAmount;

  const rows: SettlementRow[] = base.map((b) => {
    const shareRatio =
      b.excluded || totalScore <= 0 ? 0 : b.score / totalScore;
    const extra = extraById.get(b.member.id) ?? 0;
    return {
      memberId: b.member.id,
      name: b.member.name,
      guildId: b.member.guildId,
      statTotal: b.member.attack + b.member.defense + b.member.accuracy,
      applied: b.applied,
      score: b.score,
      attendanceRate: maxScore > 0 ? b.score / maxScore : 0,
      shareRatio,
      extra,
      share: Math.floor(distributable * shareRatio) + extra,
      excluded: b.excluded,
      paid: paidSet.has(b.member.id),
      counts: b.counts,
    };
  });

  return {
    week: {
      id: week.id,
      number: week.number,
      name: week.name,
      excludeRatio, // 선택한 군의 적용 비율(군별 값 또는 폴백)
      diamond: guildDiamond, // 선택한 군의 정산금(군별 값 또는 폴백)
      settled: week.settled,
    },
    categories: categories.map((c) => ({
      id: c.id,
      name: c.name,
      weight: c.weight,
    })),
    rows,
    pool,
    excludeAmount,
    distributable,
    totalScore,
  };
}
