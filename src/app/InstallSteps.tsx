import { useState } from "react";

const ios = [
  ["Safari에서 공유 버튼을 찾으세요", "아이폰은 아래쪽, 아이패드는 위쪽을 보세요. 안 보이면 더보기(…)를 누르세요."],
  ["‘홈 화면에 추가’를 누르세요", "목록에 없으면 ‘더 보기’를 눌러 찾아보세요."],
  ["오른쪽 위 ‘추가’를 누르세요", "‘웹 앱으로 열기’가 있다면 켜 주세요."],
  ["홈 화면에서 아이콘을 누르세요", "베테랑 아이콘이 보이면 설치가 끝났습니다."],
];
const android = [
  ["Chrome의 점 세 개를 누르세요", "화면 오른쪽 위에 있어요."],
  ["‘홈 화면에 추가’를 누르세요", "‘앱 설치’가 보이면 바로 눌러도 됩니다."],
  ["‘설치’를 눌러 확인하세요", "설치가 없으면 ‘바로가기 만들기’를 선택하세요."],
  ios[3],
];

function Picture({ step, apple, tablet }: { step: number; apple: boolean; tablet: boolean }) {
  const toolbarY = apple && !tablet ? 89 : 31;
  const target = step===0 ? [251, toolbarY] : step===1 ? [222,80] :
    step===2 ? (apple ? [247,28] : [234,88]) : [174,50];
  return <svg viewBox="0 0 312 122" className="vc-picture" aria-hidden="true">
    <rect width="312" height="122" rx="15" fill="#263451"/>
    <rect x="18" y="8" width="276" height="106" rx="13" fill="#f2f5fa"/>
    {step===0 && <>
      <rect x="30" y={toolbarY-16} width="187" height="32" rx="12" fill="#dee5ef"/>
      <text x="46" y={toolbarY+5}>{apple ? "Safari" : "Chrome"}　·　베테랑 클럽</text>
      <rect x="230" y={toolbarY-19} width="43" height="38" rx="10" fill="#fff1c7" stroke="#cf8312" strokeWidth="2"/>
      {apple ? <path d="M245 0h-4v12h20V0h-4 M251 6v-17m-6 6 6-6 6 6" transform={'translate(0 '+toolbarY+')'} fill="none" stroke="#1262c1" strokeWidth="2.6" strokeLinejoin="round"/> :
        [23,31,39].map(y=><circle key={y} cx="251" cy={y} r="2.6" fill="#132340"/>)}
      <image href="/vc-192.png" x="36" y={toolbarY===89?21:65} width="34" height="34"/>
      <text x="80" y={toolbarY===89?44:87}>VETERAN CLUB</text>
    </>}
    {step===1 && <>
      <text x="45" y="40">{apple?"공유":"Chrome 메뉴"}</text>
      <rect x="35" y="60" width="241" height="40" rx="9" fill="#fff1c7" stroke="#cf8312" strokeWidth="2"/>
      <text x="49" y="85">홈 화면에 추가</text>
      <path d="M210 69h22v22h-22z M221 73v14 M214 80h14" stroke="#17345a" strokeWidth="2" fill="none"/>
    </>}
    {step===2 && <>
      <text x="34" y="33">{apple?"홈 화면에 추가":"앱을 설치할까요?"}</text>
      <image href="/vc-192.png" x="36" y="47" width="33" height="33"/>
      <text x="80" y="68">베테랑 클럽</text>
      <rect x={target[0]-28} y={target[1]-16} width="56" height="32" rx="14" fill="#145dd2"/>
      <text x={target[0]} y={target[1]+5} textAnchor="middle" style={{fill:"white"}}>{apple?"추가":"설치"}</text>
      {apple && <><text x="36" y="101">웹 앱으로 열기</text><rect x="228" y="84" width="38" height="21" rx="11" fill="#178252"/><circle cx="255" cy="94" r="8" fill="white"/></>}
    </>}
    {step===3 && <>
      <rect x="18" y="8" width="276" height="106" rx="13" fill="#40577a"/>
      {[46,217].map(x=><rect key={x} x={x} y="28" width="48" height="48" rx="12" fill="#ffffff35"/>)}
      <image href="/vc-192.png" x="129" y="24" width="54" height="54"/>
      <text x="156" y="99" textAnchor="middle" style={{fill:"white"}}>베테랑</text>
    </>}
    <g transform={'translate('+(step===3?120:target[0]-(step===2?35:26))+' '+target[1]+')'}>
      <path className="vc-pointer" d="M0 0 -17 -15v9h-23V6h23v9Z" fill="#ffbd32" stroke="#472700" strokeWidth="2.5" strokeLinejoin="round"/>
    </g>
  </svg>;
}

export default function InstallSteps({apple,tablet,close}:{apple:boolean;tablet:boolean;close:()=>void}) {
  const [step,setStep]=useState(0);
  const [pad,setPad]=useState(tablet);
  const steps=apple ? ios : android;
  return <section className="vc-walk">
    <div className="vc-walk-info">
      {apple && <div className="vc-devices">
        <button type="button" aria-pressed={!pad} onClick={()=>{setPad(false);setStep(0)}}>아이폰</button>
        <button type="button" aria-pressed={pad} onClick={()=>{setPad(true);setStep(0)}}>아이패드</button>
      </div>}
      <div aria-live="polite" aria-atomic="true">
        <small>설치 예시　{step+1} / 4</small>
        <h3>{steps[step][0]}</h3><p>{steps[step][1]}</p>
      </div>
    </div>
    <Picture step={step} apple={apple} tablet={pad}/>
    <div className="vc-walk-actions">
      <button type="button" disabled={!step} onClick={()=>setStep(step-1)}>이전</button>
      <button type="button" onClick={()=>step===3?close():setStep(step+1)}>{step===3?"안내 닫기":"다음"}</button>
    </div>
  </section>;
}
