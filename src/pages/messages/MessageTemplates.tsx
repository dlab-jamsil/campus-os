import { needsReport, alimtalkVariableLabel, studentFieldLabels, templateVariablePattern, templateVariableNames } from "../../entities/messages/message-template-variables";
import { Pencil, Plus } from "lucide-react";
import { IconButton } from "../../shared/ui/IconButton";
import { useState } from "react";
import type { MessageTemplate } from "../../entities/messages/message-models";
import { useActionFeedback } from "../../shared/ui/useActionFeedback";
import { useConfirmation } from "../../shared/ui/useConfirmation";
import { FilterChip } from "../../shared/ui/FilterChip";
import { StatusBadge } from "../../shared/ui/StatusBadge";
import { TemplateEditor } from "./TemplateEditor";
import { TemplateBinding } from "./TemplateBinding";
import type { MessagesPageProps } from "./message-page-types";
import { channelLabels, labelOf, providerStatusLabels, policyLabels } from "./message-labels";
import styles from "./MessageTemplates.module.css";

export function MessageTemplates(props: MessagesPageProps & { onUse: (id: string) => void }) {
  const [selected, setSelected] = useState<string | null>(null);
  const [filter, setFilter] = useState("all");
  const [editing, setEditing] = useState<MessageTemplate | null | undefined>(undefined);
  const feedback = useActionFeedback();
  const confirm = useConfirmation();
  const [showArchived, setShowArchived] = useState(false);
  // 보관: hidden from lists and sending but kept with its history. 삭제: removed for good.
  const archivedCount = props.templates.filter(item => !item.active).length;
  const visible = props.templates.filter(item => (showArchived || item.active) && (filter === "all" || item.channel === filter || item.providerBinding?.status === filter));
  const template = visible.find(item => item.id === selected) ?? visible[0] ?? null;
  const archive = async (target: MessageTemplate) => {
    const confirmed = await confirm({ title: "템플릿을 보관할까요?", description: `‘${target.name}’ 템플릿이 목록과 새 발송의 템플릿 선택에서 숨겨집니다. 발송 기록은 그대로 남고, 보관된 템플릿 포함 보기에서 다시 사용할 수 있습니다.`, confirmLabel: "보관", destructive: false });
    if (confirmed) await feedback.run(() => props.onArchiveTemplate({ id: target.id, version: target.version }));
  };
  const remove = async (target: MessageTemplate) => {
    const confirmed = await confirm({ title: "템플릿을 삭제할까요?", description: `‘${target.name}’ 템플릿을 완전히 지웁니다. 삭제하면 되돌릴 수 없습니다. 발송에 쓴 적이 있는 템플릿은 삭제할 수 없으니 보관해 두세요.`, confirmLabel: "삭제" });
    if (confirmed && await feedback.run(() => props.onDeleteTemplate({ id: target.id }))) setSelected(null);
  };
  const canEdit = template?.active === true && template.channel !== "UNRECOGNIZED" && (template?.channel !== "ALIMTALK" || props.canManageBindings);
  return <div className={styles.templates}>
    {feedback.notice}
    <div className={styles.toolbar}><div><h3>문자 템플릿</h3><p>템플릿을 저장하거나 연결해도 메시지는 발송되지 않습니다.</p></div><div className={styles.actions}><button className="primary-button" type="button" onClick={() => setEditing(null)}><Plus aria-hidden="true" size={18} /> 템플릿 추가</button></div></div>
    <div className={styles.filters}><label className={styles.filter}>템플릿 보기<select value={filter} onChange={event => setFilter(event.target.value)}><option value="all">전체</option><option value="ALIMTALK">알림톡</option><option value="TEXT">문자</option><option value="PENDING">심사 중</option><option value="REJECTED">반려됨</option></select></label><FilterChip count={archivedCount || undefined} onClick={() => setShowArchived(value => !value)} pressed={showArchived}>보관된 템플릿 포함</FilterChip></div>
    <div className={styles.split}><div className={styles.list} aria-label="템플릿 목록">{visible.map(item => <button type="button" key={item.id} aria-pressed={template?.id === item.id} onClick={() => setSelected(item.id)}><strong>{item.name}</strong><span>{labelOf(channelLabels, item.channel)}{item.channel === "ALIMTALK" || item.active ? " · " : ""}{item.channel === "ALIMTALK" ? labelOf(providerStatusLabels, item.providerBinding?.status ?? "UNLINKED") : item.active ? "사용 중" : null}</span>{!item.active && <StatusBadge status="보관됨" tone="neutral" />}</button>)}{visible.length === 0 && <p className="empty-state">{!showArchived && archivedCount > 0 ? "조건에 맞는 템플릿이 없습니다. 보관된 템플릿 포함을 눌러 보관한 템플릿도 볼 수 있습니다." : "조건에 맞는 템플릿이 없습니다."}</p>}</div>
      {template && <article className={styles.detail}><div className={styles.toolbar}><div><h3>{template.name}</h3><p>{template.channel === "ALIMTALK" ? `${labelOf(providerStatusLabels, template.providerBinding?.status ?? "UNLINKED")} · ${template.providerBinding?.revision ?? 1}차` : template.channel === "TEXT" ? "문자 템플릿" : `${labelOf(channelLabels, template.channel)} 템플릿`}</p></div>{template.active && needsReport(template.variableBindings) ? <span>공개 리포트에서 보내기</span> : template.active ? <button className="ghost-button" disabled={!["TEXT", "ALIMTALK"].includes(template.channel)} type="button" onClick={() => props.onUse(template.id)}>이 템플릿으로 작성</button> : <StatusBadge status="보관됨" tone="neutral" />}</div>
        <TemplateContent template={template} />
        {template.channel === "ALIMTALK" && <details key={template.id}>
          <summary data-disclosure="">뿌리오 심사</summary>
          <ProviderContent template={template} />
          <TemplateBinding key={`${template.id}-${template.providerBinding?.version}`} template={template} canManage={props.canManageBindings} isPending={props.isPending} onBind={props.onBindTemplate} onLoadEvents={props.onLoadBindingEvents} />
        </details>}
        {canEdit && <div className={styles.actions}><IconButton label="내용 수정" type="button" onClick={() => setEditing(template)}><Pencil aria-hidden="true" size={18} /></IconButton><button className="ghost-button" disabled={props.isPending} type="button" onClick={() => void archive(template)}>보관</button></div>}
        {!template.active && <div className={styles.archived}><p className={styles.help}>보관한 템플릿입니다. 목록과 새 발송에서 숨겨지며 발송 기록은 그대로 남아 있습니다.</p><div className={styles.actions}>{(template.channel !== "ALIMTALK" || props.canManageBindings) && template.channel !== "UNRECOGNIZED" && <button className="ghost-button" disabled={props.isPending} type="button" onClick={() => void feedback.run(() => props.onRestoreTemplate({ id: template.id, version: template.version }))}>다시 사용</button>}{props.canManageBindings && <button className="danger-button" disabled={props.isPending} type="button" onClick={() => void remove(template)}>삭제</button>}</div></div>}
      </article>}
    </div>
    {editing !== undefined && <TemplateEditor mode={editing ? "edit" : "new"} template={editing} canManageBindings={props.canManageBindings} isPending={props.isPending} onClose={() => setEditing(undefined)} onSave={async input => { if (editing) await props.onUpdateTemplate({ ...input, id: editing.id, active: editing.active, version: editing.version }); else await props.onCreateTemplate(input); }} onImport={props.onImportTemplate} />}
  </div>;
}
const examples = {
  STUDENT_NAME: "샘플학생01", GUARDIAN_NAME: "샘플보호자01", SEMESTER_NAME: "봄학기",
  CLASS_NAME: "파이썬 기초", PARENT_CODE: "확인번호", FEEDBACK_PREVIEW: "반복문을 익혔어요.",
  REPORT_LINK: "리포트 링크",
};

function variableInfo(template: MessageTemplate, key: string) {
  const field = template.variableBindings?.[key]
    ?? (["student", "학생이름"].includes(key) ? "STUDENT_NAME"
      : ["guardian", "보호자이름"].includes(key) ? "GUARDIAN_NAME"
      : key === "parentCode" ? "PARENT_CODE" : key === "link" ? "REPORT_LINK" : undefined);
  if (field) return { label: studentFieldLabels[field], example: examples[field] };
  const number = /^\[\*(\d+)\*\]$/.exec(key)?.[1];
  if (number) return { label: `직접 입력 ${number}`, example: `입력값 ${number}` };
  return { label: key.startsWith("[*") ? "직접 입력" : key, example: "발송할 때 입력" };
}

function TemplateContent({ template }: { template: MessageTemplate }) {
  if (template.channel !== "ALIMTALK") return <section><h4>문자 원문</h4><p className={styles.body}>{template.content}</p></section>;
  const codeOnly = template.content.includes("#{parentCode}") || Object.values(template.variableBindings ?? {}).includes("PARENT_CODE");
  const fallback = template.defaultChannelPolicy === "ALIMTALK_ONLY" ? "" : template.fallbackContent ?? "";
  const names = templateVariableNames(true, template.content, fallback);
  const preview = template.content.replace(templateVariablePattern(true), (token, name) => variableInfo(template, name ?? token).example);
  return <section>
    <h4>알림톡 예시</h4>
    <p className={styles.body}>{preview}</p>
    {names.map(key => {
      const { label, example } = variableInfo(template, key);
      return <p key={key} className={styles.help}>{label} → 예: {example}</p>;
    })}
    <p className={styles.help}>{codeOnly ? "공통 버튼 · 보호자 확인번호 · 알림톡만 발송"
      : "기본 발송 방법 · " + labelOf(policyLabels, template.defaultChannelPolicy ?? "ALIMTALK_FIRST")}</p>
  </section>;
}

function ProviderContent({ template }: { template: MessageTemplate }) {
  const contentNames = templateVariableNames(true, template.content);
  const fallback = template.defaultChannelPolicy === "ALIMTALK_ONLY" ? "" : template.fallbackContent ?? "";
  const names = templateVariableNames(true, template.content, fallback);
  return <section>
    <h4>알림톡 원문</h4><p className={styles.body}>{template.content}</p>
    {fallback && <><h4>대체 문자</h4><p className={styles.body}>{fallback}</p></>}
    {names.map(key => <p key={key} className={styles.help}>{alimtalkVariableLabel(key, contentNames)} · {variableInfo(template, key).label}</p>)}
  </section>;
}
