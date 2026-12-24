import { ArrowLeft, Eye, Plus } from "lucide-react";
import { useEffect, useId, useMemo, useRef, useState } from "react";
import type { Location } from "react-router-dom";
import { createReportBlock, reportBlockTypeInfo, reportPhaseLabels, reportRevisionStatusLabels, revisionWithObjectParticle } from "../../entities/report-template/config";
import { reportBlockTypes, type ReportBlockType, type ReportTemplateDetail, type ReportTemplateSection } from "../../entities/report-template/models";
import { hasReportSchemaErrors, mapReportSchemaFieldErrors, reportBlockFields, validateReportSections, type ReportSchemaErrors } from "../../entities/report-template/lib/schema-validation";
import { useCommandFeedback } from "../../shared/lib/command-feedback";
import { IconButton } from "../../shared/ui/IconButton";
import { StatusBadge } from "../../shared/ui/StatusBadge";
import { useConfirmation } from "../../shared/ui/useConfirmation";
import { useUnsavedChanges } from "../../shared/ui/useUnsavedChanges";
import { blockFieldId } from "./BlockSettingsFields";
import { moveButtonId, TemplateBlockItem } from "./TemplateBlockItem";
import { TemplatePreviewModal } from "./TemplatePreviewModal";
import { TemplateVersionHistory } from "./TemplateVersionHistory";
import { useTemplateDraft } from "./useTemplateDraft";
import { describeTemplateFailure, fieldErrorsOf, isConflictError, type ReportTemplateAccess } from "./workspace";
import styles from "./TemplateEditor.module.css";

type View = "draft" | number;
const blockName = (section: ReportTemplateSection) => section.label.trim() || (section.type ? reportBlockTypeInfo[section.type].label : "블록");
// 다른 화면·탭으로 가거나 다른 템플릿을 고르면 막는다. 주소에 template이 없으면 목록의 첫 템플릿을 연다.
const leavesEditor = (templateId: string, fallbackId: string | null) => (from: Location, to: Location) => {
  const a = new URLSearchParams(from.search); const b = new URLSearchParams(to.search);
  return from.pathname !== to.pathname || a.get("tab") !== b.get("tab") || (b.get("template") ?? fallbackId) !== templateId;
};

/** Mount with `key={template id}` so switching templates starts from that template's server draft. */
export function TemplateEditor({ detail, commands, onBack, fallbackId }: {
  detail: ReportTemplateDetail;
  /** Template the screen opens when the address names none. */
  fallbackId: string | null;
  commands: Pick<ReportTemplateAccess["commands"], "saveDraft" | "publish">;
  onBack: () => void;
}) {
  const { template, versions } = detail;
  const draft = useTemplateDraft(detail);
  const { rememberField } = useUnsavedChanges(draft.dirty && !template.archived, leavesEditor(template.id, fallbackId));
  const confirm = useConfirmation();
  const feedback = useCommandFeedback();
  const published = versions.find((version) => version.status === "PUBLISHED") ?? null;
  const [view, setView] = useState<View>(() => draft.sections ? "draft" : published?.revision ?? versions[0]?.revision ?? "draft");
  const effective: View = view === "draft" && !draft.sections ? published?.revision ?? versions[0]?.revision ?? "draft" : view;
  const shown = effective === "draft" ? null : versions.find((version) => version.revision === effective) ?? null;
  const editing = effective === "draft" && !!draft.sections && !template.archived;
  const sections = effective === "draft" ? draft.sections ?? [] : shown?.schema.sections ?? [];
  const [open, setOpen] = useState<Set<string>>(() => new Set());
  const [showErrors, setShowErrors] = useState(false);
  const [serverErrors, setServerErrors] = useState<ReportSchemaErrors | null>(null);
  const [failure, setFailure] = useState<{ message: string; conflict: boolean } | null>(null);
  const [announcement, setAnnouncement] = useState("");
  const [addType, setAddType] = useState<ReportBlockType>("TEXT");
  const [previewing, setPreviewing] = useState(false);
  const pendingFocus = useRef<string | null>(null);
  const id = useId();
  const clientErrors = useMemo(() => validateReportSections(draft.sections ?? []), [draft.sections]);

  useEffect(() => {
    if (!pendingFocus.current) return;
    document.getElementById(pendingFocus.current)?.focus();
    pendingFocus.current = null;
  });

  const errorsFor = (key: string) => editing ? { ...(showErrors ? clientErrors.blocks[key] : undefined), ...serverErrors?.blocks[key] } : {};
  const toggle = (key: string) => setOpen((current) => { const next = new Set(current); if (next.has(key)) next.delete(key); else next.add(key); return next; });

  const change = (index: number, section: ReportTemplateSection) => {
    draft.update((current) => current.map((item, at) => at === index ? section : item));
    if (serverErrors?.blocks[section.key]) setServerErrors((current) => current && { ...current, blocks: { ...current.blocks, [section.key]: {} } });
    if (failure && !failure.conflict) setFailure(null);
  };
  const move = (index: number, direction: "up" | "down") => {
    const target = direction === "up" ? index - 1 : index + 1;
    const section = sections[index];
    draft.update((current) => { const next = [...current]; [next[index], next[target]] = [next[target], next[index]]; return next; });
    const atEdge = target === 0 || target === sections.length - 1;
    pendingFocus.current = moveButtonId(section.key, atEdge ? (direction === "up" ? "down" : "up") : direction);
    setAnnouncement(`${blockName(section)} 블록을 ${target + 1}번째로 옮겼어요.`);
  };
  const remove = (index: number) => {
    const section = sections[index];
    draft.update((current) => current.filter((_, at) => at !== index));
    pendingFocus.current = `${id}-add`;
    setAnnouncement(`${blockName(section)} 블록을 뺐어요. 저장해야 반영돼요.`);
  };
  const add = () => {
    const block = createReportBlock(addType, sections.map((section) => section.key));
    draft.update((current) => [...current, block]);
    setOpen((current) => new Set(current).add(block.key));
    pendingFocus.current = blockFieldId(block.key, "label");
    setAnnouncement(`${blockName(block)} 블록을 ${sections.length + 1}번째에 넣었어요.`);
  };

  const revealFirstError = (errors: ReportSchemaErrors) => {
    const section = sections.find((item) => Object.keys(errors.blocks[item.key] ?? {}).length > 0);
    if (!section) return;
    const field = reportBlockFields.find((name) => errors.blocks[section.key]?.[name]) ?? "label";
    setOpen((current) => new Set(current).add(section.key));
    pendingFocus.current = blockFieldId(section.key, field === "block" ? "label" : field);
  };
  const fail = (cause: unknown, subject: "save" | "publish") => {
    const message = describeTemplateFailure(cause, subject);
    if (!message) return;
    feedback?.handled(cause);
    setFailure({ message, conflict: isConflictError(cause) });
  };

  const save = async () => {
    if (!draft.sections || commands.saveDraft.isPending) return;
    const errors = validateReportSections(draft.sections);
    if (hasReportSchemaErrors(errors)) {
      setShowErrors(true);
      revealFirstError(errors);
      const count = Object.keys(errors.blocks).length;
      setFailure({ message: errors.general ?? `확인할 블록이 ${count}개 있어요. 표시한 입력칸을 고친 뒤 저장해 주세요.`, conflict: false });
      return;
    }
    setFailure(null); setServerErrors(null);
    const sent = draft.sections;
    try {
      const saved = await commands.saveDraft.execute({ templateId: template.id, version: template.version, schema: { sections: sent } });
      draft.acceptSaved(sent, saved);
      setShowErrors(false);
    } catch (cause) {
      const fieldErrors = fieldErrorsOf(cause);
      const mapped = fieldErrors ? mapReportSchemaFieldErrors(fieldErrors, sent) : null;
      if (mapped) { setServerErrors(mapped); revealFirstError(mapped); }
      fail(cause, "save");
      if (mapped?.general) setFailure({ message: mapped.general, conflict: false });
    }
  };

  const publish = async () => {
    const revision = draft.serverDraft?.revision;
    if (!revision || draft.dirty || commands.publish.isPending) return;
    const accepted = await confirm({
      title: `${revisionWithObjectParticle(revision)} 게시할까요?`,
      description: `게시한 버전은 고칠 수 없어요. 이 템플릿을 적용한 ${reportPhaseLabels[template.phase]} 리포트 중 새로 만드는 리포트부터 쓰이고, 이미 만든 리포트는 바뀌지 않아요.`,
      confirmLabel: "게시",
      destructive: false,
    });
    if (!accepted) return;
    setFailure(null);
    try { await commands.publish.execute({ templateId: template.id, revision, expectedVersion: template.version }); setView(revision); } catch (cause) { fail(cause, "publish"); }
  };

  const startNewVersion = async () => {
    if (!published || commands.saveDraft.isPending) return;
    setFailure(null);
    try {
      await commands.saveDraft.execute({ templateId: template.id, version: template.version, schema: published.schema, startsNewVersion: true });
      setView("draft");
    } catch (cause) { fail(cause, "save"); }
  };

  const draftLabel = draft.serverDraft ? `v${draft.serverDraft.revision} 초안` : "저장하지 않은 초안";
  const viewLabel = effective === "draft" ? draftLabel : shown ? `v${shown.revision} ${reportRevisionStatusLabels[shown.status]}` : "";
  // 저장할 변경이 있으면 초안 저장이, 없으면 누를 수 있는 게시가 주 동작이다.
  const saveFirst = draft.dirty || !draft.serverDraft;
  const canStartNewVersion = !template.archived && !draft.sections && !!published && shown?.status === "PUBLISHED";

  return <section className={styles.editor} aria-labelledby={`${id}-title`} onFocusCapture={rememberField}>
    <header className={styles.header}>
      <div className={styles.heading}>
        <IconButton className={styles.back} label="템플릿 목록으로" onClick={onBack}><ArrowLeft aria-hidden="true" size={18} /></IconButton>
        <div className={styles.titleBlock}>
          <h2 id={`${id}-title`}>{template.name}</h2>
          <p>{reportPhaseLabels[template.phase]} 리포트</p>
        </div>
        <div className={styles.badges}>
          {template.archived && <StatusBadge status="보관됨" tone="neutral" />}
          <StatusBadge status={published ? `게시 v${published.revision}` : "게시 전"} tone={published ? "done" : "neutral"} />
          {draft.serverDraft && <StatusBadge status={`초안 v${draft.serverDraft.revision}`} tone="progress" />}
        </div>
      </div>
      <div className={styles.toolbar}>
        <label className={styles.version}>
          <span>보는 버전</span>
          <select value={String(effective)} onChange={(event) => setView(event.target.value === "draft" ? "draft" : Number(event.target.value))}>
            {draft.sections && <option value="draft">{draftLabel}{draft.dirty ? " (저장 안 함)" : ""}</option>}
            {versions.filter((version) => version.status !== "DRAFT").map((version) => <option key={version.id} value={version.revision}>v{version.revision} {reportRevisionStatusLabels[version.status]}</option>)}
          </select>
        </label>
        <div className={styles.actions}>
          <button className="ghost-button" type="button" disabled={!sections.length} onClick={() => setPreviewing(true)}><Eye aria-hidden="true" size={16} />미리보기</button>
          {editing && <>
            <button className={saveFirst ? "ghost-button" : "primary-button"} type="button" disabled={draft.dirty || !draft.serverDraft || commands.publish.isPending} aria-describedby={draft.dirty ? `${id}-publish-hint` : undefined} onClick={publish}>{commands.publish.isPending ? "게시하는 중…" : "게시"}</button>
            <button className={saveFirst ? "primary-button" : "ghost-button"} type="button" disabled={!draft.dirty || commands.saveDraft.isPending} onClick={save}>{commands.saveDraft.isPending ? "저장하는 중…" : "초안 저장"}</button>
          </>}
          {canStartNewVersion && <button className="primary-button" type="button" disabled={commands.saveDraft.isPending} onClick={startNewVersion}><Plus aria-hidden="true" size={16} />새 버전 만들기</button>}
        </div>
      </div>
      {editing && draft.dirty && <p className={styles.hint} id={`${id}-publish-hint`}>저장하지 않은 변경이 있어요. 초안을 저장한 뒤 게시할 수 있어요.</p>}
    </header>

    {failure && <div className={styles.failure} role="alert"><p>{failure.conflict && template.archived ? "다른 관리자가 이 템플릿을 보관해서 고친 내용을 저장할 수 없어요." : failure.message}</p></div>}
    {template.archived && <p className={styles.notice}>보관한 템플릿이라 고칠 수 없어요.</p>}
    {!template.archived && !editing && draft.sections && <p className={styles.notice}>
      <span>{shown?.status === "RETIRED" ? "이전 게시본" : "게시한 버전"}은 고칠 수 없어요. 고치는 중인 {draftLabel}이 있어요.</span>
      <button className="ghost-button" type="button" onClick={() => setView("draft")}>초안 보기</button>
    </p>}
    {canStartNewVersion && <p className={styles.notice}>게시한 버전은 고칠 수 없어요. 새 버전을 만들어 고친 뒤 다시 게시해 주세요.</p>}
    {!template.archived && !editing && !draft.sections && shown?.status === "RETIRED" && <p className={styles.notice}>이전에 게시했던 버전이에요. 이 버전으로는 새 리포트를 만들지 않아요.</p>}

    <ol className={styles.blocks} aria-label={`${viewLabel} 블록 순서`}>
      {sections.map((section, index) => <TemplateBlockItem key={section.key} section={section} index={index} total={sections.length}
        open={open.has(section.key)} readOnly={!editing} errors={errorsFor(section.key)} onToggle={() => toggle(section.key)}
        onChange={(next) => change(index, next)} onMove={(direction) => move(index, direction)} onRemove={() => remove(index)} />)}
    </ol>

    {editing && <div className={styles.addRow}>
      <label htmlFor={`${id}-add`}>추가할 블록</label>
      <div className={styles.addControls}>
        <select id={`${id}-add`} value={addType} aria-describedby={`${id}-add-hint`} onChange={(event) => setAddType(event.target.value as ReportBlockType)}>
          {reportBlockTypes.map((type) => <option key={type} value={type}>{reportBlockTypeInfo[type].label}</option>)}
        </select>
        <button className="ghost-button" type="button" onClick={add}><Plus aria-hidden="true" size={16} />블록 추가</button>
      </div>
      <p className={styles.hint} id={`${id}-add-hint`}>{reportBlockTypeInfo[addType].description}</p>
    </div>}

    <TemplateVersionHistory versions={versions} />
    <p className="sr-only" aria-live="polite">{announcement}</p>
    {previewing && <TemplatePreviewModal name={template.name} revisionLabel={viewLabel} sections={sections} onClose={() => setPreviewing(false)} />}
  </section>;
}
