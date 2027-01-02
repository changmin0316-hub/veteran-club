import { useState } from "react";
import { RoleName, type useStaff } from "../RoleNames";
import type { Props, Slot } from "./AttendanceHub";

const byName = new Intl.Collator("ko", { numeric: true });
const limit = 5;

function Names({ label, ids, names }: {label:string; ids:number[]; names:Map<number,string>}) {
  const [expanded, setExpanded] = useState(false);
  const nickname = (id:number) => names.get(id) ?? "이전 길드원";
  const sorted = [...ids].sort((a,b) => byName.compare(nickname(a),nickname(b)));
  return (
    <section aria-label={label}>
      <h4>{label} <b>{ids.length}명</b></h4>
      {ids.length ? (
        <ul>
          {(expanded ? sorted : sorted.slice(0,limit)).map(id =>
            <li key={id}><RoleName id={id}>{nickname(id)}</RoleName></li>
          )}
        </ul>
      ) : <span>해당 없음</span>}
      {ids.length > limit && (
        <button type="button" aria-expanded={expanded}
          aria-label={label + (expanded ? " 접기" : " 더보기")}
          onClick={() => setExpanded(!expanded)}>
          {expanded ? "접기" : (ids.length-limit)+"명 더보기"}
        </button>
      )}
    </section>
  );
}

type ComparisonProps = {
  slots: Slot[];
  members: Props["members"];
  staff: ReturnType<typeof useStaff>;
  enterStatus: string;
  exitStatus: string;
};

export default function ShiftComparison({slots,members,staff,enterStatus,exitStatus}:ComparisonProps) {
  // A missing session is different from a registered session with zero attendees.
  const roster = (time:string) => {
    const recorded = slots.filter(s => s.time === time && s.sessionId);
    return recorded.length ? new Set(recorded.flatMap(s => s.members).filter(staff.show)) : null;
  };
  const entered = roster("출근"), exited = roster("퇴근");
  const ready = entered !== null && exited !== null;
  const onlyIn = ready ? [...entered].filter(id => !exited.has(id)) : [];
  const onlyOut = ready ? [...exited].filter(id => !entered.has(id)) : [];
  const single = onlyIn.length + onlyOut.length;
  const names = new Map(members.map(m => [m.id,m.name]));
  const missing = entered ? "퇴근" : "출근";
  const pending = (entered ? exitStatus : enterStatus) === "확인 필요" ? "확인 필요" : "등록 대기";
  return (
    <div className="ac-compare">
      {staff.only && <small>운영진 기준</small>}
      <dl>
        <div><dt>출근</dt><dd>{entered ? entered.size+"명" : enterStatus}</dd></div>
        <div><dt>퇴근</dt><dd>{exited ? exited.size+"명" : exitStatus}</dd></div>
        {ready && <>
          <div><dt>모두 참석</dt><dd>{entered.size-onlyIn.length}명</dd></div>
          <div><dt>한 번만 참석</dt><dd>{single}명</dd></div>
        </>}
      </dl>
      {!ready ? <p>{missing} {pending}</p> : single > 0 ? (
        <div className="ac-only">
          <Names label="출근만" ids={onlyIn} names={names}/>
          <Names label="퇴근만" ids={onlyOut} names={names}/>
        </div>
      ) : <p>{entered.size ? "출근·퇴근 명단 일치" : "해당 인원 없음"}</p>}
    </div>
  );
}
