import { Link } from "react-router-dom";
import { visibleClassLinks, type CourseLessonLink, type LessonLinkClass } from "../../entities/course/model/lesson-links";
import { LinkSwitch } from "./LinkSwitch";
import styles from "./CourseLessonManager.module.css";

type Props = {
  links: CourseLessonLink[]; selected: CourseLessonLink | undefined; classes: LessonLinkClass[];
  classesLoading: boolean; classesError: Error | null; retryClasses: () => void;
  canEdit: boolean; disabled: boolean; previewClass: string; onPreviewClass: (classId: string) => void;
  onToggleDefault: (collectionId: string, checked: boolean) => void;
  onOpenClass: (classId: string, collectionId: string, opened: boolean) => void;
  onUnlink: (collectionId: string) => void;
};

/** 선택한 연결의 과정 수강생 공개·반 공개·학생에게 보이는 순서. */
export function CourseLinkDetail({ links, selected, classes, classesLoading, classesError, retryClasses, canEdit, disabled, previewClass, onPreviewClass, onToggleDefault, onOpenClass, onUnlink }: Props) {
  const preview = classes.find(item => item.id === previewClass) ?? classes[0];
  if (!selected) return <aside className={styles.detail} aria-label="선택 연결 상세"><p>연결한 교안을 선택하면 공개 범위를 설정할 수 있습니다.</p></aside>;
  const visible = preview ? visibleClassLinks(links, preview.id) : [];
  return <aside className={styles.detail} aria-label="선택 연결 상세">
    <small>{links.indexOf(selected) + 1}번째 연결</small><h3>{selected.title}</h3>
    <div className={styles.defaultSetting}><strong>과정 수강생 공개</strong><LinkSwitch label="선택 연결 과정 수강생 공개" checked={selected.studentDefault} disabled={disabled || !canEdit} onChange={checked => onToggleDefault(selected.collectionId, checked)} /></div>
    <p>{selected.allStudents && selected.published ? "전체 학생 공개 중입니다. 교안 설정에서 전체 공개를 끄면 아래 범위가 적용됩니다." : "이 과정을 수강하는 학생에게 공개합니다."}</p>
    {!selected.published && <p className={styles.warning}>게시 전 교안은 공개 설정을 켜도 학생에게 보이지 않습니다.</p>}
    <h4>이 반에 공개</h4><p>{selected.studentDefault ? "이 과정의 수강생이 볼 수 있습니다. 일부 반만 선택하려면 과정 수강생 공개를 꺼 주세요." : "이 과정에서 공개할 반을 선택하세요."}</p>
    {classesLoading ? <p>반 목록을 불러오는 중…</p> : classesError ? <div role="alert">반 목록을 불러오지 못했습니다.<button type="button" className="ghost-button" onClick={retryClasses}>반 다시 불러오기</button></div>
      : classes.length ? classes.map(item => <label className={styles.classChoice} key={item.id}><input type="checkbox" checked={selected.openedClassIds.includes(item.id)} disabled={disabled || !item.canOpen} onChange={event => onOpenClass(item.id, selected.collectionId, event.target.checked)} /><span>{item.name}</span><small>{item.studentCount}명</small></label>)
      : <p>현재 학기에 표시할 반이 없습니다.</p>}
    <div className={styles.preview}><h4>학생에게 보이는 순서</h4>{preview && <><label className={styles.search}>미리 볼 반<select value={preview.id} onChange={event => onPreviewClass(event.target.value)}>{classes.map(item => <option value={item.id} key={item.id}>{item.name}</option>)}</select></label><ol>{visible.map(item => <li key={item.collectionId}>{item.title}</li>)}</ol>{!visible.length && <p>공개된 교안이 없습니다.</p>}</>}<p>게시 여부와 공개 설정 기준입니다. 학생의 챕터·학습 단계 조건에 따라 실제 목록은 달라질 수 있습니다.</p></div>
    <div className={styles.detailActions}>{canEdit && <button className="ghost-button" type="button" disabled={disabled} onClick={() => onUnlink(selected.collectionId)}>연결 해제</button>}<Link to={`/lessons?collection=${selected.collectionId}`}>교안 열기</Link></div>
  </aside>;
}
