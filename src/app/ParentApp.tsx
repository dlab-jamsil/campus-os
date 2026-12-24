import { useEffect, useRef, useState, useSyncExternalStore } from "react";
import { NavLink, Navigate, useLocation } from "react-router-dom";
import { CalendarDays, FileText, Home, LogOut, Route, Shapes } from "lucide-react";
import { parentCampusContact, parentTabs } from "../entities/parent/config";
import type { ParentSessionService } from "../entities/parent/api/parent-session-service";
import type { ParentMakeup } from "../entities/parent/models";
import { ParentEntryPage } from "../pages/parent/ParentEntryPage";
import { ParentHomePage } from "../pages/parent/ParentHomePage";
import { ParentReportsPage } from "../pages/parent/ParentReportsPage";
import { ParentCurriculumPage } from "../pages/parent/ParentCurriculumPage";
import { ParentWorksPage } from "../pages/parent/ParentWorksPage";
import { ParentSchedulePage } from "../pages/parent/ParentSchedulePage";
import { ParentMakeupPickPage } from "../pages/parent/ParentMakeupPickPage";
import { useParentMakeupSelection } from "./state/useParentMakeupSelection";
import { ParentContact } from "../features/parent/ParentContact";
import { ParentQueryState } from "../features/parent/ParentQueryState";
import { useParentPortalData } from "./state/useParentPortalData";
import { SkipToContent } from "../shared/ui/SkipToContent";
import styles from "./ParentApp.module.css";
import { BrandMark } from "../shared/ui/BrandMark";
const icons = [Home, FileText, Route, Shapes, CalendarDays];
export function ParentApp({ service }: { service: ParentSessionService }) {
  const state = useSyncExternalStore(service.subscribe, service.getSnapshot);
  const [endingNotice, setEndingNotice] = useState("");
  useEffect(() => { void service.autoEnter().catch(() => { /* Fall back to code entry. */ }); }, [service]);
  const close = async () => {
    setEndingNotice("이 기기에서 학습 기록을 닫았습니다. 접속을 종료하고 있어요.");
    try { await service.logout(); setEndingNotice("학습 기록 확인을 마쳤습니다."); }
    catch { setEndingNotice("이 기기의 학습 기록은 닫았습니다. 연결이 끊겨 로그아웃 여부를 확인하지 못했어요. 일정 시간이 지나면 자동으로 로그아웃됩니다."); }
  };
  return state.phase === "active" ? <VerifiedParent key={state.generation} service={service} onClose={() => void close()} /> : <ParentEntryPage onCommon={service.useCommonEntry} hasLink={state.hasLink} expired={state.phase === "expired"} ended={state.phase === "ended"} endingNotice={endingNotice} onResend={service.resend} onDevice={service.enterDevice} onRemove={service.forgetIndividual} onVerify={service.verify} onForget={service.forget} />;
}
function VerifiedParent({ service, onClose }: { service: ParentSessionService; onClose: () => void }) {
  const [guidanceScope, setGuidanceScope] = useState<string | null>(null);
  useEffect(() => { let active = true; void service.guidanceScope().then(scope => { if (active) setGuidanceScope(scope); }); return () => { active = false; }; }, [service]);
  const location = useLocation(), heading = useRef<HTMLHeadingElement>(null);
  const makeupId = /^\/parent\/makeup\/([1-9]\d*)$/.exec(location.pathname)?.[1] ?? null;
  const tab = parentTabs.find(item => item.path === location.pathname);
  const route = tab?.path.split("/")[2] ?? "home";
  const data = useParentPortalData(service, route);
  const summary = data.summary.data;
  useEffect(() => { if (summary) service.saveName(summary.studentName); }, [service, summary]);
  useEffect(() => { heading.current?.focus({ preventScroll: true }); window.scrollTo(0, 0); }, [location.pathname]);
  if (!tab && !makeupId) return <Navigate to="/parent/home" replace />;
  return <div className={styles.shell}><SkipToContent target="parent-content" />
    <header className={styles.header}><div><BrandMark className={styles.logo} decorative /><span>{summary?.campusName || parentCampusContact.name}</span>{summary && <strong title={summary.studentName}>{summary.studentName}</strong>}</div><button type="button" onClick={onClose}><LogOut size={18} aria-hidden="true" />나가기</button></header>
    <div className={styles.title}><h1 ref={heading} tabIndex={-1}>{makeupId ? "보강 시간 선택" : tab?.label}</h1></div>
    <main id="parent-content" className={`${styles.main} ${route === "curriculum" ? styles.boardMain : ""}`} tabIndex={-1}>
      <ParentQueryState query={data.summary} label="학습 요약을" />
      {route === "curriculum" && <ParentCurriculumPage query={data.curriculum} />}
      {makeupId ? <ParentMakeupSelection key={makeupId} service={service} id={makeupId} absence={data.makeups.data?.items.find(item => item.id === makeupId)} onSelected={() => { data.summary.retry(); data.makeups.retry(); data.schedule.retry(); }} /> : summary && <>{route === "home" && <ParentHomePage guidanceScope={guidanceScope} summary={summary} curriculum={data.curriculum} attendance={data.attendance} makeups={data.makeups} />}{route === "reports" && <ParentReportsPage reports={data.reports} plans={data.plans} latest={summary.latestReport} timezone={summary.timezone} openList={!!(location.state as { openList?: boolean } | null)?.openList} studentName={summary.studentName} campusName={summary.campusName || parentCampusContact.name} />}{route === "works" && <ParentWorksPage query={data.works} timezone={summary.timezone} />}{route === "schedule" && <ParentSchedulePage schedule={data.schedule} makeups={data.makeups} timezone={summary.timezone} />}</>}
      {!makeupId && <footer className={styles.footer}><ParentContact /></footer>}
    </main>
    <nav className={styles.tabs} aria-label="학부모 메뉴">{parentTabs.map((item, index) => { const Icon = icons[index]; return <NavLink to={item.path} key={item.path}><Icon size={20} aria-hidden="true" /><span>{item.label}</span></NavLink>; })}</nav>
  </div>;
}

function ParentMakeupSelection({ service, id, absence, onSelected }: { absence?: ParentMakeup; service: ParentSessionService; id: string; onSelected: () => void }) {
  const selection = useParentMakeupSelection(service, id, onSelected);
  return <ParentMakeupPickPage absence={absence} {...selection} />;
}
