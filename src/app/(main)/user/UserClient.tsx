"use client";

import { useEffect, useState } from "react";
import { useRouter } from "next/navigation";

const JOBS = [
  "엘리멘탈리스트",
  "디바인캐스터",
  "데스브링어",
  "건슬링어",
  "워로드",
  "뱅가드",
  "나이트레인저",
  "디스트로이어",
  "어쌔신",
  "버서커",
];
const JOB_SHORT: Record<string, string> = {
  엘리멘탈리스트: "엘리",
  디바인캐스터: "디바인",
  데스브링어: "데브",
  건슬링어: "건슬",
  워로드: "워로드",
  뱅가드: "뱅가드",
  나이트레인저: "나레",
  디스트로이어: "디트",
  어쌔신: "어쌔신",
  버서커: "버서커",
};

interface Profile {
  name: string;
  job: string;
  attack: number;
  defense: number;
  accuracy: number;
  legendSkill: boolean;
  primal: string;
  myth1: string;
  myth2: string;
  myth3: string;
  skill1: boolean;
  skill2: boolean;
  pvpKills: number;
  itemCollection: number;
  bossKills: Record<string, boolean>;
  equipImage: string | null;
  heavenImage: string | null;
}

type ImgKind = "equipImage" | "heavenImage";

export default function UserClient({
  profile,
  images,
  bosses,
  targetMemberId,
  canEditName = false,
  canDelete = false,
}: {
  profile: Profile;
  images?: { equip?: Promise<string | null>; heaven?: Promise<string | null> };
  bosses: { id: number; name: string }[];
  // 지정 시: 관리자/운영진이 해당 길드원 정보를 수정하는 모드
  targetMemberId?: number;
  // 관리자만 캐릭터명(로그인 ID) 변경 가능
  canEditName?: boolean;
  // 관리자만 길드원 삭제 가능
  canDelete?: boolean;
}) {
  const router = useRouter();
  const isManagerEdit = targetMemberId != null;
  const [form, setForm] = useState<Profile>(profile);
  const [newPassword, setNewPassword] = useState("");
  const [currentPassword, setCurrentPassword] = useState("");
  const [busy, setBusy] = useState(false);
  const [msg, setMsg] = useState<string | null>(null);
  const [err, setErr] = useState<string | null>(null);
  const [imgBusy, setImgBusy] = useState<ImgKind | null>(null);
  const [imageEdits, setImageEdits] = useState<Partial<Record<ImgKind, string | null>>>({});
  const [savedImages, setSavedImages] = useState<Partial<Record<ImgKind, string | null>>>({});

  function set<K extends keyof Profile>(k: K, v: Profile[K]) {
    if (k === "equipImage" || k === "heavenImage") {
      setImageEdits(prev => ({ ...prev, [k]: v }));
    }
    setForm((f) => ({ ...f, [k]: v }));
  }

  // 이미지 선택 → 리사이즈/압축 후 data URL 저장
  async function handleImage(kind: ImgKind, file: File) {
    setImgBusy(kind);
    setErr(null);
    try {
      const dataUrl = await resizeToDataUrl(file, 1600, 0.78);
      set(kind, dataUrl);
    } catch {
      setErr("이미지를 불러오지 못했습니다. 다른 이미지를 시도하세요.");
    } finally {
      setImgBusy(null);
    }
  }

  function toggleBoss(id: number) {
    setForm((f) => ({
      ...f,
      bossKills: { ...f.bossKills, [id]: !f.bossKills[id] },
    }));
  }

  async function remove() {
    if (!isManagerEdit) return;
    if (!confirm(`${form.name} 길드원을 삭제할까요? 되돌릴 수 없습니다.`)) return;
    setBusy(true);
    setErr(null);
    try {
      const res = await fetch(`/api/members/${targetMemberId}`, { method: "DELETE" });
      const d = await res.json().catch(() => ({}));
      if (!res.ok) throw new Error(d.message ?? "삭제 실패");
      router.push("/users");
      router.refresh();
    } catch (e) {
      setErr(e instanceof Error ? e.message : "삭제 중 오류");
      setBusy(false);
    }
  }

  async function save() {
    setBusy(true);
    setErr(null);
    setMsg(null);
    try {
      const payload: Record<string, unknown> = {
        ...(canEditName ? { name: form.name.trim() } : {}),
        job: form.job || null,
        attack: form.attack,
        defense: form.defense,
        accuracy: form.accuracy,
        primal: form.primal,
        myth1: form.myth1,
        myth2: form.myth2,
        myth3: form.myth3,
        skill1: form.skill1,
        skill2: form.skill2,
        pvpKills: form.pvpKills,
        itemCollection: form.itemCollection,
        bossKills: form.bossKills,
        // 기존 사진은 전송하지 않는다. 명시적 삭제만 null로 보낸다.
        ...Object.fromEntries(Object.entries(imageEdits).filter(([key, value]) =>
          savedImages[key as ImgKind] !== value)),
      };
      // 본인 모드일 때만 비밀번호 변경 지원
      if (!isManagerEdit && newPassword) {
        payload.newPassword = newPassword;
        payload.currentPassword = currentPassword;
      }
      const endpoint = isManagerEdit
        ? `/api/members/${targetMemberId}`
        : "/api/me";
      const res = await fetch(endpoint, {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(payload),
      });
      const d = await res.json();
      if (!res.ok) throw new Error(d.message ?? "저장 실패");
      setNewPassword("");
      setSavedImages(imageEdits);
      setCurrentPassword("");
      setMsg("저장되었습니다.");
      router.refresh();
    } catch (e) {
      setErr(e instanceof Error ? e.message : "오류");
    } finally {
      setBusy(false);
    }
  }

  const total = form.attack + form.defense + form.accuracy;

  return (
    <section className="max-w-2xl">
      <div className="mb-4 flex items-center gap-2">
        {isManagerEdit && (
          <a
            href="/users"
            className="rounded border border-neutral-300 bg-neutral-50 px-2.5 py-1 text-sm text-neutral-600 hover:bg-neutral-100"
          >
            ← 목록
          </a>
        )}
        <h2 className="text-base font-bold">
          {isManagerEdit ? `${form.name} 정보 변경` : "내 정보 변경"}
        </h2>
      </div>

      <div className="grid gap-4 rounded-2xl border border-neutral-200 bg-white p-5">
        <Field label={canEditName ? "캐릭터 이름 (로그인 ID)" : "캐릭터 이름"}>
          <input
            value={form.name}
            disabled={!canEditName}
            onChange={(e) => canEditName && set("name", e.target.value)}
            className={
              canEditName
                ? input
                : "w-full rounded border border-neutral-200 bg-neutral-50 px-3 py-2 text-sm text-neutral-500"
            }
          />
          {canEditName && (
            <span className="text-[11px] text-amber-600">
              캐릭터명은 로그인 ID입니다. 변경하면 다음 로그인부터 새 이름을 사용해야 합니다.
            </span>
          )}
        </Field>

        {!isManagerEdit && (
          <div className="grid grid-cols-2 gap-3">
            <Field label="현재 비밀번호 (변경 시)">
              <input
                type="password"
                value={currentPassword}
                onChange={(e) => setCurrentPassword(e.target.value)}
                placeholder="변경할 때만 입력"
                className={input}
              />
            </Field>
            <Field label="변경할 비밀번호">
              <input
                type="password"
                value={newPassword}
                onChange={(e) => setNewPassword(e.target.value)}
                placeholder="비워두면 변경 안 함"
                className={input}
              />
            </Field>
          </div>
        )}
        {isManagerEdit && (
          <p className="rounded bg-neutral-50 px-3 py-2 text-xs text-neutral-500">
            비밀번호는 길드원 목록의 <b>비번초기화</b>로 처리하세요.
          </p>
        )}

        {/* 이미지 첨부 (장비 / 헤븐스톤) */}
        <div>
          <p className="mb-2 text-xs font-semibold text-neutral-500">이미지 첨부</p>
          <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
            <ImageSlot
              label="첨부파일1 · 장비 이미지"
              value={form.equipImage}
              source={"equipImage" in imageEdits ? undefined : images?.equip}
              busy={imgBusy === "equipImage"}
              onPick={(f) => handleImage("equipImage", f)}
              onRemove={() => set("equipImage", null)}
            />
            <ImageSlot
              label="첨부파일2 · 헤븐스톤 이미지"
              value={form.heavenImage}
              source={"heavenImage" in imageEdits ? undefined : images?.heaven}
              busy={imgBusy === "heavenImage"}
              onPick={(f) => handleImage("heavenImage", f)}
              onRemove={() => set("heavenImage", null)}
            />
          </div>
        </div>

        <div className="grid grid-cols-2 gap-3 sm:grid-cols-4">
          <Field label="직업">
            <select
              value={form.job}
              onChange={(e) => set("job", e.target.value)}
              className={input}
            >
              <option value="">미지정</option>
              {!JOBS.includes(form.job) && form.job && (
                <option value={form.job}>{JOB_SHORT[form.job] ?? form.job}</option>
              )}
              {JOBS.map((j) => (
                <option key={j} value={j}>
                  {JOB_SHORT[j] ?? j}
                </option>
              ))}
            </select>
          </Field>
          <NumField label="공격력" value={form.attack} onChange={(v) => set("attack", v)} />
          <NumField label="방어" value={form.defense} onChange={(v) => set("defense", v)} />
          <NumField label="명중" value={form.accuracy} onChange={(v) => set("accuracy", v)} />
        </div>

        <div>
          <p className="mb-2 text-xs font-semibold text-neutral-500">스킬 (전스)</p>
          <div className="flex gap-2">
            <OXField label="1전스" on={form.skill1} onToggle={() => set("skill1", !form.skill1)} />
            <OXField label="2전스" on={form.skill2} onToggle={() => set("skill2", !form.skill2)} />
          </div>
        </div>

        <div className="grid grid-cols-2 gap-3 sm:grid-cols-5">
          <Field label="태초성의">
            <input
              value={form.primal}
              onFocus={(e) => e.target.select()}
              onChange={(e) => set("primal", e.target.value)}
              placeholder="예: 4(4)"
              className={input}
            />
          </Field>
          <Field label="신화성의(각성)">
            <input
              value={form.myth1}
              onFocus={(e) => e.target.select()}
              onChange={(e) => set("myth1", e.target.value)}
              placeholder="예: 4(4)"
              className={input}
            />
          </Field>
          <Field label="신화사역마(각성)">
            <input
              value={form.myth2}
              onFocus={(e) => e.target.select()}
              onChange={(e) => set("myth2", e.target.value)}
              placeholder="예: 3(3)"
              className={input}
            />
          </Field>
          <Field label="신화공명(각성)">
            <input
              value={form.myth3}
              onFocus={(e) => e.target.select()}
              onChange={(e) => set("myth3", e.target.value)}
              placeholder="예: 2(2)"
              className={input}
            />
          </Field>
          <NumField label="쟁탈전 킬수" value={form.pvpKills} onChange={(v) => set("pvpKills", v)} />
          <Field label="템컬렉(%)">
            <input
              type="number"
              min={0}
              max={100}
              step={0.01}
              value={form.itemCollection}
              onFocus={(e) => e.target.select()}
              onChange={(e) => set("itemCollection", Number(e.target.value))}
              className={input}
            />
          </Field>
          <Field label="3대 총합">
            <div className="rounded border border-neutral-100 bg-neutral-50 px-3 py-2 text-sm font-semibold">
              {total.toLocaleString()}
            </div>
          </Field>
        </div>

        {/* 명예의전당 - 보스 */}
        <div>
          <p className="mb-2 text-xs font-semibold text-neutral-500">
            명예의전당 - 보스몬스터 (처치 토글)
          </p>
          {bosses.length === 0 ? (
            <p className="text-sm text-neutral-400">
              등록된 보스가 없습니다. (설정 → 보스에서 추가)
            </p>
          ) : (
            <div className="grid grid-cols-2 gap-2 sm:grid-cols-3">
              {bosses.map((b) => {
                const on = !!form.bossKills[b.id];
                return (
                  <button
                    key={b.id}
                    type="button"
                    onClick={() => toggleBoss(b.id)}
                    className={[
                      "rounded px-3 py-2 text-sm transition",
                      on
                        ? "bg-emerald-100 text-emerald-700 ring-1 ring-emerald-300"
                        : "bg-neutral-100 text-neutral-500 hover:bg-neutral-200",
                    ].join(" ")}
                  >
                    {on ? "✓ " : ""}
                    {b.name}
                  </button>
                );
              })}
            </div>
          )}
        </div>

        {msg && <p className="text-sm text-emerald-600">{msg}</p>}
        {err && <p className="text-sm text-red-500">{err}</p>}

        <div className="flex items-center justify-end gap-2">
          {isManagerEdit && canDelete && (
            <button
              onClick={remove}
              disabled={busy}
              className="rounded border border-red-200 bg-red-50 px-4 py-2 text-sm font-medium text-red-600 hover:bg-red-100 disabled:opacity-50"
            >
              길드원 삭제
            </button>
          )}
          <button
            onClick={save}
            disabled={busy}
            className="rounded-lg bg-sky-600 px-6 py-2 text-sm font-medium text-white hover:bg-sky-700 disabled:opacity-50"
          >
            {busy ? "저장 중..." : "저장"}
          </button>
        </div>
      </div>
    </section>
  );
}

function Field({
  label,
  children,
}: {
  label: string;
  children: React.ReactNode;
}) {
  return (
    <label className="grid gap-1 text-xs text-neutral-500">
      <span>{label}</span>
      {children}
    </label>
  );
}

function NumField({
  label,
  value,
  onChange,
}: {
  label: string;
  value: number;
  onChange: (v: number) => void;
}) {
  return (
    <Field label={label}>
      <input
        type="number"
        min={0}
        value={value}
        onFocus={(e) => e.target.select()}
        onChange={(e) => onChange(Number(e.target.value))}
        className={input}
      />
    </Field>
  );
}

function OXField({
  label,
  on,
  onToggle,
}: {
  label: string;
  on: boolean;
  onToggle: () => void;
}) {
  return (
    <button
      type="button"
      onClick={onToggle}
      className={[
        "flex items-center gap-2 rounded border px-3 py-2 text-sm transition",
        on
          ? "border-emerald-300 bg-emerald-50 text-emerald-700"
          : "border-neutral-300 bg-white text-neutral-500 hover:bg-neutral-50",
      ].join(" ")}
    >
      <span className="font-medium">{label}</span>
      <span className="text-base font-bold">{on ? "O" : "X"}</span>
    </button>
  );
}

const input =
  "w-full rounded border border-neutral-300 px-3 py-2 text-sm focus:border-sky-400 focus:outline-none";

// 이미지 첨부 슬롯 (미리보기 + 교체/삭제)
function ImageSlot({
  label,
  value,
  source,
  busy,
  onPick,
  onRemove,
}: {
  label: string;
  value: string | null;
  source?: Promise<string | null>;
  busy: boolean;
  onPick: (file: File) => void;
  onRemove: () => void;
}) {
  const [loaded, setLoaded] = useState<{ source: Promise<string | null>; data: string | null }>();
  useEffect(() => {
    if (!source) return;
    let active = true;
    source.then(data => { if (active) setLoaded({ source, data }); },
      () => { if (active) setLoaded({ source, data: null }); });
    return () => { active = false; };
  }, [source]);
  const preview = source ? (loaded?.source === source ? loaded.data : undefined) : value;
  return (
    <div className="rounded-2xl border border-neutral-200 bg-white p-3">
      <p className="mb-2 text-xs font-medium text-neutral-600">{label}</p>
      {source && !preview ? (
        <p className="grid h-64 place-items-center text-sm" role="status">
          {preview === undefined ? "이미지 불러오는 중…" : "이미지를 불러오지 못했습니다. 새로고침해 주세요."}
        </p>
      ) : preview ? (
        <div className="group relative">
          {/* eslint-disable-next-line @next/next/no-img-element */}
          <img
            src={preview}
            alt={label}
            className="max-h-[32rem] w-full rounded border border-neutral-100 object-contain"
          />
          <div className="mt-2 flex gap-2">
            <label className="flex-1 cursor-pointer rounded border border-neutral-300 bg-neutral-50 px-3 py-1.5 text-center text-xs text-neutral-700 hover:bg-neutral-100">
              {busy ? "처리 중..." : "이미지 교체"}
              <input
                type="file"
                accept="image/*"
                className="hidden"
                disabled={busy}
                onChange={(e) => {
                  const f = e.target.files?.[0];
                  if (f) onPick(f);
                  e.target.value = "";
                }}
              />
            </label>
            <button
              type="button"
              onClick={onRemove}
              disabled={busy}
              className="rounded border border-red-200 bg-red-50 px-3 py-1.5 text-xs text-red-600 hover:bg-red-100"
            >
              삭제
            </button>
          </div>
        </div>
      ) : (
        <label className="flex h-64 cursor-pointer flex-col items-center justify-center rounded border-2 border-dashed border-neutral-300 text-sm text-neutral-400 hover:border-sky-300 hover:text-sky-500">
          {busy ? "처리 중..." : "+ 이미지 선택"}
          <span className="mt-1 text-xs text-neutral-300">클릭하여 첨부</span>
          <input
            type="file"
            accept="image/*"
            className="hidden"
            disabled={busy}
            onChange={(e) => {
              const f = e.target.files?.[0];
              if (f) onPick(f);
              e.target.value = "";
            }}
          />
        </label>
      )}
    </div>
  );
}

// 이미지를 최대 변 maxDim 이하로 리사이즈 후 WebP data URL 로 변환
function resizeToDataUrl(
  file: File,
  maxDim: number,
  quality: number
): Promise<string> {
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = () => {
      const img = new Image();
      img.onload = () => {
        let { width, height } = img;
        if (width > maxDim || height > maxDim) {
          const scale = maxDim / Math.max(width, height);
          width = Math.round(width * scale);
          height = Math.round(height * scale);
        }
        const canvas = document.createElement("canvas");
        canvas.width = width;
        canvas.height = height;
        const ctx = canvas.getContext("2d");
        if (!ctx) return reject(new Error("canvas unavailable"));
        ctx.drawImage(img, 0, 0, width, height);
        // WebP 우선 저장, 미지원 브라우저는 JPEG로 폴백
        const webp = canvas.toDataURL("image/webp", quality);
        resolve(
          webp.startsWith("data:image/webp")
            ? webp
            : canvas.toDataURL("image/jpeg", quality)
        );
      };
      img.onerror = reject;
      img.src = reader.result as string;
    };
    reader.onerror = reject;
    reader.readAsDataURL(file);
  });
}
