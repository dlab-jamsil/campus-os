import { CourseLink } from "../../entities/StudyLinks";
import { BookPlus } from "lucide-react";
import { Archive, ArrowDown, ArrowLeft, ArrowRight, ArrowUp, ChevronRight, Ellipsis, X, Pencil, Plus, RefreshCw, Trash2 } from "lucide-react";
import { IconButton } from "../../shared/ui/IconButton";
import { Link } from "react-router-dom";
import { PermanentDeleteButton } from "../../entities/deletion/ui/PermanentDeleteButton";
import { useConfirmation } from "../../shared/ui/useConfirmation";
import type { DefaultLearningProgram } from "../../entities/course/api/default-learning-program-repository";
import { DefaultLearningProgramControl } from "../../features/curriculum/DefaultLearningProgramControl";
import { useContext, useState } from "react";
import { DeletionContext } from "../../entities/deletion/model/deletion-context";
import type { CourseDefinition, LearningProgram, RoadmapGroup } from "../../entities/models";
import type { CourseInput, ProgramInput, StageInput, TrackInput } from "../../entities/course/api/course-roadmap-repository";
import type { ReorderRoadmapInput } from "../../app/state/useCurriculumState";
import { nextTrackOrder } from "../../entities/course/lib/roadmap-order";
import { CourseDefinitionModal } from "../../features/curriculum/CourseDefinitionModal";
import { LearningProgramModal } from "../../features/curriculum/LearningProgramModal";
import { RoadmapGroupModal } from "../../features/curriculum/RoadmapGroupModal";
import { RoadmapNodeModal } from "../../features/curriculum/RoadmapNodeModal";
import { StatusBadge } from "../../shared/ui/StatusBadge";
import { LoadingSkeleton } from "../../shared/ui/LoadingSkeleton";
import { runAsyncAction } from "../../shared/lib/async-action";
import styles from "./CurriculumManagementPage.module.css";
import stateStyles from "./CurriculumStates.module.css";

const cx = (...names: Array<string | false | undefined>) => names.filter(Boolean).join(" ");
const nextProgramOrder = (programs: LearningProgram[]) => programs.reduce((maximum, program) => Math.max(maximum, program.order), -1) + 1;

export type CurriculumManagementPageProps = {
  defaultProgram: DefaultLearningProgram | null; defaultProgramLoading: boolean; defaultProgramError: Error | null; canSetDefaultProgram: boolean; onSetDefaultProgram: (id: string | null) => Promise<void>;
  canEdit: boolean; courseCatalog: CourseDefinition[]; programs: LearningProgram[]; selectedProgramId: string | null;
  error: Error | null; warning: string | null; isLoading: boolean; isPending: boolean; onRetry: () => void; onSelectProgram: (id: string) => void;
  onSaveCourse: (course: CourseInput) => Promise<unknown>; onDeactivateCourse: (course: CourseDefinition) => Promise<void>;
  onSaveProgram: (program: ProgramInput) => Promise<void>; onDeleteProgram: (program: LearningProgram) => Promise<void>;
  onSaveRoadmap: (group: TrackInput) => Promise<void>; onDeleteRoadmap: (input: { programId: string; track: RoadmapGroup }) => Promise<void>;
  onSaveStage: (input: { programId: string; trackId: string; input: StageInput }) => Promise<void>; onDeleteStage: (input: { programId: string; trackId: string; stage: { id: string; version: number } }) => Promise<void>;
  onReorderRoadmap: (input: ReorderRoadmapInput) => Promise<void>; onNotify: (message: string) => void;
};

export function CurriculumManagementPage(props: CurriculumManagementPageProps) {
  const confirm = useConfirmation();
  const { canEdit, courseCatalog, programs, selectedProgramId, error, warning, isLoading, isPending, onRetry, onSelectProgram, onSaveCourse, onDeactivateCourse, onSaveProgram, onDeleteProgram, onSaveRoadmap, onDeleteRoadmap, onSaveStage, onDeleteStage, onReorderRoadmap, onNotify } = props;
  type Tab = "courses" | "roadmap";
  const [tab, setTab] = useState<Tab>("courses");
  const [search, setSearch] = useState(""); const [category, setCategory] = useState("전체"); const [status, setStatus] = useState("전체");
  const canDelete = useContext(DeletionContext)?.canDelete;
  const [expandedCourse, setExpandedCourse] = useState<CourseDefinition["id"] | null>(null);
  const [editingCourse, setEditingCourse] = useState<CourseDefinition | "new" | null>(null);
  const [editingProgram, setEditingProgram] = useState<LearningProgram | "new" | null>(null);
  const [editingGroup, setEditingGroup] = useState<RoadmapGroup | "new" | null>(null);
  const [editingNode, setEditingNode] = useState<{ groupId: string; index: number } | null>(null);
  const selectedProgram = programs.find((program) => program.id === selectedProgramId) ?? null;
  const activeCourses = courseCatalog.filter((course) => course.status !== "보관됨");
  const filteredCourses = courseCatalog.filter((course) => `${course.name} ${course.category} ${course.target}`.toLowerCase().includes(search.trim().toLowerCase()) && (category === "전체" || course.category === category) && (status === "전체" || course.status === status));
  const run = (action: () => Promise<void>) => runAsyncAction(action, onNotify);
  const move = async (input: ReorderRoadmapInput) => { if (await run(() => onReorderRoadmap(input))) onNotify("표시 순서를 저장했습니다"); };
  const tabs: Tab[] = ["courses", "roadmap"];
  const tabId: Record<Tab, string> = { courses: "course-catalog-tab", roadmap: "roadmap-editor-tab" };
  const changeTab = (next: Tab) => { setTab(next); window.requestAnimationFrame(() => document.getElementById(tabId[next])?.focus()); };
  const confirmAction = async (message: string, action: () => Promise<void>, success: string, options = { title: "삭제할까요?", confirmLabel: "삭제" }) => { if (!(await confirm({ ...options, description: message }))) return; if (await run(action)) onNotify(success); };

  return <section className={styles["curriculum-page"]}>
    <div className={cx("page-tabs", styles["curriculum-tabs"])} onKeyDown={(event) => { if (event.key === "ArrowLeft" || event.key === "ArrowRight") { event.preventDefault(); const index = tabs.indexOf(tab); const offset = event.key === "ArrowRight" ? 1 : -1; changeTab(tabs[(index + offset + tabs.length) % tabs.length]); } }} role="tablist" aria-label="과정 관리 메뉴">
      <button aria-controls="course-catalog-panel" aria-selected={tab === "courses"} className={tab === "courses" ? styles.active : ""} id="course-catalog-tab" onClick={() => setTab("courses")} role="tab" tabIndex={tab === "courses" ? 0 : -1} type="button">과정 목록</button>
      <button aria-controls="roadmap-editor-panel" aria-selected={tab === "roadmap"} className={tab === "roadmap" ? styles.active : ""} id="roadmap-editor-tab" onClick={() => setTab("roadmap")} role="tab" tabIndex={tab === "roadmap" ? 0 : -1} type="button">로드맵 편집</button>
    </div>
    {error && <div className={stateStyles.error} role="alert"><span>{error.message}</span><button className="ghost-button" onClick={onRetry} type="button"><RefreshCw size={15} /> 다시 시도</button></div>}
    {warning && <div className={stateStyles.warning} role="status"><span>{warning}</span><button className="ghost-button" onClick={onRetry} type="button"><RefreshCw size={15} /> 최신 정보 확인</button></div>}
    {isLoading && !error && <LoadingSkeleton label="과정 정보를 불러오는 중" rows={5} variant="table" />}

    {tab === "courses" ? <article aria-labelledby="course-catalog-tab" className={cx("section-panel", styles["curriculum-list-panel"])} id="course-catalog-panel" role="tabpanel">
      <div className={styles["curriculum-toolbar"]}>
        <label className={styles["curriculum-search"]}><span className="sr-only">과정 검색</span><input aria-label="과정 검색" onChange={(event) => setSearch(event.target.value)} placeholder="과정명, 분류, 대상 검색" value={search} /></label>
        <select aria-label="과정 분류" onChange={(event) => setCategory(event.target.value)} value={category}><option>전체</option><option>블록코딩</option><option>Python</option><option>프로젝트/기타</option></select>
        <select aria-label="과정 상태" onChange={(event) => setStatus(event.target.value)} value={status}><option>전체</option><option>운영 중</option><option>준비 중</option><option>보관됨</option></select>
        <span className={styles["curriculum-count"]}>{filteredCourses.length}개</span>
        {canEdit && <IconButton label="과정 추가" tone="primary" disabled={isPending} onClick={() => setEditingCourse("new")} type="button"><BookPlus aria-hidden="true" size={17} /></IconButton>}
      </div>
      {courseCatalog.length === 0 && !isLoading ? <div className={stateStyles.empty}><strong>등록된 과정이 없습니다.</strong><span>과정을 등록한 뒤 로드맵과 교안에서 재사용할 수 있습니다.</span>{canEdit && <button className="primary-button" onClick={() => setEditingCourse("new")} type="button">과정 추가</button>}</div> : filteredCourses.length === 0 && !isLoading ? <div className={stateStyles.empty}><strong>조건에 맞는 과정이 없습니다.</strong><span>검색어나 필터를 바꿔 보세요.</span></div> :
      <div className={styles["curriculum-table-shell"]}><table className={styles["curriculum-table"]}><thead><tr><th>과정명</th><th>분류</th><th>권장 대상</th><th>교안 연결</th><th>상태</th><th><span className="sr-only">관리</span></th></tr></thead><tbody>{filteredCourses.map((course) => <tr key={course.id}><td><strong><CourseLink id={course.id} name={course.name}/></strong></td><td>{course.category}</td><td>{course.target || "-"}</td><td><Link className={styles.manageLink} to={`/lessons?view=links&course=${course.id}`}>연결 관리</Link></td><td><StatusBadge status={course.status} /></td><td>{canEdit && <div className={styles["curriculum-row-actions"]}>
        {expandedCourse !== course.id && <button aria-label={`${course.name} 수정`} className={styles["curriculum-edit-button"]} disabled={isPending} onClick={() => setEditingCourse(course)} type="button"><Pencil size={15} /></button>}
        {(course.status !== "보관됨" || canDelete) && <button type="button" className={styles["curriculum-edit-button"]} aria-expanded={expandedCourse === course.id}
          aria-label={`${course.name} ${expandedCourse === course.id ? "더보기 닫기" : "더보기"}`}
          onClick={() => setExpandedCourse(expandedCourse === course.id ? null : course.id)}>
          {expandedCourse === course.id ? <X size={16} /> : <Ellipsis size={16} />}
        </button>}
        {expandedCourse === course.id && <>
        {course.status !== "보관됨" && <button aria-label={`${course.name} 보관`} className={styles["curriculum-edit-button"]} disabled={isPending} onClick={() => void confirmAction(`${course.name} 과정이 새 수업·시간표 선택지에서 빠집니다. 지난 수업과 학생 기록은 남습니다.`, () => onDeactivateCourse(course), "과정을 보관했습니다", { title: "과정을 보관할까요?", confirmLabel: "보관" })} type="button"><Archive size={15} /></button>}
        <PermanentDeleteButton input={{ target: "course", id: course.id }} name={course.name} impact="과정과 강사 가능 과정 연결을 삭제합니다. 반·평가·상담 등 연결된 이력이 있으면 삭제할 수 없습니다." />
        </>}
      </div>}</td></tr>)}</tbody></table></div>}
    </article> : <article aria-labelledby="roadmap-editor-tab" className={cx("section-panel", styles["roadmap-editor-panel"])} id="roadmap-editor-panel" role="tabpanel">
      {props.canSetDefaultProgram && <DefaultLearningProgramControl programs={programs} value={props.defaultProgram} isLoading={props.defaultProgramLoading} error={props.defaultProgramError} onSave={props.onSetDefaultProgram} />}
      <div className={styles["roadmap-editor-heading"]}><div><h3>과정별 학습 로드맵</h3><span>과정 안에 트랙을 만들고, 각 트랙에 수업을 순서대로 연결합니다.</span></div>{canEdit && <IconButton label="과정 추가" tone="primary" disabled={isPending} onClick={() => setEditingProgram("new")} type="button"><BookPlus aria-hidden="true" size={17} /></IconButton>}</div>
      {programs.length === 0 && !isLoading ? <div className={stateStyles.empty}><strong>등록된 과정이 없습니다.</strong><span>정규 수업 과정처럼 학생이 수강할 큰 흐름을 먼저 만들어 주세요.</span>{canEdit && <IconButton label="과정 추가" tone="primary" onClick={() => setEditingProgram("new")} type="button"><BookPlus aria-hidden="true" size={17} /></IconButton>}</div> : <>
        <nav aria-label="학습 과정 선택" className={styles["program-tabs"]}>{programs.map((program, index) => <div className="selected-row" aria-current={program.id === selectedProgramId ? "true" : undefined} key={program.id}><button aria-current={program.id === selectedProgramId ? "page" : undefined} onClick={() => onSelectProgram(program.id)} type="button"><strong>{program.name}</strong><span>{program.description || "설명 없음"}</span></button>{canEdit && <span className={styles["program-actions"]}><button aria-label={`${program.name} 앞으로 이동`} disabled={isPending || index === 0} onClick={() => void move({ type: "program", index, direction: -1 })} type="button"><ArrowLeft size={14} /></button><button aria-label={`${program.name} 뒤로 이동`} disabled={isPending || index === programs.length - 1} onClick={() => void move({ type: "program", index, direction: 1 })} type="button"><ArrowRight size={14} /></button><button aria-label={`${program.name} 수정`} disabled={isPending} onClick={() => setEditingProgram(program)} type="button"><Pencil size={14} /></button><button aria-label={`${program.name} 삭제`} disabled={isPending} onClick={() => void confirmAction(`${program.name} 과정과 포함된 트랙을 삭제할까요?`, () => onDeleteProgram(program), "과정을 삭제했습니다")} type="button"><Trash2 size={14} /></button></span>}</div>)}</nav>
        {selectedProgram && <div className={styles["program-workspace"]}><div className={styles["program-summary"]}><div><strong>{selectedProgram.name}</strong><span>{selectedProgram.tracks.length}개 트랙 · 같은 수업을 여러 트랙에서 사용할 수 있습니다.</span></div>{canEdit && <IconButton tone="primary" label="트랙 추가" disabled={isPending} onClick={() => setEditingGroup("new")} type="button"><Plus aria-hidden="true" size={18} /></IconButton>}</div>
          {selectedProgram.tracks.length === 0 ? <div className={stateStyles.empty}><strong>이 과정에 트랙이 없습니다.</strong><span>첫 트랙을 추가하고 수업 순서를 구성해 주세요.</span></div> : <div className={styles["roadmap-graph"]}>{selectedProgram.tracks.map((group, groupIndex) => <section className={styles["track-node"]} data-tone={group.tone} key={group.id}>
            <header><div><strong>{group.label}</strong><span>{group.description}</span>{group.nextGroupIds.length > 0 && <small>다음 트랙 <ChevronRight size={13} /> {group.nextGroupIds.map((id) => selectedProgram.tracks.find((track) => track.id === id)?.label ?? "삭제된 트랙").join(", ")}</small>}</div>{canEdit && <div className={styles["roadmap-track-actions"]}><button aria-label={`${group.label} 앞으로 이동`} disabled={isPending || groupIndex === 0} onClick={() => void move({ type: "track", programId: selectedProgram.id, index: groupIndex, direction: -1 })} type="button"><ArrowLeft size={15} /></button><button aria-label={`${group.label} 뒤로 이동`} disabled={isPending || groupIndex === selectedProgram.tracks.length - 1} onClick={() => void move({ type: "track", programId: selectedProgram.id, index: groupIndex, direction: 1 })} type="button"><ArrowRight size={15} /></button><button aria-label={`${group.label} 트랙 수정`} disabled={isPending} onClick={() => setEditingGroup(group)} type="button"><Pencil size={15} /></button><button aria-label={`${group.label} 트랙 삭제`} disabled={isPending} onClick={() => void confirmAction(`${group.label} 트랙을 삭제할까요?`, () => onDeleteRoadmap({ programId: selectedProgram.id, track: group }), "트랙을 삭제했습니다")} type="button"><Trash2 size={15} /></button></div>}</header>
            <div className={styles["course-flow"]}>{group.items.map((item, index) => <div className={styles["course-step"]} key={item.id}><article><div><strong>{item.courseName}</strong><span>{item.detail || "학습 내용 설명 없음"}</span></div>{canEdit && <div className={styles["roadmap-order-actions"]}><button aria-label={`${item.courseName} 앞으로 이동`} disabled={isPending || index === 0} onClick={() => void move({ type: "node", programId: selectedProgram.id, groupId: group.id, stageId: item.id, direction: -1 })} type="button"><ArrowUp size={14} /></button><button aria-label={`${item.courseName} 뒤로 이동`} disabled={isPending || index === group.items.length - 1} onClick={() => void move({ type: "node", programId: selectedProgram.id, groupId: group.id, stageId: item.id, direction: 1 })} type="button"><ArrowDown size={14} /></button><button aria-label={`${item.courseName} 수정`} disabled={isPending} onClick={() => setEditingNode({ groupId: group.id, index })} type="button"><Pencil size={14} /></button><button aria-label={`${group.label} 트랙의 ${item.courseName} 삭제`} disabled={isPending} onClick={() => void confirmAction(`${item.courseName} 수업을 이 트랙에서 제외할까요?`, () => onDeleteStage({ programId: selectedProgram.id, trackId: group.id, stage: item }), "트랙에서 수업을 제외했습니다", { title: "트랙에서 수업을 제외할까요?", confirmLabel: "수업 제외" })} type="button"><Trash2 size={14} /></button></div>}</article>{index < group.items.length - 1 && <ChevronRight aria-hidden="true" className={styles["flow-arrow"]} size={20} />}</div>)}{group.items.length === 0 && <span className={styles["roadmap-stage-empty"]}>아직 연결된 수업이 없습니다.</span>}{canEdit && <button aria-label={`${group.label} 수업 추가`} className={styles["roadmap-stage-add"]} disabled={isPending || activeCourses.length === 0} onClick={() => setEditingNode({ groupId: group.id, index: -1 })} type="button"><Plus size={15} /> 수업 추가</button>}</div>
          </section>)}</div>}
        </div>}
      </>}
    </article>}

    {editingCourse && <CourseDefinitionModal course={editingCourse === "new" ? undefined : editingCourse} onClose={() => setEditingCourse(null)} onSave={async (course) => { await onSaveCourse(course); setEditingCourse(null); onNotify("과정을 저장했습니다"); }} />}
    {editingProgram && <LearningProgramModal nextOrder={nextProgramOrder(programs)} onClose={() => setEditingProgram(null)} onSave={async (program) => { if (!await run(() => onSaveProgram(program))) return; setEditingProgram(null); onNotify("과정을 저장했습니다"); }} program={editingProgram === "new" ? undefined : editingProgram} />}
    {editingGroup && selectedProgram && <RoadmapGroupModal allGroups={selectedProgram.tracks} group={editingGroup === "new" ? undefined : editingGroup} nextOrder={nextTrackOrder(selectedProgram.tracks)} onClose={() => setEditingGroup(null)} onSave={async (group) => { if (!await run(() => onSaveRoadmap(group))) return; setEditingGroup(null); onNotify("트랙을 저장했습니다"); }} programId={selectedProgram.id} />}
    {editingNode && selectedProgram && (() => { const group = selectedProgram.tracks.find((item) => item.id === editingNode.groupId); if (!group) return null; return <RoadmapNodeModal courses={activeCourses} group={group} item={editingNode.index >= 0 ? group.items[editingNode.index] : undefined} onClose={() => setEditingNode(null)} onSave={async (input) => { if (!await run(() => onSaveStage({ programId: selectedProgram.id, trackId: group.id, input }))) return; setEditingNode(null); onNotify("트랙 수업을 저장했습니다"); }} />; })()}
  </section>;
}
