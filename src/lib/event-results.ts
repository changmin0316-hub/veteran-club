import { readRows as queryRows } from "@/lib/menu-read";
import { ymOf } from "@/lib/stats";

interface ResultRow {
  eventId: number;
  high: number;
  mid: number;
  low: number;
  eventItemId: number | null;
  itemName: string;
  rarity: string;
  basePrice: number;
  winnerId: number | null;
  byRandom: boolean;
  memberId: number | null;
  name: string;
  guildId: number | null;
  job: string | null;
  statTotal: number;
  statDelta: number | null;
  attendanceRate: number;
}

export type EventResults = {
  eventId: number;
  limits: {high:number; mid:number; low:number};
  items: Array<Pick<ResultRow,"itemName"|"rarity"|"basePrice"|"winnerId"|"byRandom"> & {
    eventItemId:number;
    bidders: Array<Pick<ResultRow,"name"|"guildId"|"job"|"statTotal"|"statDelta"|"attendanceRate"> & {memberId:number}>;
  }>;
};

// 운영진 화면과 이벤트 전환 API가 동일한 순서와 집계식을 사용한다.
export async function eventResults(id: number | null): Promise<EventResults | null> {
  const rows = await queryRows<ResultRow>`
    WITH target AS (
      SELECT id,"limitHigh","limitMid","limitLow" FROM "Event"
      WHERE ${id}::int IS NULL OR id=${id}::int
      ORDER BY active DESC,"createdAt" DESC,id DESC LIMIT 1
    ), attendance AS (
      SELECT "memberId", count(distinct "weekId")::float8 / (SELECT count(*) FROM "Week") AS rate
      FROM "AttendanceRecord" WHERE count>0 GROUP BY "memberId"
    )
    SELECT e.id AS "eventId", e."limitHigh" AS high,e."limitMid" AS mid,e."limitLow" AS low,
      x.id AS "eventItemId", i.name AS "itemName",i.rarity,i."basePrice",x."winnerId",x."byRandom",
      m.id AS "memberId",m.name,m."guildId",m.job,coalesce(a.rate,0) AS "attendanceRate",
      m.attack+m.defense+m.accuracy AS "statTotal",
      m.attack+m.defense+m.accuracy-s.attack-s.defense-s.accuracy AS "statDelta"
    FROM target e
    LEFT JOIN "EventItem" x ON x."eventId"=e.id
    LEFT JOIN "Item" i ON i.id=x."itemId"
    LEFT JOIN "Bid" b ON b."eventItemId"=x.id
    LEFT JOIN "Member" m ON m.id=b."memberId"
    LEFT JOIN "MonthlyStat" s ON s."memberId"=m.id AND s.ym=${ymOf()}
    LEFT JOIN attendance a ON a."memberId"=m.id
    ORDER BY x.id,b."createdAt",b.id
  `;
  if (!rows.length) return null;
  const {eventId,high,mid,low}=rows[0];
  const items: EventResults["items"]=[];
  for (const r of rows) {
    const {eventItemId,itemName,rarity,basePrice,winnerId,byRandom}=r;
    if (eventItemId===null) continue;
    if (items.at(-1)?.eventItemId!==eventItemId)
      items.push({eventItemId,itemName,rarity,basePrice,winnerId,byRandom,bidders:[]});
    const {memberId,name,guildId,job,statTotal,statDelta,attendanceRate}=r;
    if (memberId!==null) items[items.length-1].bidders.push({memberId,name,guildId,job,statTotal,statDelta,attendanceRate});
  }
  return {eventId,limits:{high,mid,low},items};
}
