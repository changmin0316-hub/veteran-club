import { Prisma } from "@prisma/client";

// Read live membership once per registered session, without creating category counts.
export function bonusCredits(week: Prisma.Sql) {
  return Prisma.sql`
    SELECT p."memberId", SUM(e.bonus)::int AS points
    FROM "AttendanceBonusCredit" c
    JOIN "AttendanceSlot" a ON a."sessionId"=c."sessionId"
    JOIN "AttendanceEvent" e ON e."slotId"=a.id AND e.bonus IS NOT NULL
    JOIN "AttendanceSessionMember" p ON p."sessionId"=c."sessionId"
    WHERE a."weekId"=${week}
    GROUP BY p."memberId"`;
}
