import { ArrowDown, ArrowUp } from "lucide-react";
import { isContradictoryLink, linkReachesStudents, type CourseLessonLink } from "../../entities/course/model/lesson-links";
import { IconButton } from "../../shared/ui/IconButton";
import { StatusBadge } from "../../shared/ui/StatusBadge";
import styles from "./CourseLinkTable.module.css";

/** 공개 범위 칸. 반 이름은 세 개까지 쓰고 나머지는 개수로 줄입니다. */
export function linkScopeLabel(link: CourseLessonLink) {
  if (link.published && link.allStudents) return "전체 학생 공개";
  if (link.studentDefault) return link.published ? "과정 수강생" : "과정 수강생 공개 켜짐";
  if (!link.openedClasses.length) return "공개 안 함";
  const names = link.openedClasses.slice(0, 3).map(item => item.className).join(", ");
  return link.openedClasses.length > 3 ? `${names} 외 ${link.openedClasses.length - 3}개 반` : names;
}

type ConflictProps = { links: CourseLessonLink[]; disabled: boolean; canPublish: boolean; canEdit: boolean; onPublish: (link: CourseLessonLink) => void; onTurnOffDefault: (link: CourseLessonLink) => void };
/** 게시 전인데 과정 수강생 공개가 켜진 연결. 목록 위에서 바로 고칠 수 있게 합니다. */
export function CourseLinkConflicts({ links, disabled, canPublish, canEdit, onPublish, onTurnOffDefault }: ConflictProps) {
  const conflicts = links.filter(isContradictoryLink);
  if (!conflicts.length) return null;
  return <section className={styles.conflicts} aria-label="공개 설정 확인">
    {conflicts.map((link) => <div className={styles.conflict} key={link.collectionId}>
      <p><strong>“{link.title}”</strong> · 아직 학생에게 보이지 않습니다. 게시하면 이 과정의 수강생에게 공개됩니다.</p>
      <div className={styles.conflictActions}>
        {canPublish && <button className="primary-button" disabled={disabled} onClick={() => onPublish(link)} type="button">교안 게시</button>}
        {canEdit && <button className="ghost-button" disabled={disabled} onClick={() => onTurnOffDefault(link)} type="button">과정 수강생 공개 끄기</button>}
        {!canPublish && !canEdit && <span>관리자에게 게시나 과정 수강생 공개 해제를 요청해 주세요.</span>}
      </div>
    </div>)}
  </section>;
}

type TableProps = { links: CourseLessonLink[]; selectedId: string | undefined; disabled: boolean; canEdit: boolean; onSelect: (collectionId: string) => void; onMove: (index: number, offset: number) => void };
export function CourseLinkTable({ links, selectedId, disabled, canEdit, onSelect, onMove }: TableProps) {
  return <>
    <div className={styles.columns} aria-hidden="true"><span className={styles.titleColumn}>교안</span><span>학생에게</span><span>공개 범위</span><span className={styles.orderColumn}>순서</span></div>
    <ol className={styles.list}>{links.map((link, index) => {
      const visible = linkReachesStudents(link); const conflict = isContradictoryLink(link);
      return <li className={styles.row} key={link.collectionId} data-selected={selectedId === link.collectionId}>
        <button type="button" className={styles.select} aria-pressed={selectedId === link.collectionId} onClick={() => onSelect(link.collectionId)}>
          <span className={styles.number}>{index + 1}</span>
          <span className={styles.name}><strong>{link.title}</strong><small>{link.chapterCount}챕터 · {link.published ? "게시" : "게시 전"}</small></span>
        </button>
        <span className={styles.visible} data-label="학생에게"><StatusBadge status={visible ? "보임" : "안 보임"} tone={visible ? "done" : conflict ? "warn" : "neutral"} /></span>
        <span className={styles.scope} data-label="공개 범위" data-warn={conflict}>{linkScopeLabel(link)}</span>
        <span className={styles.order}>
          <IconButton label={`${link.title} 위로 이동`} disabled={disabled || !canEdit || index === 0} onClick={() => onMove(index, -1)}><ArrowUp size={16} /></IconButton>
          <IconButton label={`${link.title} 아래로 이동`} disabled={disabled || !canEdit || index === links.length - 1} onClick={() => onMove(index, 1)}><ArrowDown size={16} /></IconButton>
        </span>
      </li>;
    })}</ol>
  </>;
}
