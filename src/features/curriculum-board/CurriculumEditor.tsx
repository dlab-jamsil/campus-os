import { Eye } from "lucide-react";
import { IconButton } from "../../shared/ui/IconButton";
import { useState } from "react";
import type { CourseDefinition } from "../../entities/models";
import type { ContestGuide } from "../../entities/contest/contest-guides";
import type { CurriculumCourse, CurriculumDraft, CurriculumNodeId } from "../../entities/curriculum/models";
import { LinesField, PointsField, TextField } from "./EditorFields";
import styles from "./CurriculumEditor.module.css";

type Props = { connect?: boolean; draft: CurriculumDraft; nodeId: CurriculumNodeId; courses: CourseDefinition[]; contests: ContestGuide[]; optionsError: boolean; pending?: boolean; onChange: (draft: CurriculumDraft) => void; onPreview: () => void; onClose: () => void };
const tabs = ["카드", "상세", "단계", "시간표", "대회", "연결"] as const;
export function CurriculumEditor({ connect, draft, nodeId, courses, contests, optionsError, pending, onChange, onPreview, onClose }: Props) {
  const [tab, setTab] = useState<typeof tabs[number]>(connect ? "시간표" : "카드");
  const course = draft.content.courses.find(c => c.id === nodeId)!;
  const update = (patch: Partial<CurriculumCourse>) => onChange({ ...draft, content: { ...draft.content, courses: draft.content.courses.map(c => c.id === nodeId ? { ...c, ...patch } : c) } });
  const binding = draft.bindings.find(b => b.nodeId === nodeId) ?? { nodeId, courseIds: [], contestIds: [] };
  const toggle = (field: "courseIds" | "contestIds", id: string) => {
    const next = { ...binding, [field]: binding[field].includes(id) ? binding[field].filter(item => item !== id) : [...binding[field], id] };
    onChange({ ...draft, bindings: [...draft.bindings.filter(b => b.nodeId !== nodeId), next] });
  };
  const shared = course.shared ? draft.content.shared[course.shared] : null;
  const node = draft.layout.nodes.find(n => n.id === nodeId)!;
  const publicContests = contests.filter(c => c.status === "PUBLISHED" || c.status === "ENDED");
  return <aside className={styles.editor} aria-label={`${course.title} 편집`}>
    <header><h2>{course.title}</h2><button className="ghost-button" onClick={onClose} type="button">편집 닫기</button></header>
    <nav className={styles.tabs} aria-label="과정 편집 항목">{tabs.map(name => <button type="button" aria-pressed={name === tab} onClick={() => setTab(name)} key={name}>{name}</button>)}</nav>
    <fieldset className={styles.fields} disabled={pending}>
      {tab === "카드" && <><TextField label="과정 이름" value={course.title} maxLength={200} required onChange={title => update({ title })} /><TextField label="부제" value={course.subtitle} maxLength={500} onChange={subtitle => update({ subtitle })} /><LinesField label="카드 문구" value={course.lines} max={20} onChange={lines => update({ lines })} /><LinesField label="레벨업 조건" value={course.levelUp} max={20} onChange={levelUp => update({ levelUp })} /><TextField label="시간표 안내 이름" value={course.classLabel} required maxLength={200} onChange={classLabel => update({ classLabel })} /></>}
      {tab === "상세" && <><TextField label="과정 요약" value={course.summary} multiline required onChange={summary => update({ summary })} /><LinesField label="상세 설명" maxLength={4000} value={course.details} onChange={details => update({ details })} /><TextField label="주요 커리큘럼" value={course.curriculum} multiline onChange={curriculum => update({ curriculum })} /><LinesField label="배우는 주제" value={course.topics} onChange={topics => update({ topics })} /><TextField label="목표 제목" value={course.pointsTitle} maxLength={200} onChange={pointsTitle => update({ pointsTitle })} /><label>목표 시작 번호<input type="number" min={1} max={100} value={course.pointsStart ?? ""} onChange={e => update({ pointsStart: e.target.value === "" ? null : Number(e.target.value) })} /></label><PointsField label="학습 목표" value={course.points} onChange={points => update({ points })} /><TextField label="과정 안내" value={course.note} multiline onChange={note => update({ note })} />
        {shared && course.shared && <fieldset className={styles.shared}><legend>여러 과정의 공통 안내</legend><p>이 안내를 사용하는 모든 과정에 함께 반영됩니다.</p><TextField label="공통 안내 제목" value={shared.title} required maxLength={200} onChange={title => onChange({ ...draft, content: { ...draft.content, shared: { ...draft.content.shared, [course.shared!]: { ...shared, title } } } })} /><TextField label="공통 안내 설명" value={shared.lead} required multiline onChange={lead => onChange({ ...draft, content: { ...draft.content, shared: { ...draft.content.shared, [course.shared!]: { ...shared, lead } } } })} /><PointsField label="공통 목표" value={shared.points} onChange={points => onChange({ ...draft, content: { ...draft.content, shared: { ...draft.content.shared, [course.shared!]: { ...shared, points } } } })} /></fieldset>}
      </>}
      {tab === "단계" && <>{!course.stages?.length && <p>이 과정은 별도 단계 없이 과정 내용을 안내합니다.</p>}{course.stages?.map((stage, index) => {
        const updateStage = (patch: Partial<typeof stage>) => update({ stages: course.stages!.map((s, i) => i === index ? { ...s, ...patch } : s) });
        return <fieldset className={styles.shared} key={index}><legend>{index + 1}단계</legend><TextField label={`${index + 1}단계 이름`} value={stage.name} required maxLength={200} onChange={name => updateStage({ name })} /><LinesField label={`${index + 1}단계 주제`} value={stage.topics} onChange={topics => updateStage({ topics })} /><PointsField label={`${index + 1}단계 목표`} value={stage.goals} onChange={goals => updateStage({ goals })} /><TextField label={`${index + 1}단계 안내`} value={stage.note} multiline onChange={note => updateStage({ note })} /></fieldset>;
      })}</>}
      {tab === "시간표" && <><p>기존 과정을 선택하면 해당 수업과 교안이 이 과목에 표시됩니다. 게시 후 시간표에 반영됩니다.</p>{optionsError && <p role="alert">연결 후보 일부를 불러오지 못했습니다. 보드에서 다시 불러와 주세요.</p>}<fieldset className={styles.choices}><legend>기존 과정 연결</legend>{courses.map(c => {
        const other = draft.bindings.find(b => b.nodeId !== nodeId && b.courseIds.includes(c.id));
        return <label key={c.id}><input type="checkbox" checked={binding.courseIds.includes(c.id)} disabled={!!other} onChange={() => toggle("courseIds", c.id)} /><span>{c.name} · {c.durationMinutes}분 · {c.status}{other ? ` · ${draft.content.courses.find(n => n.id === other.nodeId)?.title}에 연결됨` : ""}</span></label>;
      })}{courses.length === 0 && <p>연결할 과정이 없습니다. 과목의 수업 탭에서 수업 설정을 시작해 주세요.</p>}</fieldset><TextField label="시간표 문의 안내" value={draft.content.contactNote} multiline maxLength={2000} onChange={contactNote => onChange({ ...draft, content: { ...draft.content, contactNote } })} /></>}
      {tab === "대회" && <><p>게시되었거나 종료된 대회를 연결합니다. 대회 안내와 일정은 대회 관리의 공개 내용을 사용합니다.</p>{optionsError && <p role="alert">연결 후보 일부를 불러오지 못했습니다. 보드에서 다시 불러와 주세요.</p>}<fieldset className={styles.choices}><legend>공개 대회 연결</legend>{publicContests.map(c => <label key={c.id}><input type="checkbox" checked={binding.contestIds.includes(c.id)} onChange={() => toggle("contestIds", c.id)} /><span>{c.name}</span></label>)}{publicContests.length === 0 && <p>연결할 공개 대회가 없습니다.</p>}</fieldset>{binding.contestIds.filter(id => !publicContests.some(c => c.id === id)).map(id => <label key={id}><input type="checkbox" checked onChange={() => toggle("contestIds", id)} /> 공개 상태를 확인할 수 없는 기존 대회 연결 해제</label>)}</>}
      {tab === "연결" && <><p>보드 위치와 화살표는 원본 구조를 유지합니다.</p><h3>앞 과정</h3><ul>{draft.layout.arrows.filter(a => a.to === nodeId).map(a => <li key={a.from}>{draft.content.courses.find(c => c.id === a.from)?.title}{a.dashed ? " · 점선 연결" : ""}</li>)}</ul><h3>다음 과정</h3><ul>{draft.layout.arrows.filter(a => a.from === nodeId).map(a => <li key={a.to}>{draft.content.courses.find(c => c.id === a.to)?.title}{a.dashed ? " · 점선 연결" : ""}{a.label ? ` · ${a.label}` : ""}</li>)}</ul><p>LMS 수업은 시간표 탭, 공개 대회는 대회 탭에서 연결합니다. 학생의 현재·다음·완료 과정은 학생 배치에서 기록합니다.</p><TextField label="트랙 이름" value={draft.content.lanes[node.lane].name} required maxLength={200} onChange={name => onChange({ ...draft, content: { ...draft.content, lanes: { ...draft.content.lanes, [node.lane]: { ...draft.content.lanes[node.lane], name } } } })} /><TextField label="트랙 설명" value={draft.content.lanes[node.lane].desc} maxLength={500} onChange={desc => onChange({ ...draft, content: { ...draft.content, lanes: { ...draft.content.lanes, [node.lane]: { ...draft.content.lanes[node.lane], desc } } } })} /><TextField label="보드 하단 안내" value={draft.content.footnote} multiline maxLength={2000} onChange={footnote => onChange({ ...draft, content: { ...draft.content, footnote } })} /></>}
    </fieldset>
    <footer><IconButton label="상세 미리보기" type="button" onClick={onPreview}><Eye aria-hidden="true" size={18} /></IconButton><span>고친 내용은 초안 저장 후 게시합니다.</span></footer>
  </aside>;
}
