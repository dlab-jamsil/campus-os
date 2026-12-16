import { IconButton } from "../../shared/ui/IconButton";
import { FilePlus2 } from "lucide-react";
import { Plus } from "lucide-react";
import { PermanentDeleteButton } from "../../entities/deletion/ui/PermanentDeleteButton";
import { useConfirmation } from "../../shared/ui/useConfirmation";
import { useEffect, useMemo, useState } from "react";
import type { CourseDefinition, RoadmapGroup } from "../../entities/models";
import type { AssessmentAttempt, AssessmentDraftInput, ManagedAssessment } from "../../entities/testing/assessment-models";
import { AssessmentReviewPanel } from "../../features/testing/AssessmentReviewPanel";
import { AssessmentAssignmentModal } from "../../features/testing/AssessmentAssignmentModal";
import { AssessmentEditor } from "../../features/testing/AssessmentEditor";
import { defaultQuestion } from "../../features/testing/AssessmentQuestionEditor";
import { AsyncStateNotice } from "../../shared/ui/AsyncStateNotice";
import { StatusBadge } from "../../shared/ui/StatusBadge";
import { useUnsavedChanges } from "../../shared/ui/useUnsavedChanges";
import { AssessmentReadPanel, assessmentCriteria } from "./AssessmentReadPanel";
import workspace from "./AssessmentWorkspace.module.css";
import styles from "./TestingPages.module.css";

type Props = {
  assessments: ManagedAssessment[];
  reviews: AssessmentAttempt[];
  courses: CourseDefinition[];
  roadmapGroups: RoadmapGroup[];
  students: { id: string; label: string; meta: string }[];
  error: Error | null;
  isLoading: boolean;
  isPending: boolean;
  onRetry: () => void;
  onCreate: (input: AssessmentDraftInput) => Promise<ManagedAssessment>;
  onSave: (input: { assessmentId: string; input: AssessmentDraftInput }) => Promise<ManagedAssessment>;
  onPublish: (input: { assessmentId: string; assessmentVersionId: string; version: number; draftVersion: number }) => Promise<ManagedAssessment>;
  onDeactivate: (input: { assessmentId: string; version: number }) => Promise<void>;
  onAssign: (input: { assessmentId: string; studentId: string; availableFrom: string | null; dueAt: string | null }) => Promise<unknown>;
  onReview: (input: { attemptId: string; questionId: string; awardedPoints: number; correct: boolean | null; version: number }) => Promise<unknown>;
};

const editInput = (assessment: ManagedAssessment): AssessmentDraftInput => {
  const version = assessment.draft ?? assessment.published;
  if (!version) throw new Error("편집할 평가 버전이 없습니다.");
  return { courseId: assessment.courseId, title: version.title, description: version.description, targetStageId: version.targetStageId, durationMinutes: version.durationMinutes ?? 40, version: assessment.version, draftVersion: assessment.draft?.version ?? null, questions: version.questions, bands: version.bands };
};

export function AssessmentAuthoringPage({ assessments, reviews, courses, roadmapGroups, students, error, isLoading, isPending, onRetry, onCreate, onSave, onPublish, onDeactivate, onAssign, onReview }: Props) {
  const confirm = useConfirmation();
  const [courseFilter, setCourseFilter] = useState("");
  const [activeView, setActiveView] = useState<"tests" | "reviews">("tests");
  const [selectedId, setSelectedId] = useState<string | null>(null);
  const [draft, setDraft] = useState<AssessmentDraftInput | null>(null);
  const [editing, setEditing] = useState(false);
  const [creating, setCreating] = useState(false);
  const [dirty, setDirty] = useState(false);
  const { confirmDiscard } = useUnsavedChanges(dirty);
  const [assignmentOpen, setAssignmentOpen] = useState(false);
  const selected = assessments.find((assessment) => assessment.id === selectedId) ?? null;
  const stages = useMemo(() => roadmapGroups.flatMap((group) => group.items.map((stage) => ({ id: stage.id, courseId: stage.courseId, label: `${group.label} · ${stage.courseName}` }))), [roadmapGroups]);
  useEffect(() => { if (selected && !dirty) setDraft(selected.draft || selected.published ? editInput(selected) : null); }, [dirty, selected]);
  const update = (next: AssessmentDraftInput) => { setDraft(next); setDirty(true); };
  const open = (assessment: ManagedAssessment) => { setSelectedId(assessment.id); setDraft(assessment.draft || assessment.published ? editInput(assessment) : null); setDirty(false); setCreating(false); setEditing(false); };
  const createDraft = () => {
    const course = courses.find((item) => item.status !== "보관됨"); const stage = stages.find((item) => !course || item.courseId === course.id) ?? stages[0];
    setSelectedId(null); setEditing(true); setCreating(true); setDirty(false); setDraft({ courseId: course?.id ?? "", title: "새 진단 테스트", description: null, targetStageId: stage?.id ?? null, durationMinutes: 40, version: null, draftVersion: null, questions: [defaultQuestion()], bands: stage ? [{ id: null, minimumPercentage: 0, recommendedStageId: stage.id }] : [] });
  };
  const valid = Boolean(draft?.courseId && draft.title.trim() && draft.durationMinutes > 0 && draft.questions.length > 0 && draft.questions.every((question) => question.prompt.trim() && question.points > 0 && (question.type !== "MULTIPLE_CHOICE" || (question.options.length >= 2 && question.options.filter((option) => option.correct).length === 1)) && (question.type !== "SHORT_TEXT" || question.gradingMethod === "MANUAL" || Boolean(question.referenceAnswer?.trim()))) && draft.bands.every((band) => band.recommendedStageId));
  const reviewCount = reviews.reduce((count, attempt) => count + attempt.answers.filter((answer) => answer.gradingStatus === "REVIEW_REQUIRED").length, 0);

  const editor = draft && editing && (selected || creating) ? <section className={workspace.editorPanel} aria-label="진단 테스트 편집">
    <AssessmentEditor
      canAssign={Boolean(selected?.published)} canDeactivate={Boolean(selected)} canPublish={Boolean(selected?.draft)}
      courses={courses} dirty={dirty} draft={draft} isPending={isPending}
      notice={<AsyncStateNotice error={error} isLoading={false} isPending={isPending} />}
      onAssign={() => setAssignmentOpen(true)}
      onBack={() => confirmDiscard(() => { setEditing(false); setCreating(false); setDirty(false); if (selected) setDraft(selected.draft || selected.published ? editInput(selected) : null); else setDraft(null); })}
      onChange={update}
      onDeactivate={async () => { if (selected && await confirm({ title: "테스트를 보관할까요?", description: "학생에게 더 이상 배정하지 않습니다. 지난 응시 기록은 남습니다.", confirmLabel: "보관" })) void onDeactivate({ assessmentId: selected.id, version: selected.version }).then(() => { setSelectedId(null); setDraft(null); setEditing(false); setCreating(false); setDirty(false); }).catch(() => undefined); }}
      onPublish={() => { if (selected?.draft) void onPublish({ assessmentId: selected.id, assessmentVersionId: selected.draft.id, version: selected.version, draftVersion: selected.draft.version }).then((saved) => { setDraft(editInput(saved)); setDirty(false); }).catch(() => undefined); }}
      onSave={() => { if (valid) void (creating ? onCreate(draft) : onSave({ assessmentId: selected!.id, input: draft })).then((saved) => { setSelectedId(saved.id); setCreating(false); setDraft(editInput(saved)); setDirty(false); }).catch(() => undefined); }}
      stages={stages}
      statusLabel={selected?.draft ? `초안 v${selected.draft.number}` : selected?.published ? `게시본 v${selected.published.number}에서 새 초안 작성` : "새 평가"}
    />
    {selected && <PermanentDeleteButton input={{ target: "assessment", id: selected.id }} name={selected.title} impact="평가의 모든 버전과 문항·선택지·점수대를 삭제합니다. 배정·응시 이력이 있으면 삭제할 수 없습니다." onDeleted={() => { setSelectedId(null); setDraft(null); setDirty(false); setEditing(false); setCreating(false); }} />}
  </section> : null;

  return <section className={styles.assessmentWorkspace}>
    <AsyncStateNotice error={editing ? null : error} isLoading={isLoading} isPending={!editing && isPending} onRetry={onRetry} />{editing && error && <button className={["ghost-button", styles.compactAction].join(" ")} onClick={onRetry} type="button">다시 불러오기</button>}
    <div className={styles.assessmentCommandBar}>
      <div aria-label="진단 테스트 업무 보기" className={styles.viewSwitch} role="group">
        <button aria-pressed={activeView === "tests"} disabled={isPending} onClick={() => { if (activeView !== "tests") setActiveView("tests"); }} type="button">테스트 관리 <span>{assessments.length}</span></button>
        <button aria-pressed={activeView === "reviews"} disabled={isPending} onClick={() => confirmDiscard(() => { setActiveView("reviews"); setEditing(false); setCreating(false); setDirty(false); if (selected) setDraft(selected.draft || selected.published ? editInput(selected) : null); })} type="button">검토 대기 <span>{reviewCount}</span></button>
      </div>
      {activeView === "tests" && <IconButton label="테스트 만들기" tone="primary" className="button-brand" disabled={isPending} onClick={() => confirmDiscard(createDraft)} type="button"><FilePlus2 aria-hidden="true" size={17} /></IconButton>}
    </div>
    {activeView === "tests" ? <div className={workspace.split} data-open={Boolean(selected || creating)}><article data-panel-open={Boolean(selected || creating)} className={["section-panel", styles.assessmentPanel].join(" ")}>
      <div className={styles.listHeading}><div className={styles.panelHeading}><h3>테스트 관리</h3><span>초안을 저장한 뒤 게시해야 학생에게 보입니다.</span></div><label className={styles.courseSelect}><span>과정</span><select value={courseFilter} disabled={isPending} onChange={(event) => { const value = event.target.value; confirmDiscard(() => { setCourseFilter(value); setSelectedId(null); setDraft(null); setCreating(false); setEditing(false); setDirty(false); }); }}><option value="">전체 과정</option>{courses.map((course) => <option key={course.id} value={course.id}>{course.name}</option>)}</select></label></div>
      <div className={styles.assessmentList}>{!error && !isLoading && assessments.filter((assessment) => !courseFilter || assessment.courseId === courseFilter).length === 0 && <div className="empty-state">{courseFilter ? "이 과정에 등록된 진단 테스트가 없습니다." : "등록된 진단 테스트가 없습니다."}</div>}{assessments.filter((assessment) => !courseFilter || assessment.courseId === courseFilter).map((assessment) => <button aria-current={selectedId === assessment.id ? "true" : undefined} disabled={isPending} className={[styles.assessmentRow, "selected-row"].join(" ")} key={assessment.id} onClick={() => confirmDiscard(() => open(assessment))} type="button"><span className={styles.courseLabel}>{courses.find((course) => course.id === assessment.courseId)?.name ?? "과정명 미확인"}</span><span className={styles.assessmentCopy}><strong>{assessment.title}</strong><em>{assessment.description ?? "설명 없음"}</em><small>{(assessment.draft ?? assessment.published)?.questions.length ?? 0}문항 · {(assessment.draft ?? assessment.published)?.durationMinutes == null ? "시간 미설정" : `${(assessment.draft ?? assessment.published)?.durationMinutes}분`}</small><small>대상: {assessmentCriteria(assessment, stages).target}</small><small>점수대별 추천: {assessmentCriteria(assessment, stages).bands.join(" · ") || "미설정"}</small></span><span className={styles.assessmentBadges}><StatusBadge status={assessment.draft ? "초안 있음" : "초안 없음"} /><StatusBadge status={assessment.published ? `게시 v${assessment.published.number}` : "미게시"} /></span></button>)}</div>
    </article><div className={workspace.detail}>{editor ?? (selected && <AssessmentReadPanel assessment={selected} stages={stages} isPending={isPending} onEdit={() => setEditing(true)} onAssign={() => setAssignmentOpen(true)} onClose={() => { setSelectedId(null); setDraft(null); }} />)}</div></div> : <AssessmentReviewPanel students={students} assessments={assessments} attempts={reviews} isPending={isPending} onReview={onReview} />}
    {assignmentOpen && selected && <AssessmentAssignmentModal assessmentId={selected.id} assessmentTitle={selected.title} isPending={isPending} onAssign={onAssign} onClose={() => setAssignmentOpen(false)} students={students} />}
  </section>;
}
