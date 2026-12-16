import { BookOpenText, FolderOpen, Images, LibraryBig, Maximize2, Medal, PanelsTopLeft, PencilRuler } from "lucide-react";
import { IconButton } from "../../shared/ui/IconButton";
import type {StudioApi} from "../../entities/lesson/classroom-studio";
import { ClassroomStudioContext, ClassroomFontSettingsContext } from "./classroom-studio-context";
import {ClassroomTypography} from "./ClassroomTypography";
import {useEffect,useState, type ReactNode } from "react";
import { SkipToContent } from "../../shared/ui/SkipToContent";
import styles from "./ClassroomFrame.module.css";
import { brand } from "../../shared/config/brand";
import { BrandMark } from "../../shared/ui/BrandMark";

export type ClassroomArea = "classroom" | "activities" | "reader" | "projects" | "mine" | "gallery" | "badges";
export function ClassroomFrame({ area, studio, canEdit, onArea, onLibrary, children }: {
  studio:StudioApi|null;canEdit:boolean;area: ClassroomArea; onArea: (area: ClassroomArea) => void; onLibrary: () => void; children: ReactNode;
}) {
  const [fontRequest,setFontRequest]=useState(0);
  const [full,setFull]=useState(Boolean(document.fullscreenElement));
  const [screenError,setScreenError]=useState("");
  useEffect(()=>{const update=()=>setFull(Boolean(document.fullscreenElement));document.addEventListener("fullscreenchange",update);return()=>document.removeEventListener("fullscreenchange",update);},[]);
  return <div className={styles.frame} data-classroom-frame>
    <SkipToContent target="classroom-content" />
    <nav className={styles.rail} aria-label="강의실 탐색">
      <button className={styles.brand} type="button" onClick={onLibrary} aria-label="강의실 나가기" title={`${brand.shortName} 교안 목록`}><BrandMark className={styles.logo} decorative /><span>{brand.shortName}</span></button>
      <button type="button" aria-current={area === "classroom" ? "page" : undefined} onClick={() => onArea("classroom")}><LibraryBig size={21} /><span>강의 홈</span></button>
      <button type="button" aria-current={area === "reader" ? "page" : undefined} onClick={() => onArea("reader")}><BookOpenText size={21} /><span>교안</span></button>
      <button type="button" aria-current={area === "activities" ? "page" : undefined} onClick={() => onArea("activities")}><PencilRuler size={21} /><span>실습 찾기</span></button>
      {([["projects","프로젝트",PanelsTopLeft],["mine","내 작업",FolderOpen],["gallery","작품",Images],["badges","배지",Medal]] as const).map(([key,label,Icon])=><button type="button" key={key} aria-current={area===key?"page":undefined} onClick={()=>onArea(key)}><Icon size={21}/><span>{label}</span></button>)}
      {studio && <ClassroomTypography request={fontRequest} api={studio} editable={canEdit}/>}
      {document.fullscreenEnabled && <IconButton label="전체 화면" type="button" aria-pressed={full} onClick={async()=>{try{if(document.fullscreenElement)await document.exitFullscreen();else await document.documentElement.requestFullscreen();setScreenError("");}catch{setScreenError("전체 화면을 열 수 없습니다.");}}}><Maximize2 aria-hidden="true" size={18} /></IconButton>}
    </nav>
    <div className={styles.surface} id="classroom-content" tabIndex={-1}>{screenError && <p role="alert">{screenError}</p>}<ClassroomStudioContext.Provider value={studio}><ClassroomFontSettingsContext.Provider value={canEdit && studio ? () => setFontRequest(n => n+1) : null}>{children}</ClassroomFontSettingsContext.Provider></ClassroomStudioContext.Provider></div>
  </div>;
}
