import { useState } from "react";
import type { LessonCollection } from "../../entities/models";
import type { CourseLessonLink } from "../../entities/course/model/lesson-links";
import { Modal } from "../../shared/ui/Modal";
import styles from "./CourseLessonManager.module.css";

export function AddCourseLessonsModal({ courseName, collections, links, pending, onClose, onAdd }: { courseName: string; collections: LessonCollection[]; links: CourseLessonLink[]; pending: boolean; onClose: () => void; onAdd: (ids: string[]) => Promise<void> }) {
  const [query, setQuery] = useState("");
  const [selected, setSelected] = useState<string[]>([]);
  const [error, setError] = useState("");
  const filtered = collections.filter(item => item.title.toLocaleLowerCase().includes(query.trim().toLocaleLowerCase()));
  return <Modal ariaLabel="교안 연결 추가" title="교안 연결 추가" className={styles.modal} onClose={onClose} dismissible={!pending}>
    <p>{courseName} 과정의 목록 끝에 추가합니다. 과정 수강생 공개는 꺼진 상태로 시작합니다.</p>
    <label className={styles.search}>교안 검색<input autoFocus type="search" value={query} onChange={event => setQuery(event.target.value)} placeholder="교안 이름 검색" /></label>
    <div className={styles.choices}>{filtered.map(item => { const linked = links.find(link => link.collectionId === item.id); return <label key={item.id} className={styles.choice} data-disabled={Boolean(linked)}><input type="checkbox" disabled={pending || Boolean(linked)} checked={Boolean(linked) || selected.includes(item.id)} onChange={event => { const checked = event.target.checked; setSelected(previous => checked ? [...previous, item.id] : previous.filter(id => id !== item.id)); }} /><span><strong>{item.title}</strong><small>{item.lessonIds.length}개 챕터{linked ? ` · ${linked.sequence}번째 연결됨` : ""}</small></span>{item.published === false && <span className={styles.badge}>게시 전</span>}</label>; })}{!filtered.length && <p>검색 조건에 맞는 교안이 없습니다.</p>}</div>
    {error && <p role="alert">{error}</p>}
    <div className={styles.modalActions}><span>{selected.length}개 선택</span><button className="ghost-button" type="button" disabled={pending} onClick={onClose}>취소</button><button className="primary-button" type="button" disabled={pending || !selected.length} onClick={() => { setError(""); void onAdd(selected).catch(cause => setError(cause instanceof Error ? cause.message : "교안을 연결하지 못했습니다.")); }}>{pending ? "추가 중…" : "선택한 교안 추가"}</button></div>
  </Modal>;
}
