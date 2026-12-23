import { BookOpenText, DoorOpen, FolderOpen, Images, LibraryBig, Maximize2, Medal, MoreHorizontal, PanelsTopLeft, PencilRuler } from "lucide-react";
import { IconButton } from "../../shared/ui/IconButton";
import type {StudioApi} from "../../entities/lesson/classroom-studio";
import { ClassroomStudioContext, ClassroomFontSettingsContext } from "./classroom-studio-context";
import {ClassroomTypography} from "./ClassroomTypography";
import {useEffect, useRef, useState, type ReactNode } from "react";
import { SkipToContent } from "../../shared/ui/SkipToContent";
import styles from "./ClassroomFrame.module.css";
import { brand } from "../../shared/config/brand";
import { BrandMark } from "../../shared/ui/BrandMark";

export type ClassroomArea = "classroom" | "activities" | "reader" | "projects" | "mine" | "gallery" | "badges";
const secondary = [["projects","프로젝트",PanelsTopLeft],["mine","내 작업",FolderOpen],["gallery","작품",Images],["badges","배지",Medal]] as const;

export function ClassroomFrame({ student, area, studio, canEdit, onArea, onLibrary, children }: {
  student: boolean; studio:StudioApi|null;canEdit:boolean;area: ClassroomArea; onArea: (area: ClassroomArea) => void; onLibrary: () => void; children: ReactNode;
}) {
  const [expanded, setExpanded] = useState(false);
  const more = useRef<HTMLDivElement>(null);
  const current = secondary.find(([key]) => area === key);
  const close = () => {
    setExpanded(false);
    more.current?.querySelector("button")?.focus();
  };
  useEffect(() => {
    if (!expanded) return;
    const dismiss = (event: PointerEvent) => {
      if (!more.current?.contains(event.target as Node)) setExpanded(false);
    };
    document.addEventListener("pointerdown", dismiss);
    return () => document.removeEventListener("pointerdown", dismiss);
  }, [expanded]);
  const [fontRequest,setFontRequest]=useState(0);
  const [full,setFull]=useState(Boolean(document.fullscreenElement));
  const [screenError,setScreenError]=useState("");
  useEffect(()=>{const update=()=>setFull(Boolean(document.fullscreenElement));document.addEventListener("fullscreenchange",update);return()=>document.removeEventListener("fullscreenchange",update);},[]);
  return <div className={styles.frame} data-classroom-frame>
    <SkipToContent target="classroom-content" />
    <nav data-student={student} className={styles.rail} aria-label="강의실 탐색">
      {student ? (
        <IconButton className={styles.exit} label="강의실 나가기" onClick={onLibrary}>
          <DoorOpen aria-hidden="true" size={20} /><span>나가기</span>
        </IconButton>
      ) : <button className={styles.brand} type="button" onClick={onLibrary} aria-label="강의실 나가기" title={`${brand.shortName} 교안 목록`}><BrandMark className={styles.logo} decorative /><span>{brand.shortName}</span></button>}
      <button type="button" aria-current={area === "classroom" ? "page" : undefined} onClick={() => onArea("classroom")}><LibraryBig size={21} /><span>강의 홈</span></button>
      <button type="button" aria-current={area === "reader" ? "page" : undefined} onClick={() => onArea("reader")}><BookOpenText size={21} /><span>교안</span></button>
      <button type="button" aria-current={area === "activities" ? "page" : undefined} onClick={() => onArea("activities")}><PencilRuler size={21} /><span>실습 찾기</span></button>
      <div className={styles.more} ref={more} onBlur={event => {
        if (!event.currentTarget.contains(event.relatedTarget)) setExpanded(false);
      }} onKeyDown={event => {
        if (expanded && event.key === "Escape") close();
      }}>
        <IconButton className={styles.trigger} label={current ? `더보기 · ${current[1]}` : "더보기"} aria-expanded={expanded}
          aria-controls="classroom-extra" onClick={() => setExpanded(!expanded)}>
          <MoreHorizontal aria-hidden="true" size={18} />{current && <span>{current[1]}</span>}
        </IconButton>
        <div className={styles.extra} id="classroom-extra" data-expanded={expanded}>
          {secondary.map(([key, label, Icon]) => (
            <button type="button" key={key} aria-current={area === key ? "page" : undefined}
              onClick={() => { if (expanded) close(); onArea(key); }}>
              <Icon size={21} /><span>{label}</span>
            </button>
          ))}
          {studio && <ClassroomTypography request={fontRequest} api={studio} editable={canEdit} />}
          {document.fullscreenEnabled && (
            <IconButton label="전체 화면" aria-pressed={full} onClick={async () => {
              if (expanded) close();
              try {
                if (document.fullscreenElement) await document.exitFullscreen();
                else await document.documentElement.requestFullscreen();
                setScreenError("");
              } catch {
                setScreenError("전체 화면을 열 수 없습니다.");
              }
            }}>
              <Maximize2 aria-hidden="true" size={18} />
              <span className={styles.fullLabel}>전체 화면</span>
            </IconButton>
          )}
        </div>
      </div>
    </nav>
    <div className={styles.surface} id="classroom-content" tabIndex={-1}>{screenError && <p role="alert">{screenError}</p>}<ClassroomStudioContext.Provider value={studio}><ClassroomFontSettingsContext.Provider value={canEdit && studio ? () => setFontRequest(n => n+1) : null}>{children}</ClassroomFontSettingsContext.Provider></ClassroomStudioContext.Provider></div>
  </div>;
}
