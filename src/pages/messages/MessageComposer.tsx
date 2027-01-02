import { StudentSearchSelect } from "../../shared/ui/StudentSearchSelect";
import { studentLabels } from "../../entities/student/student-label";
import { useUnsavedChanges } from "../../shared/ui/useUnsavedChanges";
import { useCallback, useEffect, useId, useMemo, useRef, useState } from "react";
import { MessageSquareText, Send } from "lucide-react";
import type { MessageTargetType, MessageChannelPolicy } from "../../entities/messages/message-models";
import { emptyTargetConditions, hasTargetConditions, initialTargetSelection, matchTargetStudents, selectedTargetIds, summarizeTargetConditions, targetConditionOptions, type MessageTargetConditions, type TargetSelection } from "../../entities/messages/message-target-filter";
import { MAX_MESSAGE_RECIPIENTS, PRIMARY_ONLY_NOTICE, recipientScopeLabels, type GuardianScope } from "../../entities/messages/message-guardian-recipients";
import { needsReport, automaticVariableNames, templateVariableNames, templateVariablePattern, variableValue } from "../../entities/messages/message-template-variables";
import { MessageTargetPicker } from "./MessageTargetPicker";
import { MessageDraftAssistant } from "../../features/ai-assist/MessageDraftAssistant";
import { LMS_MAX_BYTES, messageBytes, messageTypeOf } from "../../entities/messages/message-length";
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
// 글자 수 옆의 byte·단문/장문 판정. 서버와 같은 규칙의 근사치이며 발송 가능 여부는 서버가 정한다.
const lengthLabel = (text: string) => { const bytes = messageBytes(text); if (!text) return "0 / 2,000자"; return `${text.length.toLocaleString("ko-KR")} / 2,000자 · ${bytes.toLocaleString("ko-KR")}byte · ${bytes > LMS_MAX_BYTES ? "장문 최대 2,000byte를 넘었어요" : messageTypeOf(bytes) === "SMS" ? "단문(SMS)" : "장문(LMS)"}`; };
export function MessageComposer({ templates, students, onLoadGuardians, studentsLoading, studentsError, onRetryStudents, classes, sessions, isPending, onSend, assist, active, templateId, setTemplateId, onSent }: Pick<MessagesPageProps, "assist" | "templates" | "students" | "studentsLoading" | "studentsError" | "onRetryStudents" | "onLoadGuardians" | "classes" | "sessions" | "isPending" | "onSend"> & { active: boolean; templateId: string; setTemplateId: (id: string) => void; onSent: () => void }) {
  const feedback = useActionFeedback();
  const missingId = useId();
  const [previewOpen, setPreviewOpen] = useState(false);
  const recipients = useRef<HTMLElement>(null);
  const submitting = useRef(false);
  const [title, setTitle] = useState(""); const [targetType, setTargetType] = useState<MessageTargetType>("STUDENT");
  const [content, setContent] = useState(""); const [scheduledAt, setScheduledAt] = useState("");
  const [variables, setVariables] = useState<Record<string, string>>({});
  const [studentVariableNames, setStudentVariableNames] = useState<string[]>([]);
  const [studentValues, setStudentValues] = useState<Record<string, Record<string, string>>>({});
  const [previewStudentId, setPreviewStudentId] = useState("");
  const [conditions, setConditions] = useState<MessageTargetConditions>(emptyTargetConditions); const [selection, setSelection] = useState<TargetSelection>(initialTargetSelection);
  const [classId, setClassId] = useState(""); const [sessionId, setSessionId] = useState(""); const [guardianScope, setGuardianScope] = useState<GuardianScope>("primary");
  const { rememberField } = useUnsavedChanges(Boolean(
    title || content || scheduledAt || templateId || targetType !== "STUDENT" || guardianScope !== "primary" ||
    classId || sessionId || hasTargetConditions(conditions) || selection.excluded.size || selection.picked.size
  ), (from, to) => from.pathname !== to.pathname); // 문자 탭 이동은 작성 화면을 그대로 두므로 막지 않는다.
  const idempotencyRef = useRef("");
  if (!idempotencyRef.current) idempotencyRef.current = nextKey();
  const matched = useMemo(() => matchTargetStudents(students, conditions), [students, conditions]);
  const studentIds = useMemo(() => selectedTargetIds(matched, conditions, selection), [matched, conditions, selection]);
  const excludedCount = selection.matchAll && hasTargetConditions(conditions) ? matched.length - studentIds.length : 0;
  const conditionSummary = useMemo(() => summarizeTargetConditions(conditions, targetConditionOptions(students), excludedCount), [conditions, students, excludedCount]);
  const selectedStudents = useMemo(() => { const ids = new Set(studentIds); return students.filter(student => ids.has(student.id)); }, [students, studentIds]);
  const rosterLabel = useMemo(() => studentLabels(students), [students]);
  const nameCounts = new Map<string, number>();
  for (const student of selectedStudents) nameCounts.set(student.name, (nameCounts.get(student.name) ?? 0) + 1);
  const studentLabel = (student: typeof selectedStudents[number]) => {
    const label = rosterLabel(student).text;
    return label === student.name && (nameCounts.get(student.name) ?? 0) > 1 ? `${label} · ${student.grade}` : label;
  };
  const selectedNames = selectedStudents.map(studentLabel);
  const isStudentTarget = targetType === "STUDENT" || targetType === "CUSTOM";
  const guardians = useGuardianRecipientPlan(previewOpen && isStudentTarget, guardianScope, selectedStudents, onLoadGuardians);
  const guardianPlan = isStudentTarget ? guardians.plan : null;
  const recipientsWithinLimit = !guardianPlan || guardianPlan.guardianCount <= MAX_MESSAGE_RECIPIENTS;
  const recipientsReady = !isStudentTarget || Boolean(guardianPlan && guardianPlan.recipients.length > 0 && recipientsWithinLimit);

  const availableTemplates = templates.filter(template => template.active && !needsReport(template.variableBindings) && ["TEXT", "ALIMTALK"].includes(template.channel));
  const selectedTemplate = availableTemplates.find(template => template.id === templateId) ?? null;
  const unavailableTemplate = Boolean(templateId && !selectedTemplate);
  const withCode = selectedTemplate?.channel === "ALIMTALK" && selectedTemplate.content.includes("#{parentCode}");
  const [policy, setPolicy] = useState<MessageChannelPolicy>("SMS_ONLY");
  const [fallback, setFallback] = useState("");
  useEffect(() => { setPolicy(withCode ? "ALIMTALK_ONLY" : selectedTemplate?.channel === "ALIMTALK" && selectedTemplate.alimtalkSendable ? selectedTemplate.defaultChannelPolicy ?? "ALIMTALK_FIRST" : "SMS_ONLY"); setFallback(selectedTemplate?.fallbackContent ?? ""); }, [selectedTemplate, withCode]);
  const hasClassContext = targetType === "CLASS" || targetType === "ABSENT_STUDENTS";
  const requiresClassContext = Object.values(selectedTemplate?.variableBindings ?? {}).some(field => field === "SEMESTER_NAME" || field === "CLASS_NAME");
  const selectedCount = isStudentTarget ? studentIds.length : null;
  const alimtalk = selectedTemplate?.channel === "ALIMTALK";
  const templateUsesAlimtalk = alimtalk && policy !== "SMS_ONLY";
  const variableNames = templateVariableNames(alimtalk,
    !alimtalk || templateUsesAlimtalk ? selectedTemplate?.content ?? "" : "",
    alimtalk && policy !== "ALIMTALK_ONLY" ? fallback : "",
  ).filter(name => !(withCode && name === "parentCode") && !Object.prototype.hasOwnProperty.call(selectedTemplate?.variableBindings ?? {}, name) && !automaticVariableNames.includes(name));
  const individualNames = variableNames.filter(name => studentVariableNames.includes(name));
  const commonNames = variableNames.filter(name => !studentVariableNames.includes(name));
  const personalized = individualNames.length > 0;
  const recipientStudentIds = new Set(guardianPlan?.recipients.map(recipient => recipient.studentId));
  const previewStudents = selectedStudents.filter(student => recipientStudentIds.has(student.id));
  const previewStudent = previewStudents.find(student => student.id === previewStudentId) ?? previewStudents[0];
  const missingStudentCount = personalized ? selectedStudents.filter(student =>
    individualNames.some(name => !variableValue(studentValues[student.id], name).trim())).length : 0;
  const previewText = (source: string) => source.replace(templateVariablePattern(alimtalk), (match, name: string = match) => {
    if (withCode && name === "parentCode") return "******";
    if (personalized && previewStudent && (["student", "학생이름"].includes(name) || selectedTemplate?.variableBindings?.[name] === "STUDENT_NAME")) return previewStudent.name;
    return (individualNames.includes(name) && previewStudent
      ? variableValue(studentValues[previewStudent.id], name)
      : variableValue(variables, name)) || match;
  });
  useEffect(() => {
    if (!active) setPreviewOpen(false);
  }, [active]);
  useEffect(() => {
    setVariables({});
    setStudentVariableNames([]);
    setStudentValues({});
    setPreviewStudentId("");
  }, [templateId]);
  const targetValid = isStudentTarget ? studentIds.length > 0 : targetType === "CLASS" ? classes.some(item => item.id === classId) : targetType === "ABSENT_STUDENTS" ? sessions.some(item => item.id === sessionId) : true;
  const policyDescriptionId = useId();
  const scheduleErrorId = useId();
  const deadline = scheduledAt ? new Date(scheduledAt).getTime() : Infinity;
  const [, refreshClock] = useState(0);
  const scheduleInput = useRef<HTMLInputElement>(null);
  const sendButton = useRef<HTMLButtonElement>(null);
  const expireSchedule = useCallback(() => {
    if (sendButton.current === document.activeElement) scheduleInput.current?.focus();
    refreshClock(value => value + 1);
  }, []);
  const scheduleValid = deadline > Date.now();
  useEffect(() => {
    if (!active || !scheduledAt || !scheduleValid) return;
    let timer: number;
    const checkTime = () => {
      const remaining = deadline - Date.now();
      if (remaining <= 0) expireSchedule();
      else timer = window.setTimeout(checkTime, Math.min(remaining, 2_147_483_647));
    };
    checkTime();
    return () => window.clearTimeout(timer);
  }, [active, deadline, expireSchedule, scheduledAt, scheduleValid]);
  // Each entry names what still blocks 발송 내용 확인, so the disabled button explains itself.
  const missing = [
    !title.trim() && "제목",
    !targetValid && (isStudentTarget ? "받을 학생" : targetType === "CLASS" ? "수업" : "결석자 기준 수업 회차"),
    requiresClassContext && !hasClassContext && "대상(수업 전체 또는 결석 학생)",
    unavailableTemplate && "사용 가능한 템플릿",
    !templateId && !content.trim() && "발송 내용",
    alimtalk && policy !== "ALIMTALK_ONLY" && !fallback.trim() && "대체 문자",
    selectedTemplate?.channel === "ALIMTALK" && policy !== "SMS_ONLY" && !selectedTemplate.alimtalkSendable && (withCode ? "알림톡 템플릿 승인" : "보내는 방법(문자만)"),
    ...commonNames.filter(name => !variableValue(variables, name).trim()),
    personalized && !isStudentTarget && "대상(학생 선택)",
    missingStudentCount > 0 && `학생별 입력 누락(${missingStudentCount}명)`,
  ].filter((item): item is string => Boolean(item));
  const valid = scheduleValid && missing.length === 0;
  const confirmationHints = [missing.length && missingId, !scheduleValid && scheduleErrorId].filter(Boolean).join(" ");
  const submit = async () => {
    if (submitting.current || isPending || !valid || !previewOpen || !recipientsReady) return;
    if (deadline <= Date.now()) {
      expireSchedule();
      return;
    }
    submitting.current = true;
    const valuesFor = (names: string[], values: Record<string, string> | undefined) =>
      Object.fromEntries(names.map(name => [name, variableValue(values, name)]));
    try {
      await onSend({
        idempotencyKey: idempotencyRef.current, channelPolicy: policy, purpose: "INFORMATIONAL",
        ...(alimtalk && policy !== "ALIMTALK_ONLY" ? { fallbackContent: fallback } : {}),
        title, targetType, templateId: templateId || null, variables: valuesFor(commonNames, variables),
        ...(personalized ? { studentVariables: Object.fromEntries(previewStudents.map(student =>
          [student.id, valuesFor(individualNames, studentValues[student.id])])) } : {}),
        content: templateId ? null : content,
        scheduledAt: scheduledAt ? new Date(scheduledAt).toISOString() : null,
        classId: targetType === "CLASS" ? classId : null,
        classSessionId: targetType === "ABSENT_STUDENTS" ? sessionId : null,
        recipients: guardianPlan?.recipients ?? [],
      });
      onSent();
    } finally { submitting.current = false; }
  };

 return <div className={styles.workspace} onFocusCapture={rememberField}>{feedback.notice}
      <article className={`section-panel ${styles.recipients}`} ref={recipients} tabIndex={-1} aria-label="발송 대상">
        <div className={styles.sectionHeading}><h3>대상 선택</h3>{selectedCount !== null && <span>{selectedCount}명 선택</span>}</div>
        <label className={styles.wideField}><span>대상 조건</span><select disabled={isPending} onChange={(event) => { setTargetType(event.target.value as MessageTargetType); setPreviewOpen(false); }} value={targetType}>{composeTargets.map(([value, label]) => <option key={value} value={value}>{label}</option>)}</select></label>
        {isStudentTarget ? <fieldset className={styles.recipientScope} disabled={isPending}><legend>받는 사람</legend>{(["primary", "all"] as const).map(scope => <label key={scope}><input checked={guardianScope === scope} name="guardianScope" onChange={() => { setGuardianScope(scope); setPreviewOpen(false); }} type="radio" />{recipientScopeLabels[scope]}</label>)}<small>{guardianScope === "primary" ? "학생마다 대표 보호자 한 명에게 보냅니다." : "학생마다 등록된 보호자 모두에게 보냅니다."}{guardianScope === "all" && !personalized && " 같은 번호는 한 번만 보냅니다."}</small>{personalized && <small>같은 번호가 여러 학생의 보호자로 등록돼 있으면 학생마다 따로 보냅니다.</small>}</fieldset>
          : <p className={styles.recipientNotice}>{PRIMARY_ONLY_NOTICE}. {targetTypeLabels[targetType]} 대상은 학생마다 대표 보호자 한 명에게만 보낼 수 있습니다.</p>}
        {isStudentTarget && <MessageTargetPicker studentLabel={rosterLabel} conditions={conditions} disabled={isPending} error={studentsError} isLoading={studentsLoading} onConditionsChange={next => { setConditions(next); setPreviewOpen(false); }} onRetry={onRetryStudents} onSelectionChange={next => { setSelection(next); setPreviewOpen(false); }} selection={selection} students={students} />}
        {targetType === "ALL" && <p className={styles.help} role="status">{studentsLoading ? "재원생 수를 확인하는 중입니다." : studentsError ? "재원생 수를 확인하지 못했습니다. 발송은 접수할 때 서버가 대상을 정합니다." : `재원생 ${students.length}명의 대표 보호자에게 보냅니다. 목록에서 고르지 않습니다.`}</p>}
        {targetType === "CLASS" && <label className={styles.wideField}><span>수업</span><select disabled={isPending} onChange={(event) => { setClassId(event.target.value); setPreviewOpen(false); }} value={classId}><option value="">수업 선택</option>{classes.map((item) => <option key={item.id} value={item.id}>{item.label}</option>)}</select></label>}
        {targetType === "ABSENT_STUDENTS" && <label className={styles.wideField}><span>결석자 기준 수업 회차</span><select disabled={isPending} onChange={(event) => { setSessionId(event.target.value); setPreviewOpen(false); }} value={sessionId}><option value="">수업 회차 선택</option>{sessions.map((item) => <option key={item.id} value={item.id}>{item.label}</option>)}</select></label>}
        <p className={styles.help}>수신 동의와 연락처는 발송을 접수할 때 확인합니다. 선택한 학생 수와 실제 수신자 수는 다를 수 있습니다.</p>
      </article>
      <article className={`section-panel ${styles.composer}`}>
      <div className={styles.sectionHeading}><h3>문자 작성</h3></div>
      {isStudentTarget && studentIds.length > 0 && <div className={styles.sectionHeading}>
        <span>선택한 학생 {studentIds.length}명, {guardianScope === "primary" ? "대표 보호자" : "등록된 보호자 모두"}</span>
        <button type="button" className="secondary-button" disabled={isPending} onClick={() => {
          recipients.current?.focus({ preventScroll: true });
          recipients.current?.scrollIntoView({ block: "start" });
        }}>대상 변경</button>
      </div>}
      <fieldset disabled={isPending} className={styles.composeFields} onChange={() => setPreviewOpen(false)}>
      <div className={styles.formGrid}>
        <label><span>템플릿</span>
          <select onChange={event => setTemplateId(event.target.value)} value={templateId} aria-invalid={unavailableTemplate}>
            <option value="">직접 작성</option>
            {unavailableTemplate && <option disabled value={templateId}>사용할 수 없는 템플릿</option>}
            {availableTemplates.map(template => <option key={template.id} value={template.id}>{template.name}</option>)}
          </select>
        </label>
        <label><span>제목</span><input maxLength={150} onChange={(event) => setTitle(event.target.value)} value={title} /></label>
      </div>
      {!templateId && <label className={styles.wideField}><span>발송 내용</span><textarea maxLength={2000} onChange={(event) => setContent(event.target.value)} rows={5} value={content} /></label>}
      {/* 도우미 초안은 `본문에 넣기`로만 편집기에 들어간다. 발송은 아래 확인 단계를 그대로 거친다. */}
      {!templateId && <MessageDraftAssistant assist={assist} disabled={isPending} text={content} onInsert={next => { setContent(next); setPreviewOpen(false); }}><span>{lengthLabel(content)}</span></MessageDraftAssistant>}
      {selectedTemplate && <div className={styles.templatePreview}><MessageSquareText size={18} /><p>{selectedTemplate?.content}</p></div>}
      {!withCode && policy !== "ALIMTALK_ONLY" && selectedTemplate?.channel === "ALIMTALK" && <><label className={styles.wideField}><span>대체 문자</span><textarea maxLength={2000} value={fallback} onChange={event => setFallback(event.target.value)} /><small>알림톡이 확정 실패했을 때 보낼 문자입니다. 문자만 선택해도 이 내용을 보냅니다.</small></label>
        <MessageDraftAssistant key={selectedTemplate.id} assist={assist} disabled={isPending} target="대체 문자" templateId={selectedTemplate.id} text={fallback} onInsert={next => { setFallback(next); setPreviewOpen(false); }}><span>{lengthLabel(fallback)}</span></MessageDraftAssistant></>}
      {variableNames.length > 0 && <section className={styles.variableGroup} aria-label="직접 입력할 내용">
        <h4>직접 입력할 내용</h4>
        <div className={styles.formGrid}>{variableNames.map(name => <div className={styles.variableField} key={name}>
          {!individualNames.includes(name) && <label><span>{name} (공통)</span>
            <input maxLength={100} onChange={event => {
              const value = event.target.value;
              setVariables(current => ({ ...current, [name]: value }));
            }} value={variableValue(variables, name)} />
          </label>}
          {(isStudentTarget || individualNames.includes(name)) && <label className={styles.variableToggle}>
            <input checked={individualNames.includes(name)} type="checkbox" onChange={event => {
              const checked = event.target.checked;
              setStudentVariableNames(current => checked ? [...current, name] : current.filter(item => item !== name));
            }} />{name} 학생별로 입력
          </label>}
        </div>)}</div>
        {personalized && isStudentTarget && (selectedStudents.length === 0
          ? <p className={styles.help}>발송 대상에서 학생을 먼저 선택해 주세요.</p>
          : selectedStudents.map(student => <fieldset className={styles.studentVariableFields} key={student.id}>
            <legend>{studentLabel(student)}</legend>
            <small>{individualNames.filter(name => variableValue(studentValues[student.id], name).trim()).length} / {individualNames.length}개 입력</small>
            <div className={styles.formGrid}>{individualNames.map(name => <label key={name}>
              <span>{name}</span>
              <textarea maxLength={100} rows={2} value={variableValue(studentValues[student.id], name)} onChange={event => {
                const value = event.target.value;
                setStudentValues(current => ({ ...current, [student.id]: { ...current[student.id], [name]: value } }));
              }} />
            </label>)}</div>
          </fieldset>))}
      </section>}
      {requiresClassContext && !hasClassContext && <p role="alert">학기·수업 정보가 연결된 템플릿입니다. 수업 전체 또는 결석 학생 대상을 선택해 주세요.</p>}
      {templateId && <span className={styles.help}>{(selectedTemplate?.content ?? "").length} / 2,000자</span>}
      <fieldset className={styles.policies} aria-describedby={policyDescriptionId}>
        <legend>보내는 방법</legend>
        {(["ALIMTALK_FIRST", "ALIMTALK_ONLY", "SMS_ONLY"] as const).map(value => (
          <label key={value}>
            <input type="radio" name="channelPolicy" value={value} checked={policy === value}
              disabled={withCode || (value !== "SMS_ONLY" && !selectedTemplate?.alimtalkSendable)} onChange={() => setPolicy(value)} />
            <span>{policyLabels[value]}</span>
          </label>
        ))}
        <small id={policyDescriptionId}>{policyDescriptions[policy]}</small>
      </fieldset>
      {withCode && <p className={styles.help}>{selectedTemplate.alimtalkSendable ? "학생별 보호자 링크가 유효한 경우에만 보낼 수 있어요. 확인번호는 발송할 때 자동으로 입력됩니다." : "승인된 알림톡 템플릿을 선택해 주세요."}</p>}
      {!withCode && selectedTemplate?.channel === "ALIMTALK" && !selectedTemplate.alimtalkSendable && <p className={styles.help}>아직 알림톡으로 보낼 수 없습니다. 대체 문자를 확인하고 문자만 보낼 수 있어요.</p>}
      <div className={styles.formGrid}>
        <div className={styles.scheduleField}>
          <label><span>예약 시각</span><input ref={scheduleInput} aria-invalid={!scheduleValid} aria-describedby={!scheduleValid ? scheduleErrorId : undefined} onChange={(event) => setScheduledAt(event.target.value)} type="datetime-local" value={scheduledAt} /></label>
          {!scheduleValid && <span id={scheduleErrorId} className={styles.error} role="alert">현재보다 늦은 예약 시각을 선택해 주세요.</span>}
        </div>
      </div>
      </fieldset>
      <div className={styles.confirmRow}>
        <button aria-describedby={!valid && !isPending ? confirmationHints : undefined} className="ghost-button" disabled={!valid || isPending} onClick={() => setPreviewOpen(true)} type="button">발송 내용 확인</button>
        {missing.length > 0 && !isPending && <p className={styles.missing} id={missingId}>확인하려면 채워 주세요: {missing.join(" · ")}</p>}
      </div>
      {previewOpen && scheduleValid && <section className={styles.sendPreview} aria-label="발송 전 확인">
        <strong>{brand.shortName} · {targetTypeLabels[targetType]} · {title}</strong>
        <dl className={styles.previewFacts}>
          {isStudentTarget && <><div><dt>조건</dt><dd>{conditionSummary}</dd></div><div><dt>학생</dt><dd>{studentIds.length}명</dd></div></>}
          <div><dt>받는 사람</dt><dd>{!isStudentTarget ? "각 학생의 대표 보호자" : guardians.loading ? "등록된 보호자를 확인하는 중…" : guardianPlan ? `${guardianScope === "primary" ? "대표 보호자" : "등록된 보호자"} ${guardianPlan.guardianCount}명${guardianPlan.missingStudentCount > 0 ? ` (보호자 미등록 학생 ${guardianPlan.missingStudentCount}명 제외)` : ""}` : "-"}</dd></div>
        </dl>
        {isStudentTarget && guardians.error && <AsyncStateNotice error={guardians.error} isLoading={false} isPending={false} message="등록된 보호자를 확인하지 못했습니다." onRetry={guardians.retry} />}
        {!recipientsWithinLimit && <p className={styles.error} role="alert">한 번에 보낼 수 있는 보호자는 {MAX_MESSAGE_RECIPIENTS}명까지입니다. 대상을 나눠 보내 주세요.</p>}
        <span>{isStudentTarget ? `${selectedNames.slice(0, previewNameLimit).join(" · ")}${selectedNames.length > previewNameLimit ? ` 외 ${selectedNames.length - previewNameLimit}명` : ""}` : targetType === "CLASS" ? classes.find((item) => item.id === classId)?.label : targetType === "ABSENT_STUDENTS" ? sessions.find((item) => item.id === sessionId)?.label : studentsLoading || studentsError ? "현재 캠퍼스의 재원생 대표 보호자" : `재원생 ${students.length}명의 대표 보호자`}</span>
        {selectedCount !== null && selectedCount >= 100 && <p role="status">선택한 대상이 {selectedCount}명입니다. 대상을 다시 확인해 주세요. 수신 동의 확인 후 실제 수신자 수는 달라질 수 있습니다.</p>}
        {personalized && previewStudent && <label className={styles.wideField}><span>미리 볼 학생</span>
          <StudentSearchSelect ariaLabel="미리 볼 학생" listPlacement="inline" students={previewStudents.map(student => ({ id: student.id, name: studentLabel(student) }))} value={previewStudent.id} onChange={setPreviewStudentId} />
        </label>}
        <span>{policyLabels[policy]}</span>
        {(!personalized || previewStudent) && <p>{templateId ? previewText(alimtalk && policy === "SMS_ONLY" ? fallback : selectedTemplate?.content ?? "") : content}</p>}
        {alimtalk && policy === "ALIMTALK_FIRST" && (!personalized || previewStudent) && <p>대체 문자: {previewText(fallback)}</p>}
        {templateId && <small>수신자별 정보는 미리 보기에 없어도 발송할 때 자동으로 채워집니다.</small>}
        <span>{scheduledAt ? `${scheduledAt.replace("T", " ")} (현재 기기 시간대) 예약` : "즉시 발송"}</span>
        <button ref={sendButton} className="primary-button button-brand" disabled={!valid || isPending || !recipientsReady} onClick={() => void feedback.run(submit)} type="button"><Send aria-hidden="true" size={16} />{isPending ? "접수 중…" : scheduledAt ? "예약하기" : "발송 접수"}</button>
      </section>}
    </article>

</div>;
}
