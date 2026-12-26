"use client";

import { createContext, useContext, useEffect, useRef, useState, type ReactNode } from "react";
import InstallSteps from "./InstallSteps";
import { isIPad, deviceGuide, type Guide } from "./install-options";
import "./install.css";

type InstallEvent = Event & {
  prompt(): Promise<void>;
  userChoice: Promise<{ outcome: "accepted" | "dismissed" }>;
};

const Install = createContext<{ open: () => void; label: string } | null>(null);
const guides: Record<Guide, string> = { pc: "PC", android: "갤럭시", ios: "아이폰·패드" };


export function InstallButton() {
  const ctx = useContext(Install);
  if (!ctx) return null;
  return <button type="button" className="vc-install" onClick={ctx.open} aria-haspopup="dialog">
    <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8" aria-hidden="true">
      <path d="M12 3v12m-5-5 5 5 5-5M4 15v5h16v-5" strokeLinecap="round" strokeLinejoin="round"/>
    </svg>{ctx.label}
  </button>;
}

export function InstallProvider({ children }: { children: ReactNode }) {
  const dialog = useRef<HTMLDialogElement>(null);
  const pending = useRef<InstallEvent | null>(null);
  const [device, setDevice] = useState<Guide | null>(null);
  const [guide, setGuide] = useState<Guide>("pc");
  const [ready, setReady] = useState(false);
  const [installed, setInstalled] = useState(false);
  const [standalone, setStandalone] = useState(false);
  const [status, setStatus] = useState("");
  const [session,setSession] = useState(0);
  const [tablet,setTablet] = useState(false);

  useEffect(() => {
    const media = matchMedia("(display-mode: standalone), (display-mode: window-controls-overlay)");
    const update = () => setStandalone(media.matches || !!(navigator as Navigator & { standalone?: boolean }).standalone);
    const platform = deviceGuide(navigator.userAgent, navigator.maxTouchPoints);
    setDevice(platform);
    setTablet(isIPad(navigator.userAgent,navigator.maxTouchPoints));
    update();
    function capture(e: Event) {
      if (platform === "ios") return;
      e.preventDefault();
      pending.current = e as InstallEvent;
      setReady(true);
      setInstalled(false);
    }
    function done() {
      pending.current = null;
      setReady(false);
      setInstalled(true);
      dialog.current?.close();
    }
    media.addEventListener("change", update);
    window.addEventListener("beforeinstallprompt", capture);
    window.addEventListener("appinstalled", done);
    return () => {
      media.removeEventListener("change", update);
      window.removeEventListener("beforeinstallprompt", capture);
      window.removeEventListener("appinstalled", done);
    };
  }, []);

  async function install() {
    const event = pending.current;
    if (!event) return;
    pending.current = null;
    setReady(false);
    try {
      await event.prompt();
      if ((await event.userChoice).outcome === "accepted") {
        dialog.current?.close();
      } else if (dialog.current?.open) setStatus("설치를 취소했습니다.");
    } catch {
      showGuide();
      setStatus("설치 창을 열 수 없습니다. 아래 안내를 따라 주세요.");
    }
  }
  function showGuide() {
    setSession(n=>n+1);
    setGuide(device ?? "pc");
    setStatus("");
    if (!dialog.current?.open) dialog.current?.showModal();
    dialog.current?.scrollTo(0, 0);
  }
  function open() {
    if (device === "android" && pending.current) {
      void install();
      return;
    }
    showGuide();
  }
  const label = device === "android" ? "베테랑 클럽 설치하기" : device === "pc" ? "바탕화면 바로가기" : "설치 방법 보기";
  return <Install.Provider value={!device || installed || standalone ? null : { open, label }}>
    {children}
    <dialog className="vc-guide" ref={dialog} aria-labelledby="vc-install-title">
      <header>
        <span className="vc-install-icon" aria-hidden="true" />
        <h2 id="vc-install-title">베테랑 클럽 바로가기</h2>
        <button type="button" aria-label="설치 안내 닫기" onClick={() => dialog.current?.close()}>×</button>
      </header>
      <div className="vc-guide-content">
        <div className="vc-platforms" role="group" aria-label="설치 환경">
          {(Object.keys(guides) as Guide[]).map(key =>
            <button type="button" key={key} aria-pressed={guide===key}
              onClick={() => { setStatus(""); setGuide(key); dialog.current?.scrollTo(0,0); }}>{guides[key]}</button>)}
        </div>
        {ready && guide===device && <button type="button" className="vc-do" onClick={install}>베테랑 클럽 앱 설치</button>}
        {guide === "pc" && <>
          <h3 className="vc-pc-title">바탕화면으로 끌어 놓으세요</h3>
          <p>브라우저 창을 줄여 바탕화면이 보이게 한 뒤, 아래 링크를 마우스로 끌어 빈 곳에 놓으세요.</p>
          <a className="vc-drag-link" href="/" draggable="true" title="베테랑 클럽"
            aria-describedby="vc-drag-help"
            onClick={e => {
              e.preventDefault();
              setStatus("마우스 왼쪽 버튼을 계속 누른 채 바탕화면으로 옮겨 보세요.");
            }}>
            <span className="vc-install-icon" aria-hidden="true" />
            베테랑 클럽
            <svg width="24" height="24" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8" aria-hidden="true">
              <path d="M12 2v20M2 12h20M8 6l4-4 4 4M8 18l4 4 4-4M6 8l-4 4 4 4M18 8l4 4-4 4"/>
            </svg>
          </a>
          <p id="vc-drag-help">끌어 놓기가 안 되면 Chrome에서 아래 순서로 만드세요.</p>
        </>}
        <div role="status">{status}</div>
        {(guide==="ios" || guide==="android") && <InstallSteps key={guide+session} apple={guide==="ios"} tablet={tablet} close={()=>dialog.current?.close()}/>}
        {guide==="pc" && <ol><li>Chrome 오른쪽 위 ⋮ 메뉴에서 ‘캐스팅, 저장, 공유’ 또는 ‘전송, 저장 및 공유’를 선택하세요.</li><li>‘바로가기 만들기’를 누르고 이름을 확인한 뒤 ‘만들기’를 선택하세요.</li></ol>}
        <footer>최신 길드 정보를 보려면 인터넷 연결이 필요합니다.</footer>
      </div>
    </dialog>
  </Install.Provider>;
}
