import { NextRequest, NextResponse } from "next/server";
import { z } from "zod";
import { prisma } from "@/lib/db";
import { hashPassword, verifyPassword } from "@/lib/auth";
import { requireUser, AuthError } from "@/lib/guard";
import { logActivity, memberDiff } from "@/lib/log";
import { getSession } from "@/lib/session";
import { saveWithPreviews } from "@/lib/photo-write";

export const dynamic = "force-dynamic";

function handleAuth(e: unknown) {
  if (e instanceof AuthError)
    return NextResponse.json({ message: e.message }, { status: e.status });
  throw e;
}

// 내 정보 조회
export async function GET() {
  let me;
  try {
    me = await requireUser();
  } catch (e) {
    return handleAuth(e);
  }
  const member = await prisma.member.findUnique({
    where: { id: me.memberId },
    select: {
      id: true,
      name: true,
      job: true,
      role: true,
      attack: true,
      defense: true,
      accuracy: true,
      legendSkill: true,
      primal: true,
      myth1: true,
      myth2: true,
      myth3: true,
      skill1: true,
      skill2: true,
      pvpKills: true,
      itemCollection: true,
      bossKills: true,
      guildId: true,
      equipImage: true,
      heavenImage: true,
    },
  });
  return NextResponse.json({ member });
}

const schema = z.object({
  name: z.string().trim().min(1, "캐릭터 이름을 입력하세요.").max(30).optional(),
  job: z.string().trim().max(50).nullable().optional(),
  attack: z.number().int().min(0).optional(),
  defense: z.number().int().min(0).optional(),
  accuracy: z.number().int().min(0).optional(),
  legendSkill: z.boolean().optional(),
  primal: z.string().trim().max(20).optional(),
  myth1: z.string().trim().max(20).optional(),
  myth2: z.string().trim().max(20).optional(),
  myth3: z.string().trim().max(20).optional(),
  skill1: z.boolean().optional(),
  skill2: z.boolean().optional(),
  pvpKills: z.number().int().min(0).optional(),
  itemCollection: z.number().min(0).max(100).optional(),
  bossKills: z.record(z.string(), z.boolean()).optional(),
  // 이미지(data URL) 또는 null(삭제). 과도한 용량 방지 위해 상한 설정.
  equipImage: z.string().max(3_000_000).nullable().optional(),
  heavenImage: z.string().max(3_000_000).nullable().optional(),
  currentPassword: z.string().optional(),
  newPassword: z.string().min(4, "새 비밀번호는 4자 이상이어야 합니다.").max(200).optional(),
});

// 내 정보 수정
export async function PATCH(req: NextRequest) {
  let me;
  try {
    me = await requireUser();
  } catch (e) {
    return handleAuth(e);
  }

  const body = await req.json().catch(() => null);
  const parsed = schema.safeParse(body);
  if (!parsed.success) {
    return NextResponse.json(
      { message: parsed.error.issues[0]?.message ?? "입력값을 확인하세요." },
      { status: 400 }
    );
  }
  const d = parsed.data;

  const member = await prisma.member.findUnique({ where: { id: me.memberId } });
  if (!member) {
    return NextResponse.json({ message: "사용자를 찾을 수 없습니다." }, { status: 404 });
  }

  const data: Record<string, unknown> = {};
  // 캐릭터 이름(로그인 ID) 변경 — 중복 확인
  if (d.name !== undefined && d.name !== member.name) {
    const dup = await prisma.member.findFirst({
      where: { name: d.name, id: { not: me.memberId } },
      select: { id: true },
    });
    if (dup) {
      return NextResponse.json(
        { message: "이미 사용 중인 캐릭터 이름입니다." },
        { status: 409 }
      );
    }
    data.name = d.name;
  }
  if (d.job !== undefined) data.job = d.job;
  if (d.attack !== undefined) data.attack = d.attack;
  if (d.defense !== undefined) data.defense = d.defense;
  if (d.accuracy !== undefined) data.accuracy = d.accuracy;
  if (d.legendSkill !== undefined) data.legendSkill = d.legendSkill;
  if (d.primal !== undefined) data.primal = d.primal;
  if (d.myth1 !== undefined) data.myth1 = d.myth1;
  if (d.myth2 !== undefined) data.myth2 = d.myth2;
  if (d.myth3 !== undefined) data.myth3 = d.myth3;
  if (d.skill1 !== undefined) data.skill1 = d.skill1;
  if (d.skill2 !== undefined) data.skill2 = d.skill2;
  if (d.pvpKills !== undefined) data.pvpKills = d.pvpKills;
  if (d.itemCollection !== undefined) data.itemCollection = d.itemCollection;
  if (d.bossKills !== undefined) data.bossKills = JSON.stringify(d.bossKills);
  if (d.equipImage !== undefined) data.equipImage = d.equipImage;
  if (d.heavenImage !== undefined) data.heavenImage = d.heavenImage;

  // 비밀번호 변경 시 현재 비밀번호 확인
  if (d.newPassword) {
    const ok =
      d.currentPassword !== undefined &&
      (await verifyPassword(d.currentPassword, member.passwordHash));
    if (!ok) {
      return NextResponse.json(
        { message: "현재 비밀번호가 올바르지 않습니다." },
        { status: 400 }
      );
    }
    data.passwordHash = await hashPassword(d.newPassword);
  }

  const saved = await saveWithPreviews(me.memberId, d, tx =>
    tx.member.update({ where: { id: me.memberId }, data, select: { id: true } }));
  if (!saved) return NextResponse.json({ message: "이미지를 확인해 주세요." }, { status: 400 });
  // 이름이 바뀌면 세션의 이름 스냅샷도 갱신(헤더/표시 즉시 반영)
  if (typeof data.name === "string") {
    const session = await getSession();
    session.name = data.name;
    await session.save();
  }
  const diff = memberDiff(member as unknown as Record<string, unknown>, data);
  const pw = d.newPassword ? "비밀번호 변경" : "";
  await logActivity({
    actorId: me.memberId,
    actorName: me.name,
    action: "내 정보 수정",
    detail: [diff, pw].filter(Boolean).join(", ") || "변경 없음",
    targetMemberId: me.memberId,
  });
  return NextResponse.json({ message: "ok" });
}
