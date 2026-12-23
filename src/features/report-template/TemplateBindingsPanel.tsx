import { useEffect, useMemo, useRef, useState } from "react";
import type { Location } from "react-router-dom";
import { reportPhases, type ReportPhase, type ReportTemplateBinding, type ReportTemplateBindings } from "../../entities/report-template/models";
import { useCommandFeedback } from "../../shared/lib/command-feedback";
import { AsyncStateNotice } from "../../shared/ui/AsyncStateNotice";
import { LoadingSkeleton } from "../../shared/ui/LoadingSkeleton";
import { useUnsavedChanges } from "../../shared/ui/useUnsavedChanges";
import { BindingPhaseSection, type PhaseDraft, type RowError } from "./BindingPhaseSection";
import { describeTemplateFailure, isConflictError, type ReportTemplateAccess } from "./workspace";
import styles from "./TemplateBindingsPanel.module.css";

type Draft = Record<ReportPhase, PhaseDraft>;
let rowSequence = 0;
const nextRowId = () => `binding-row-${++rowSequence}`;

const toDraft = (bindings: ReportTemplateBinding[]): Draft => Object.fromEntries(reportPhases.map((phase) => [phase, {
  defaultTemplateId: bindings.find((binding) => binding.phase === phase && binding.courseId === null)?.templateId ?? "",
  courses: bindings.filter((binding) => binding.phase === phase && binding.courseId !== null)
    .map((binding) => ({ rowId: nextRowId(), courseId: binding.courseId!, templateId: binding.templateId })),
}])) as Draft;

const toBindings = (draft: Draft): ReportTemplateBinding[] => reportPhases.flatMap((phase) => [
  ...(draft[phase].defaultTemplateId ? [{ phase, courseId: null, templateId: draft[phase].defaultTemplateId }] : []),
  ...draft[phase].courses.map((row) => ({ phase, courseId: row.courseId || null, templateId: row.templateId })),
]);
const signature = (bindings: ReportTemplateBinding[]) => JSON.stringify(bindings.map(({ phase, courseId, templateId }) => [phase, courseId, templateId]).sort());
const leavesTab = (from: Location, to: Location) => from.pathname !== to.pathname || new URLSearchParams(from.search).get("tab") !== new URLSearchParams(to.search).get("tab");

/** Campus default and course-specific templates per phase, replaced as one set with the campus-wide version. */
export function TemplateBindingsPanel({ access }: { access: ReportTemplateAccess }) {
  const { bindings, templates } = access.query;
  const save = access.commands.saveBindings;
  const { activate } = bindings;
  useEffect(() => { activate(); }, [activate]);
  if ((bindings.error && !bindings.data) || (templates.error && !templates.loaded)) {
    const retry = () => { if (bindings.error) bindings.retry(); if (templates.error) templates.retry(); };
    return <AsyncStateNotice error={bindings.error ?? templates.error} isLoading={false} isPending={false} onRetry={retry} message="적용 범위를 불러오지 못했어요." />;
  }
  if (!bindings.data || !templates.loaded) return <LoadingSkeleton label="리포트 적용 범위를 불러오는 중" rows={3} />;
  return <BindingsEditor server={bindings.data} access={access} save={save} />;
}

function BindingsEditor({ server, access, save }: { server: ReportTemplateBindings; access: ReportTemplateAccess; save: ReportTemplateAccess["commands"]["saveBindings"] }) {
  const { templates, bindings } = access.query;
  const serverSignature = signature(server.bindings);
  const [draft, setDraft] = useState<Draft>(() => toDraft(server.bindings));
  const adopted = useRef(serverSignature);
  const local = signature(toBindings(draft));
  const dirty = local !== serverSignature;
  const { rememberField } = useUnsavedChanges(dirty, leavesTab);
  const [errors, setErrors] = useState<Record<string, RowError>>({});
  const [failure, setFailure] = useState<{ message: string; conflict: boolean } | null>(null);
  const feedback = useCommandFeedback();

  // 다른 관리자의 변경을 다시 읽었을 때 고치지 않은 상태라면 최신 값으로 바꾸고, 고친 내용은 그대로 둔다.
  useEffect(() => {
    if (adopted.current === serverSignature) return;
    const untouched = local === adopted.current || local === serverSignature;
    adopted.current = serverSignature;
    if (untouched) setDraft(toDraft(server.bindings));
  }, [local, server.bindings, serverSignature]);

  const published = useMemo(() => templates.data.filter((template) => template.publishedRevision !== null && !template.archived), [templates.data]);

  const submit = async () => {
    const nextErrors: Record<string, RowError> = {};
    for (const phase of reportPhases) for (const row of draft[phase].courses) {
      if (!row.courseId) (nextErrors[row.rowId] ??= {}).courseId = "과정을 골라 주세요.";
      if (!row.templateId) (nextErrors[row.rowId] ??= {}).templateId = "템플릿을 골라 주세요.";
    }
    setErrors(nextErrors);
    const firstInvalid = Object.entries(nextErrors)[0];
    if (firstInvalid) {
      document.getElementById(`${firstInvalid[0]}-${firstInvalid[1].courseId ? "course" : "template"}`)?.focus();
      setFailure({ message: "고르지 않은 과정이나 템플릿이 있어요. 표시한 칸을 채운 뒤 저장해 주세요.", conflict: false });
      return;
    }
    setFailure(null);
    try { await save.execute({ version: server.version, bindings: toBindings(draft) }); } catch (cause) {
      const message = describeTemplateFailure(cause, "bindings");
      if (message) { feedback?.handled(cause); setFailure({ message, conflict: isConflictError(cause) }); }
    }
  };

  const update = (phase: ReportPhase, next: PhaseDraft) => {
    setDraft((current) => ({ ...current, [phase]: next }));
    if (failure && !failure.conflict) setFailure(null);
    if (Object.keys(errors).length) setErrors({});
  };

  return <div className={styles.panel} onFocusCapture={rememberField}>
    <p className={styles.intro}>과정을 지정하지 않은 수업은 캠퍼스 기본 템플릿으로 리포트를 만들어요. 저장한 뒤 새로 만드는 리포트부터 적용되고, 이미 만든 리포트는 바뀌지 않아요.</p>
    {bindings.error && <AsyncStateNotice error={bindings.error} isLoading={false} isPending={false} onRetry={bindings.retry} message="최신 적용 범위나 과정 목록을 다시 불러오지 못했어요." />}
    <div className={styles.phases}>
      {reportPhases.map((phase) => <BindingPhaseSection key={phase} phase={phase} draft={draft[phase]} errors={errors}
        templates={published.filter((template) => template.phase === phase)} allTemplates={templates.data} courses={bindings.courses}
        onChange={(next) => update(phase, next)}
        onAddRow={() => update(phase, { ...draft[phase], courses: [...draft[phase].courses, { rowId: nextRowId(), courseId: "", templateId: "" }] })} />)}
    </div>
    {/* 마지막 유형까지 고친 뒤에도 위로 돌아가지 않도록 저장 동작을 화면 아래에 붙여 둔다. */}
    <div className={styles.actions}>
      {failure && <div className={styles.failure} role="alert"><p>{failure.message}</p></div>}
      <div className={styles.actionRow}>
        <p>{dirty ? "저장하지 않은 변경이 있어요." : "저장한 적용 범위와 같아요."}</p>
        <button className="primary-button" type="button" disabled={!dirty || save.isPending} onClick={submit}>{save.isPending ? "저장하는 중…" : "적용 범위 저장"}</button>
      </div>
    </div>
  </div>;
}
