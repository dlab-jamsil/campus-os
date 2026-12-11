import { useEffect, useMemo, useRef, useState } from "react";
import { MessageSquareText, Send } from "lucide-react";
import type { MessageTargetType, MessageChannelPolicy } from "../../entities/messages/message-models";
import { useActionFeedback } from "../../shared/ui/useActionFeedback";
import { brand } from "../../shared/config/brand";
import type { MessagesPageProps } from "./message-page-types";
import { policyLabels, policyDescriptions } from "./message-labels";
import styles from "./MessagesPage.module.css";
const targetLabels: Record<MessageTargetType, string> = { STUDENT: "선택 학생", CUSTOM: "선택 학생·보호자", CLASS: "수업 전체", ABSENT_STUDENTS: "결석 학생", ALL: "캠퍼스 전체" };
// randomUUID needs a secure context and a recent browser; an idempotency key only has to be unique per attempt.
const randomPart = () => typeof globalThis.crypto?.randomUUID === "function" ? globalThis.crypto.randomUUID() : `${Math.random().toString(36).slice(2)}${Math.random().toString(36).slice(2)}`;
const nextKey = () => `web-${Date.now()}-${randomPart()}`;
export function MessageComposer({ templates, students, classes, sessions, query = "", isPending, onSend, initialTemplateId, onSent }: Pick<MessagesPageProps, "templates" | "students" | "classes" | "sessions" | "query" | "isPending" | "onSend"> & { initialTemplateId: string; onSent: () => void }) {
  const feedback = useActionFeedback();
  const [previewOpen, setPreviewOpen] = useState(false);
  const submitting = useRef(false);
  const [selectedInstructor, setSelectedInstructor] = useState("all");
  const [title, setTitle] = useState(""); const [targetType, setTargetType] = useState<MessageTargetType>("STUDENT");
  const [templateId, setTemplateId] = useState(initialTemplateId); const [content, setContent] = useState(""); const [scheduledAt, setScheduledAt] = useState("");
  const [variables, setVariables] = useState<Record<string, string>>({});
  const [studentIds, setStudentIds] = useState<string[]>([]); const [classId, setClassId] = useState(""); const [sessionId, setSessionId] = useState("");
  const idempotencyRef = useRef("");
  if (!idempotencyRef.current) idempotencyRef.current = nextKey();
  const normalizedQuery = query.trim().toLowerCase();
  const instructors = useMemo(() => [...new Set(students.flatMap((student) => student.instructorNames))].sort((a, b) => a.localeCompare(b, "ko")), [students]);
  const visibleStudents = students.filter((student) => (selectedInstructor === "all" || student.instructorNames.includes(selectedInstructor)) && (!normalizedQuery || `${student.label} ${student.meta ?? ""} ${student.instructorNames.join(" ")}`.toLowerCase().includes(normalizedQuery)));

  const selectedTemplate = templates.find((template) => template.id === templateId) ?? null;
  const [policy, setPolicy] = useState<MessageChannelPolicy>("SMS_ONLY");
  const [fallback, setFallback] = useState("");
  useEffect(() => { setPolicy(selectedTemplate?.channel === "ALIMTALK" && selectedTemplate.alimtalkSendable ? selectedTemplate.defaultChannelPolicy ?? "ALIMTALK_FIRST" : "SMS_ONLY"); setFallback(selectedTemplate?.fallbackContent ?? ""); }, [selectedTemplate]);
  const hasClassContext = targetType === "CLASS" || targetType === "ABSENT_STUDENTS";
  const requiresClassContext = Object.values(selectedTemplate?.variableBindings ?? {}).some(field => field === "SEMESTER_NAME" || field === "CLASS_NAME");
  const selectedCount = targetType === "CUSTOM" || targetType === "STUDENT" ? studentIds.length : null;
  const variableNames = [...new Set([...(selectedTemplate?.variables ?? []), ...Array.from((selectedTemplate?.content ?? "").matchAll(/#\{([^}]+)\}|\{\{\s*([^}]+?)\s*\}\}/g)).map(match => match[1] ?? match[2]), ...Array.from(fallback.matchAll(/#\{([^}]+)\}/g)).map(match => match[1])])].filter(name => !selectedTemplate?.variableBindings?.[name] && !["student", "guardian", "학생이름", "보호자이름", ...(hasClassContext ? ["학기", "수업명"] : [])].includes(name));
  const previewText = (text: string) => text.replace(/#\{([^}]+)\}|\{\{\s*([^}]+?)\s*\}\}/g, (match, first: string, second: string) => variables[first ?? second] || match);
  const targetValid = (targetType === "STUDENT" || targetType === "CUSTOM") ? studentIds.length > 0 : targetType === "CLASS" ? Boolean(classId) : targetType === "ABSENT_STUDENTS" ? Boolean(sessionId) : true;
  const scheduleValid = !scheduledAt || new Date(scheduledAt).getTime() > Date.now();
  const valid = Boolean((!requiresClassContext || hasClassContext) && (selectedTemplate?.channel !== "ALIMTALK" || (fallback.trim() && (policy === "SMS_ONLY" || selectedTemplate.alimtalkSendable))) && title.trim() && targetValid && scheduleValid && (templateId || content.trim()) && variableNames.every((name) => variables[name]?.trim()));
  const submit = async () => {
    if (submitting.current || isPending || !valid || !previewOpen) return;
    submitting.current = true;
    try { await onSend({ idempotencyKey: idempotencyRef.current, channelPolicy: policy, purpose: "INFORMATIONAL", ...(selectedTemplate?.channel === "ALIMTALK" ? { fallbackContent: fallback } : {}), title, targetType, templateId: templateId || null, variables, content: templateId ? null : content, scheduledAt: scheduledAt ? new Date(scheduledAt).toISOString() : null, classId: targetType === "CLASS" ? classId : null, classSessionId: targetType === "ABSENT_STUDENTS" ? sessionId : null, recipients: targetType === "STUDENT" || targetType === "CUSTOM" ? studentIds.map((studentId) => ({ studentId })) : [] });
    idempotencyRef.current = nextKey(); setPreviewOpen(false); setTitle(""); setContent(""); setVariables({}); setStudentIds([]); setClassId(""); setSessionId(""); setScheduledAt(""); onSent();
    } finally { submitting.current = false; }
  };

 return <div className={styles.workspace}>{feedback.notice}
      <article className={`section-panel ${styles.recipients}`} aria-label="발송 대상">
        <div className={styles.sectionHeading}><h3>대상 선택</h3><span>{studentIds.length}명 선택</span></div>
        <label className={styles.wideField}><span>대상 조건</span><select disabled={isPending} onChange={(event) => { setTargetType(event.target.value as MessageTargetType); setPreviewOpen(false); }} value={targetType}>{Object.entries(targetLabels).map(([value, label]) => <option key={value} value={value}>{label}</option>)}</select></label>
        <label className={styles.wideField}><span>담당 선생님</span><select onChange={(event) => setSelectedInstructor(event.target.value)} value={selectedInstructor}><option value="all">전체 선생님</option>{instructors.map((name) => <option key={name}>{name}</option>)}</select></label>
        {(targetType === "STUDENT" || targetType === "CUSTOM") && <fieldset disabled={isPending} className={styles.choiceField}><legend>학생 선택</legend><div className={styles.choiceGrid}>{visibleStudents.map((student) => <label key={student.id}><input checked={studentIds.includes(student.id)} onChange={() => { setStudentIds((current) => current.includes(student.id) ? current.filter((id) => id !== student.id) : [...current, student.id]); setPreviewOpen(false); }} type="checkbox" /><span><strong>{student.label}</strong><em>{student.meta}</em></span></label>)}</div>{visibleStudents.length === 0 && <p>조건에 맞는 학생이 없습니다.</p>}</fieldset>}
        {targetType === "CLASS" && <label className={styles.wideField}><span>수업</span><select disabled={isPending} onChange={(event) => { setClassId(event.target.value); setPreviewOpen(false); }} value={classId}><option value="">수업 선택</option>{classes.map((item) => <option key={item.id} value={item.id}>{item.label}</option>)}</select></label>}
        {targetType === "ABSENT_STUDENTS" && <label className={styles.wideField}><span>결석자 기준 수업 회차</span><select disabled={isPending} onChange={(event) => { setSessionId(event.target.value); setPreviewOpen(false); }} value={sessionId}><option value="">수업 회차 선택</option>{sessions.map((item) => <option key={item.id} value={item.id}>{item.label}</option>)}</select></label>}
        <p className={styles.help}>수신 동의와 연락처는 발송을 접수할 때 확인합니다. 선택한 학생 수와 실제 수신자 수는 다를 수 있습니다.</p>
      </article>
      <article className={`section-panel ${styles.composer}`}>
      <div className={styles.sectionHeading}><div><h3>문자 작성</h3><span>대상과 내용을 확인한 뒤 발송하세요.</span></div></div>
      <fieldset disabled={isPending} className={styles.composeFields} onChange={() => setPreviewOpen(false)}>
      <div className={styles.formGrid}>
        <label><span>제목</span><input maxLength={150} onChange={(event) => setTitle(event.target.value)} value={title} /></label>
        <label><span>템플릿</span><select onChange={(event) => { setTemplateId(event.target.value); setVariables({}); }} value={templateId}><option value="">직접 작성</option>{templates.filter((template) => template.active && ["TEXT", "ALIMTALK"].includes(template.channel)).map((template) => <option key={template.id} value={template.id}>{template.name}</option>)}</select></label>
        <label><span>예약 시각</span><input onChange={(event) => setScheduledAt(event.target.value)} type="datetime-local" value={scheduledAt} /></label>
      </div>
      <fieldset className={styles.policies}><legend>보내는 방법</legend>{(["ALIMTALK_FIRST", "ALIMTALK_ONLY", "SMS_ONLY"] as const).map(value => <label key={value}><input type="radio" name="channelPolicy" value={value} checked={policy === value} disabled={value !== "SMS_ONLY" && !selectedTemplate?.alimtalkSendable} onChange={() => setPolicy(value)} /><span><strong>{policyLabels[value]}</strong><small>{policyDescriptions[value]}</small></span></label>)}</fieldset>
      {selectedTemplate?.channel === "ALIMTALK" && !selectedTemplate.alimtalkSendable && <p className={styles.help}>아직 알림톡으로 보낼 수 없습니다. 대체 문자를 확인하고 문자만 보낼 수 있어요.</p>}
      {!templateId && <label className={styles.wideField}><span>발송 내용</span><textarea maxLength={2000} onChange={(event) => setContent(event.target.value)} rows={5} value={content} /></label>}
      {templateId && <div className={styles.templatePreview}><MessageSquareText size={18} /><p>{selectedTemplate?.content}</p></div>}
      {selectedTemplate?.channel === "ALIMTALK" && <label className={styles.wideField}><span>대체 문자</span><textarea maxLength={2000} value={fallback} onChange={event => setFallback(event.target.value)} /><small>알림톡이 확정 실패했을 때 보낼 문자입니다. 문자만 선택해도 이 내용을 보냅니다.</small></label>}
      {variableNames.length > 0 && <div className={styles.formGrid}>{variableNames.map((name) => <label key={name}><span>변수 {name}</span><input maxLength={100} onChange={(event) => setVariables((current) => ({ ...current, [name]: event.target.value }))} value={variables[name] ?? ""} /></label>)}</div>}
      {requiresClassContext && !hasClassContext && <p role="alert">학기·수업 정보가 연결된 템플릿입니다. 수업 전체 또는 결석 학생 대상을 선택해 주세요.</p>}
      {!scheduleValid && <p className={styles.error} role="alert">예약 시각은 현재보다 이후여야 합니다.</p>}
      <span className={styles.help}>{(templateId ? selectedTemplate?.content ?? "" : content).length} / 2,000자</span>
      </fieldset>
      <button className="ghost-button" disabled={!valid || isPending} onClick={() => setPreviewOpen(true)} type="button">발송 내용 확인</button>
      {previewOpen && <section className={styles.sendPreview} aria-label="발송 전 확인">
        <strong>{brand.shortName} · {targetLabels[targetType]} · {title}</strong>
        <span>{targetType === "STUDENT" || targetType === "CUSTOM" ? students.filter((student) => studentIds.includes(student.id)).map((student) => student.label).join(" · ") : targetType === "CLASS" ? classes.find((item) => item.id === classId)?.label : targetType === "ABSENT_STUDENTS" ? sessions.find((item) => item.id === sessionId)?.label : "현재 캠퍼스의 활성 학생 대표 보호자"}</span>
        {selectedCount !== null && selectedCount >= 100 && <p role="status">선택한 대상이 {selectedCount}명입니다. 대상을 다시 확인해 주세요. 수신 동의 확인 후 실제 수신자 수는 달라질 수 있습니다.</p>}
        <span>{policyLabels[policy]}</span><p>{templateId ? previewText(policy === "SMS_ONLY" && selectedTemplate?.channel === "ALIMTALK" ? fallback : selectedTemplate?.content ?? "") : content}</p>{selectedTemplate?.channel === "ALIMTALK" && policy === "ALIMTALK_FIRST" && <p>대체 문자: {previewText(fallback)}</p>}
        {templateId && <small>학생·보호자 변수는 실제 수신자에 맞게 발송 시 적용됩니다.</small>}
        <span>{scheduledAt ? `${scheduledAt.replace("T", " ")} (현재 기기 시간대) 예약` : "즉시 발송"}</span>
        <button className="primary-button button-brand" disabled={!valid || isPending} onClick={() => void feedback.run(submit)} type="button"><Send aria-hidden="true" size={16} />{isPending ? "접수 중…" : scheduledAt ? "예약하기" : "발송 접수"}</button>
      </section>}
    </article>

</div>;
}
