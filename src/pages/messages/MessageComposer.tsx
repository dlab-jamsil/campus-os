import { useEffect, useId, useMemo, useRef, useState } from "react";
import { MessageSquareText, Send } from "lucide-react";
import type { MessageTargetType, MessageChannelPolicy } from "../../entities/messages/message-models";
import { emptyTargetConditions, hasTargetConditions, initialTargetSelection, matchTargetStudents, selectedTargetIds, summarizeTargetConditions, targetConditionOptions, type MessageTargetConditions, type TargetSelection } from "../../entities/messages/message-target-filter";
import { MAX_MESSAGE_RECIPIENTS, PRIMARY_ONLY_NOTICE, recipientScopeLabels, type GuardianScope } from "../../entities/messages/message-guardian-recipients";
import { MessageTargetPicker } from "./MessageTargetPicker";
import { useGuardianRecipientPlan } from "./useGuardianRecipientPlan";
import { AsyncStateNotice } from "../../shared/ui/AsyncStateNotice";
import { useActionFeedback } from "../../shared/ui/useActionFeedback";
import { brand } from "../../shared/config/brand";
import type { MessagesPageProps } from "./message-page-types";
import { policyLabels, policyDescriptions, targetTypeLabels } from "./message-labels";
import styles from "./MessagesPage.module.css";
// CUSTOM is the same server path as STUDENT; new campaigns always use STUDENT and history shows both as 학생 선택.
const composeTargets = [["STUDENT", "학생 선택(보호자에게 발송)"], ["CLASS", targetTypeLabels.CLASS], ["ABSENT_STUDENTS", targetTypeLabels.ABSENT_STUDENTS], ["ALL", targetTypeLabels.ALL]] as const;
const previewNameLimit = 20;
// randomUUID needs a secure context and a recent browser; an idempotency key only has to be unique per attempt.
const randomPart = () => typeof globalThis.crypto?.randomUUID === "function" ? globalThis.crypto.randomUUID() : `${Math.random().toString(36).slice(2)}${Math.random().toString(36).slice(2)}`;
const nextKey = () => `web-${Date.now()}-${randomPart()}`;
export function MessageComposer({ templates, students, onLoadGuardians, studentsLoading, studentsError, onRetryStudents, classes, sessions, isPending, onSend, initialTemplateId, onSent }: Pick<MessagesPageProps, "templates" | "students" | "studentsLoading" | "studentsError" | "onRetryStudents" | "onLoadGuardians" | "classes" | "sessions" | "isPending" | "onSend"> & { initialTemplateId: string; onSent: () => void }) {
  const feedback = useActionFeedback();
  const missingId = useId();
  const [previewOpen, setPreviewOpen] = useState(false);
  const submitting = useRef(false);
  const [title, setTitle] = useState(""); const [targetType, setTargetType] = useState<MessageTargetType>("STUDENT");
  const [templateId, setTemplateId] = useState(initialTemplateId); const [content, setContent] = useState(""); const [scheduledAt, setScheduledAt] = useState("");
  const [variables, setVariables] = useState<Record<string, string>>({});
  const [conditions, setConditions] = useState<MessageTargetConditions>(emptyTargetConditions); const [selection, setSelection] = useState<TargetSelection>(initialTargetSelection);
  const [classId, setClassId] = useState(""); const [sessionId, setSessionId] = useState(""); const [guardianScope, setGuardianScope] = useState<GuardianScope>("primary");
  const idempotencyRef = useRef("");
  if (!idempotencyRef.current) idempotencyRef.current = nextKey();
  const matched = useMemo(() => matchTargetStudents(students, conditions), [students, conditions]);
  const studentIds = useMemo(() => selectedTargetIds(matched, conditions, selection), [matched, conditions, selection]);
  const excludedCount = selection.matchAll && hasTargetConditions(conditions) ? matched.length - studentIds.length : 0;
  const conditionSummary = useMemo(() => summarizeTargetConditions(conditions, targetConditionOptions(students), excludedCount), [conditions, students, excludedCount]);
  const selectedStudents = useMemo(() => { const ids = new Set(studentIds); return students.filter(student => ids.has(student.id)); }, [students, studentIds]);
  const selectedNames = selectedStudents.map(student => student.name);
  const isStudentTarget = targetType === "STUDENT" || targetType === "CUSTOM";
  const guardians = useGuardianRecipientPlan(previewOpen && isStudentTarget, guardianScope, selectedStudents, onLoadGuardians);
  const guardianPlan = isStudentTarget ? guardians.plan : null;
  const recipientsWithinLimit = !guardianPlan || guardianPlan.guardianCount <= MAX_MESSAGE_RECIPIENTS;
  const recipientsReady = !isStudentTarget || Boolean(guardianPlan && guardianPlan.recipients.length > 0 && recipientsWithinLimit);

  const selectedTemplate = templates.find((template) => template.id === templateId) ?? null;
  const [policy, setPolicy] = useState<MessageChannelPolicy>("SMS_ONLY");
  const [fallback, setFallback] = useState("");
  useEffect(() => { setPolicy(selectedTemplate?.channel === "ALIMTALK" && selectedTemplate.alimtalkSendable ? selectedTemplate.defaultChannelPolicy ?? "ALIMTALK_FIRST" : "SMS_ONLY"); setFallback(selectedTemplate?.fallbackContent ?? ""); }, [selectedTemplate]);
  const hasClassContext = targetType === "CLASS" || targetType === "ABSENT_STUDENTS";
  const requiresClassContext = Object.values(selectedTemplate?.variableBindings ?? {}).some(field => field === "SEMESTER_NAME" || field === "CLASS_NAME");
  const selectedCount = isStudentTarget ? studentIds.length : null;
  const variableNames = [...new Set([...(selectedTemplate?.variables ?? []), ...Array.from((selectedTemplate?.content ?? "").matchAll(/#\{([^}]+)\}|\{\{\s*([^}]+?)\s*\}\}/g)).map(match => match[1] ?? match[2]), ...Array.from(fallback.matchAll(/#\{([^}]+)\}/g)).map(match => match[1])])].filter(name => !selectedTemplate?.variableBindings?.[name] && !["student", "guardian", "학생이름", "보호자이름", ...(hasClassContext ? ["학기", "수업명"] : [])].includes(name));
  const previewText = (text: string) => text.replace(/#\{([^}]+)\}|\{\{\s*([^}]+?)\s*\}\}/g, (match, first: string, second: string) => variables[first ?? second] || match);
  const targetValid = isStudentTarget ? studentIds.length > 0 : targetType === "CLASS" ? Boolean(classId) : targetType === "ABSENT_STUDENTS" ? Boolean(sessionId) : true;
  const scheduleValid = !scheduledAt || new Date(scheduledAt).getTime() > Date.now();
  // Each entry names what still blocks 발송 내용 확인, so the disabled button explains itself.
  const missing = [
    !title.trim() && "제목",
    !targetValid && (isStudentTarget ? "받을 학생" : targetType === "CLASS" ? "수업" : "결석자 기준 수업 회차"),
    requiresClassContext && !hasClassContext && "대상(수업 전체 또는 결석 학생)",
    !templateId && !content.trim() && "발송 내용",
    selectedTemplate?.channel === "ALIMTALK" && !fallback.trim() && "대체 문자",
    selectedTemplate?.channel === "ALIMTALK" && policy !== "SMS_ONLY" && !selectedTemplate.alimtalkSendable && "보내는 방법(문자만)",
    ...variableNames.filter(name => !variables[name]?.trim()).map(name => `변수 ${name}`),
    !scheduleValid && "예약 시각(현재 이후)",
  ].filter((item): item is string => Boolean(item));
  const valid = missing.length === 0;
  const submit = async () => {
    if (submitting.current || isPending || !valid || !previewOpen || !recipientsReady) return;
    submitting.current = true;
    try { await onSend({ idempotencyKey: idempotencyRef.current, channelPolicy: policy, purpose: "INFORMATIONAL", ...(selectedTemplate?.channel === "ALIMTALK" ? { fallbackContent: fallback } : {}), title, targetType, templateId: templateId || null, variables, content: templateId ? null : content, scheduledAt: scheduledAt ? new Date(scheduledAt).toISOString() : null, classId: targetType === "CLASS" ? classId : null, classSessionId: targetType === "ABSENT_STUDENTS" ? sessionId : null, recipients: isStudentTarget ? guardianPlan?.recipients ?? [] : [] });
    idempotencyRef.current = nextKey(); setPreviewOpen(false); setTitle(""); setContent(""); setVariables({}); setConditions(emptyTargetConditions); setSelection(initialTargetSelection); setGuardianScope("primary"); setClassId(""); setSessionId(""); setScheduledAt(""); onSent();
    } finally { submitting.current = false; }
  };

 return <div className={styles.workspace}>{feedback.notice}
      <article className={`section-panel ${styles.recipients}`} aria-label="발송 대상">
        <div className={styles.sectionHeading}><h3>대상 선택</h3>{selectedCount !== null && <span>{selectedCount}명 선택</span>}</div>
        <label className={styles.wideField}><span>대상 조건</span><select disabled={isPending} onChange={(event) => { setTargetType(event.target.value as MessageTargetType); setPreviewOpen(false); }} value={targetType}>{composeTargets.map(([value, label]) => <option key={value} value={value}>{label}</option>)}</select></label>
        {isStudentTarget ? <fieldset className={styles.recipientScope} disabled={isPending}><legend>받는 사람</legend>{(["primary", "all"] as const).map(scope => <label key={scope}><input checked={guardianScope === scope} name="guardianScope" onChange={() => { setGuardianScope(scope); setPreviewOpen(false); }} type="radio" />{recipientScopeLabels[scope]}</label>)}<small>{guardianScope === "primary" ? "학생마다 대표 보호자 한 명에게 보냅니다." : "학생마다 등록된 보호자 모두에게 보냅니다. 같은 번호는 한 번만 보냅니다."}</small></fieldset>
          : <p className={styles.recipientNotice}>{PRIMARY_ONLY_NOTICE}. {targetTypeLabels[targetType]} 대상은 학생마다 대표 보호자 한 명에게만 보낼 수 있습니다.</p>}
        {isStudentTarget && <MessageTargetPicker conditions={conditions} disabled={isPending} error={studentsError} isLoading={studentsLoading} onConditionsChange={next => { setConditions(next); setPreviewOpen(false); }} onRetry={onRetryStudents} onSelectionChange={next => { setSelection(next); setPreviewOpen(false); }} selection={selection} students={students} />}
        {targetType === "ALL" && <p className={styles.help} role="status">{studentsLoading ? "재원생 수를 확인하는 중입니다." : studentsError ? "재원생 수를 확인하지 못했습니다. 발송은 접수할 때 서버가 대상을 정합니다." : `재원생 ${students.length}명의 대표 보호자에게 보냅니다. 목록에서 고르지 않습니다.`}</p>}
        {targetType === "CLASS" && <label className={styles.wideField}><span>수업</span><select disabled={isPending} onChange={(event) => { setClassId(event.target.value); setPreviewOpen(false); }} value={classId}><option value="">수업 선택</option>{classes.map((item) => <option key={item.id} value={item.id}>{item.label}</option>)}</select></label>}
        {targetType === "ABSENT_STUDENTS" && <label className={styles.wideField}><span>결석자 기준 수업 회차</span><select disabled={isPending} onChange={(event) => { setSessionId(event.target.value); setPreviewOpen(false); }} value={sessionId}><option value="">수업 회차 선택</option>{sessions.map((item) => <option key={item.id} value={item.id}>{item.label}</option>)}</select></label>}
        <p className={styles.help}>수신 동의와 연락처는 발송을 접수할 때 확인합니다. 선택한 학생 수와 실제 수신자 수는 다를 수 있습니다.</p>
      </article>
      <article className={`section-panel ${styles.composer}`}>
      <div className={styles.sectionHeading}><h3>문자 작성</h3></div>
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
      <div className={styles.confirmRow}>
        <button aria-describedby={!valid && !isPending ? missingId : undefined} className="ghost-button" disabled={!valid || isPending} onClick={() => setPreviewOpen(true)} type="button">발송 내용 확인</button>
        {!valid && !isPending && <p className={styles.missing} id={missingId}>확인하려면 채워 주세요: {missing.join(" · ")}</p>}
      </div>
      {previewOpen && <section className={styles.sendPreview} aria-label="발송 전 확인">
        <strong>{brand.shortName} · {targetTypeLabels[targetType]} · {title}</strong>
        <dl className={styles.previewFacts}>
          {isStudentTarget && <><div><dt>조건</dt><dd>{conditionSummary}</dd></div><div><dt>학생</dt><dd>{studentIds.length}명</dd></div></>}
          <div><dt>받는 사람</dt><dd>{!isStudentTarget ? "각 학생의 대표 보호자" : guardians.loading ? "등록된 보호자를 확인하는 중…" : guardianPlan ? `${guardianScope === "primary" ? "대표 보호자" : "등록된 보호자"} ${guardianPlan.guardianCount}명${guardianPlan.missingStudentCount > 0 ? ` (보호자 미등록 학생 ${guardianPlan.missingStudentCount}명 제외)` : ""}` : "-"}</dd></div>
        </dl>
        {isStudentTarget && guardians.error && <AsyncStateNotice error={guardians.error} isLoading={false} isPending={false} message="등록된 보호자를 확인하지 못했습니다." onRetry={guardians.retry} />}
        {!recipientsWithinLimit && <p className={styles.error} role="alert">한 번에 보낼 수 있는 보호자는 {MAX_MESSAGE_RECIPIENTS}명까지입니다. 대상을 나눠 보내 주세요.</p>}
        <span>{isStudentTarget ? `${selectedNames.slice(0, previewNameLimit).join(" · ")}${selectedNames.length > previewNameLimit ? ` 외 ${selectedNames.length - previewNameLimit}명` : ""}` : targetType === "CLASS" ? classes.find((item) => item.id === classId)?.label : targetType === "ABSENT_STUDENTS" ? sessions.find((item) => item.id === sessionId)?.label : studentsLoading || studentsError ? "현재 캠퍼스의 재원생 대표 보호자" : `재원생 ${students.length}명의 대표 보호자`}</span>
        {selectedCount !== null && selectedCount >= 100 && <p role="status">선택한 대상이 {selectedCount}명입니다. 대상을 다시 확인해 주세요. 수신 동의 확인 후 실제 수신자 수는 달라질 수 있습니다.</p>}
        <span>{policyLabels[policy]}</span><p>{templateId ? previewText(policy === "SMS_ONLY" && selectedTemplate?.channel === "ALIMTALK" ? fallback : selectedTemplate?.content ?? "") : content}</p>{selectedTemplate?.channel === "ALIMTALK" && policy === "ALIMTALK_FIRST" && <p>대체 문자: {previewText(fallback)}</p>}
        {templateId && <small>학생·보호자 변수는 실제 수신자에 맞게 발송 시 적용됩니다.</small>}
        <span>{scheduledAt ? `${scheduledAt.replace("T", " ")} (현재 기기 시간대) 예약` : "즉시 발송"}</span>
        <button className="primary-button button-brand" disabled={!valid || isPending || !recipientsReady} onClick={() => void feedback.run(submit)} type="button"><Send aria-hidden="true" size={16} />{isPending ? "접수 중…" : scheduledAt ? "예약하기" : "발송 접수"}</button>
      </section>}
    </article>

</div>;
}
