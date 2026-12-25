import { readRows as queryRows } from "@/lib/menu-read";
import type { BidView, EventOpt } from "@/app/(main)/BidClient";

type BidPage = { events: EventOpt[]; view: BidView & {active:boolean} };

export async function bidPage(memberId:number, id:number|null = null) {
  const [row] = await queryRows<BidPage>`
    WITH available AS (
      SELECT e.id,e.name,e."createdAt",e."weekId",e.active
      FROM "Event" e
      WHERE (${id}::int IS NULL AND e.active OR e.id=${id}::int)
        AND (e."guildId" IS NULL OR e."guildId"=(SELECT "guildId" FROM "Member" WHERE id=${memberId}))
    ), chosen AS (
      SELECT * FROM available ORDER BY "createdAt" DESC,id DESC LIMIT 1
    )
    SELECT
      (SELECT jsonb_agg(jsonb_build_object('id',id,'name',name) ORDER BY "createdAt" DESC,id DESC) FROM available) AS events,
      jsonb_build_object(
        'eventId',e.id,'eventName',e.name,'active',e.active,
        'eventCreatedAt',to_char(e."createdAt",'YYYY-MM-DD"T"HH24:MI:SS.MS"Z"'),
        'attendanceLinked',e."weekId" IS NOT NULL,
        'eligible',e."weekId" IS NULL OR EXISTS (
          SELECT 1 FROM "AttendanceRecord" r WHERE r."weekId"=e."weekId" AND r."memberId"=${memberId} AND r.count>0
        ),
        'linkedWeekName',coalesce(w.name,w.number::text || '주차'),
        'items',ARRAY(
          SELECT jsonb_build_object('eventItemId',x.id,'name',i.name,'rarity',i.rarity,
            'basePrice',i."basePrice",'bidCount',count(b.id),'mine',coalesce(bool_or(b."memberId"=${memberId}),false))
          FROM "EventItem" x JOIN "Item" i ON i.id=x."itemId"
          LEFT JOIN "Bid" b ON b."eventItemId"=x.id
          WHERE x."eventId"=e.id GROUP BY x.id,i.id ORDER BY i.name,x.id
        )
      ) AS view
    FROM chosen e LEFT JOIN "Week" w ON w.id=e."weekId"
  `;
  return row ?? null;
}
