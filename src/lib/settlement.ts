import { Prisma } from "@prisma/client";
import { bonusCredits } from "./bonus-credit";
import { readBatch, select } from "./menu-read";

export interface SettlementRow {
  memberId: number;
  name: string;
  guildId: number | null;
  statTotal: number; // 3대 스탯 합
  manualExcluded?: boolean;
  autoExcluded?: boolean;
  exception?: boolean;
  normalScore: number;
  applied: number; // 적용 횟수(출석 총 횟수)
  bonusScore: number;
  score: number; // 가중 출석 점수
  attendanceRate: number; // 출석율 (0~1, 최고점 대비)
  shareRatio: number; // 분배율 (0~1, 포함 인원 점수 합 대비)
  extra: number; // 추가 분배금(수동 지급)
  share: number; // 분배금 (비율분배 + 추가분배금)
  excluded: boolean; // 분배 제외 여부
  paid: boolean; // 분배금 선지급 완료 표시
  counts: Record<number, number>; // categoryId -> count
}

export interface SettlementResult {
  policy?: {threshold:number;inclusive:boolean;revision:number;legacy:boolean};
  week: { id: number; number: number; name: string | null; excludeRatio: number; diamond: number; settled: boolean };
  categories: { id: number; name: string; weight: number }[];
  rows: SettlementRow[];
  pool: number; // 길드 정산금(다이아)
  excludeAmount: number; // 제외금액(힐비)
  distributable: number; // 실제 분배 재원
  totalScore: number; // 포함 인원 점수 합
}

export async function readSettlement(weekId: number|null, guildId: number|null, tx?: Prisma.TransactionClient) {
  type RecordInput = {
    guildId: number | null;
    inputs: Parameters<typeof calculateSettlement>[0];
  };
  const table = select<RecordInput>`
    WITH chosen AS (
      SELECT w.*, CASE WHEN ${weekId === null}
        THEN (SELECT id FROM "Guild" ORDER BY "order" LIMIT 1)
        ELSE ${guildId}::int END AS gid
      FROM "Week" w WHERE ${weekId === null} OR w.id=${weekId}::int
      ORDER BY number DESC LIMIT 1
    )
    SELECT w.gid AS "guildId", jsonb_build_object(
      'week', (to_jsonb(w) - 'gid') || jsonb_build_object('settled',guild_closed(w.id,w.gid)),
      'categories', ARRAY(SELECT to_jsonb(c) FROM "AttendanceCategory" c ORDER BY c."sortOrder"),
      'members', ARRAY(SELECT jsonb_build_object('id',m.id,'name',m.name,'guildId',m."guildId",
         'attack',m.attack,'defense',m.defense,'accuracy',m.accuracy)
        FROM "Member" m WHERE w.gid IS NULL OR m."guildId"=w.gid ORDER BY m."guildId", m.name),
      'policy', CASE WHEN gc."weekId" IS NOT NULL THEN gc.policy
          ELSE (SELECT to_jsonb(p) FROM "AttendancePolicy" p WHERE p."weekId"=w.id) END,
      'records', ARRAY(SELECT to_jsonb(r) FROM "AttendanceRecord" r WHERE r."weekId"=w.id),
      'credits', ARRAY(SELECT to_jsonb(b) FROM (${bonusCredits(Prisma.sql`w.id`)}) b),
      'exclusions', ARRAY(SELECT to_jsonb(e) FROM "SettlementExclusion" e WHERE e."weekId"=w.id),
      'extraPays', ARRAY(SELECT to_jsonb(x) FROM "ExtraPay" x WHERE x."weekId"=w.id),
      'paidMarks', ARRAY(SELECT to_jsonb(p) FROM "SettlementPaid" p WHERE p."weekId"=w.id),
      'guildExclude', (SELECT to_jsonb(g) FROM "WeekGuildExclude" g
        WHERE g."weekId"=w.id AND g."guildId"=w.gid)
    ) AS inputs FROM chosen w LEFT JOIN "GuildClose" gc ON gc."weekId"=w.id AND gc."guildId"=w.gid`;
  const [first] = tx ? await tx.$queryRaw<RecordInput[]>(table) : (await readBatch(table))[0];
  if (!first) return null;
  const data = calculateSettlement(first.inputs);
  return { guildId: first.guildId, data };
}

export async function computeSettlement(weekId:number, guildId?:number|null) {
  return (await readSettlement(weekId, guildId ?? null))?.data ?? null;
}

function calculateSettlement({
  policy, week, categories, members, records, credits, exclusions, extraPays, paidMarks, guildExclude,
}: {
  policy: (NonNullable<SettlementResult["policy"]> & {exceptions:number[]}) | null;
  week: SettlementResult["week"];
  categories: SettlementResult["categories"];
  members: { id: number; name: string; guildId: number | null; attack: number; defense: number; accuracy: number }[];
  records: { memberId: number; categoryId: number; count: number }[];
  credits: { memberId:number; points:number }[];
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

  const bonusById = new Map(credits.map(c => [c.memberId, c.points]));
  const { threshold=50, inclusive=false, revision=0, legacy=false, exceptions=[] } = policy ?? {};
  const overrides = new Set(exceptions);
  const special = new Set(categories.filter(c=>/^특별점수(?:\(|$)/.test(c.name.replace(/\s/g,""))).map(c=>c.id));
  const scored = members.map((m) => {
    const counts = countsByMember.get(m.id) ?? {};
    let applied = 0;
    const bonusScore = bonusById.get(m.id) ?? 0;
    let normalScore = 0;
    let score = bonusScore;
    for (const [cid, cnt] of Object.entries(counts)) {
      applied += cnt;
      const points = cnt * (weightById.get(Number(cid)) ?? 0);
      score += points;
      if (!special.has(Number(cid))) normalScore += points;
    }
    return {
      member: m,
      counts,
      applied,
      bonusScore,
      score,
      normalScore: legacy ? score : normalScore,
    };
  });

  const maxScore = Math.max(0, ...scored.map(b => b.normalScore));
  const base = scored.map(b => {
    const manualExcluded = excludedSet.has(b.member.id);
    const exception = !legacy && !manualExcluded && overrides.has(b.member.id);
    // Compare exact scores, never the rounded display percentage.
    const diff = b.normalScore * 100 - threshold * maxScore;
    const autoExcluded = !legacy && !manualExcluded && !exception &&
      (maxScore===0 ? (!inclusive || threshold>0) : inclusive ? diff<0 : diff<=0);
    return {...b, manualExcluded, autoExcluded, exception, excluded:manualExcluded||autoExcluded};
  });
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
      bonusScore: b.bonusScore,
      score: b.score,
      normalScore:b.normalScore,
      manualExcluded:b.manualExcluded, autoExcluded:b.autoExcluded, exception:b.exception,
      attendanceRate: maxScore > 0 ? b.normalScore / maxScore : 0,
      shareRatio,
      extra,
      share: legacy ? Math.floor(distributable * shareRatio) + extra : 0,
      excluded: b.excluded,
      paid: paidSet.has(b.member.id),
      counts: b.counts,
    };
  });

  // Allocate whole diamonds by largest remainder. Keep the original formula for archived weeks.
  if (!legacy) {
    const eligible = rows.filter(r=>!r.excluded);
    const extras = eligible.reduce((n,r)=>n+r.extra,0);
    const budget = Math.max(0, distributable-extras);
    const denominator = extras>distributable ? extras : totalScore;
    const amount = extras>distributable ? distributable : budget;
    let left = amount;
    const portions = eligible.map(row=>{
      const weight = extras>distributable ? row.extra : row.score;
      const product = BigInt(amount)*BigInt(weight);
      const baseShare = denominator>0 ? Number(product/BigInt(denominator)) : 0;
      row.share = baseShare + (extras>distributable ? 0 : row.extra);
      left -= baseShare;
      return {row, remainder:denominator>0 ? Number(product%BigInt(denominator)) : 0};
    });
    if (denominator>0) {
      portions.sort((a,b)=>b.remainder-a.remainder || a.row.memberId-b.row.memberId);
      for (const part of portions.slice(0,left)) part.row.share++;
    }
  }

  return {
    policy:{threshold,inclusive,revision,legacy},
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
