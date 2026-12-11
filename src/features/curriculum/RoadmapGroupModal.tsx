import { useState } from "react";
import type { RoadmapGroup } from "../../entities/models";
import type { TrackInput } from "../../entities/course/api/course-roadmap-repository";
import { Modal } from "../../shared/ui/Modal";
import styles from "./CurriculumModals.module.css";
const cx = (...names: Array<string | false | undefined>) => names.filter(Boolean).join(" ");

export function RoadmapGroupModal({ allGroups, group, nextOrder, programId, onClose, onSave }: { allGroups: RoadmapGroup[]; group?: RoadmapGroup; nextOrder: number; programId: string; onClose: () => void; onSave: (group: TrackInput) => void }) {
  const [draft, setDraft] = useState<TrackInput>(group ? { id: group.id, version: group.version, label: group.label, description: group.description, tone: group.tone, order: group.order, nextGroupIds: group.nextGroupIds, programId } : { label: "", description: "", tone: "violet", order: nextOrder, nextGroupIds: [], programId });
  const tones = [{ value: "green", label: "초록" }, { value: "blue", label: "파랑" }, { value: "violet", label: "보라" }, { value: "amber", label: "노랑" }, { value: "rose", label: "빨강" }];
  const candidates = allGroups.filter((track) => track.id !== group?.id);
  const toggle = (trackId: string) => setDraft((current) => ({ ...current, nextGroupIds: current.nextGroupIds.includes(trackId) ? current.nextGroupIds.filter((id) => id !== trackId) : [...current.nextGroupIds, trackId] }));
  return <Modal ariaLabel={group ? "트랙 수정" : "새 트랙 추가"} className={styles["curriculum-modal"]} eyebrow="학습 로드맵" onClose={onClose} title={group ? "트랙 수정" : "새 트랙 추가"}>
    <div className={styles["curriculum-form-grid"]}>
      <label><span>트랙명</span><input autoFocus onChange={(event) => setDraft({ ...draft, label: event.target.value })} placeholder="예: 파이썬 심화" value={draft.label} /></label>
      <label className={styles.full}><span>설명</span><input onChange={(event) => setDraft({ ...draft, description: event.target.value })} value={draft.description} /></label>
      <fieldset className={cx(styles["roadmap-tone-field"], styles.full)}><legend>트랙 색상</legend><div>{tones.map((tone) => <label className={cx(styles["roadmap-tone-option"], styles[tone.value], draft.tone === tone.value && styles.active)} key={tone.value}><input checked={draft.tone === tone.value} name="track-tone" onChange={() => setDraft({ ...draft, tone: tone.value })} type="radio" /><span>{tone.label}</span></label>)}</div></fieldset>
      <fieldset className={cx(styles["roadmap-connection-field"], styles.full)}><legend>다음 트랙</legend><p>이 트랙을 마친 뒤 이어질 수 있는 경로입니다.</p><div>{candidates.map((track) => <label className={draft.nextGroupIds.includes(track.id) ? styles.active : ""} key={track.id}><input checked={draft.nextGroupIds.includes(track.id)} onChange={() => toggle(track.id)} type="checkbox" /><span className={cx(styles["track-dot"], styles[track.tone])} /><strong>{track.label}</strong><em>{track.description}</em></label>)}{candidates.length === 0 && <span className="empty-state">연결할 다른 트랙이 없습니다.</span>}</div></fieldset>
    </div>
    <div className="feedback-actions"><button className="ghost-button" onClick={onClose} type="button">취소</button><button className="primary-button" disabled={!draft.label.trim()} onClick={() => onSave(draft)} type="button">저장</button></div>
  </Modal>;
}
