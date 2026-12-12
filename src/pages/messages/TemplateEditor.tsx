import { useState } from "react";
import type { ImportAlimtalkInput, MessageChannelPolicy, MessageTemplate, MessageTemplateInput, MessageVariableField } from "../../entities/messages/message-models";
import { templateVariableNames } from "../../entities/messages/message-template-variables";
import { Modal } from "../../shared/ui/Modal";
import { useActionFeedback } from "../../shared/ui/useActionFeedback";
import { brand } from "../../shared/config/brand";
import { policyLabels } from "./message-labels";
import styles from "./MessageTemplates.module.css";

type Props = { mode: "new" | "edit" | "import"; template: MessageTemplate | null; canManageBindings: boolean; isPending: boolean; onClose: () => void; onSave: (input: MessageTemplateInput) => Promise<unknown>; onImport: (input: ImportAlimtalkInput) => Promise<unknown> };
export function TemplateEditor({ mode, template, canManageBindings, isPending, onClose, onSave, onImport }: Props) {
  const [name, setName] = useState(template?.name ?? ""); const [content, setContent] = useState(template?.content ?? "");
  const [channel, setChannel] = useState<MessageTemplateInput["channel"]>(template && template.channel !== "UNRECOGNIZED" ? template.channel : mode === "import" ? "ALIMTALK" : "TEXT");
  const [fallback, setFallback] = useState(template?.fallbackContent ?? ""); const [code, setCode] = useState("");
  const [policy, setPolicy] = useState<MessageChannelPolicy>(template?.defaultChannelPolicy ?? "ALIMTALK_FIRST");
  const [bindings, setBindings] = useState<Record<string, MessageVariableField>>(template?.variableBindings ?? {});
  const [confirmed, setConfirmed] = useState(false);
  const feedback = useActionFeedback();
  const alimtalk = channel === "ALIMTALK";
  const locked = alimtalk && ["PENDING", "APPROVED", "SUSPENDED"].includes(template?.providerBinding?.status ?? "");
  const contentVariables = templateVariableNames(alimtalk, content);
  const variables = alimtalk ? templateVariableNames(true, content, fallback) : contentVariables;
  const variableLimitExceeded = alimtalk && contentVariables.length > 8;
  const valid = name.trim() && content.trim() && (!alimtalk || (fallback.trim() && content.length <= 1000 && !variableLimitExceeded)) && (mode !== "import" || (/^[A-Za-z0-9_.:-]{1,100}$/.test(code) && confirmed));
  return <Modal title={mode === "import" ? "승인된 템플릿 가져오기" : mode === "edit" ? "템플릿 수정" : "새 템플릿"} onClose={onClose} dismissible={!isPending}>
    <form className={styles.editor} onSubmit={event => { event.preventDefault(); if (!valid || isPending) return; void feedback.run(async () => { if (mode === "import") await onImport({ name, content, fallbackContent: fallback, providerTemplateId: code, defaultChannelPolicy: policy }); else await onSave({ name, content, channel, ...(alimtalk ? { variableBindings: Object.fromEntries(Object.entries(bindings).filter(([key]) => variables.includes(key))), fallbackContent: fallback, defaultChannelPolicy: policy, purpose: "INFORMATIONAL" } : {}) }); onClose(); }); }}>
      {feedback.notice}<fieldset disabled={isPending}><div className={styles.fields}><label>이름<input maxLength={100} autoComplete="off" value={name} onChange={event => setName(event.target.value)} /></label><label>발송 채널<select name="templateChannel" value={channel} disabled={mode === "import" || Boolean(template?.providerBinding)} onChange={event => setChannel(event.target.value as MessageTemplateInput["channel"])}><option value="TEXT">문자</option>{canManageBindings && <option value="ALIMTALK">알림톡</option>}{template && !["TEXT", "ALIMTALK"].includes(template.channel) && <option value={template.channel}>{template.channel}</option>}</select></label></div>
      {locked && <p className={styles.notice}>심사 중이거나 승인된 원문은 바꿀 수 없습니다. 심사 결과를 기록하거나 수정본을 만든 뒤 편집해 주세요.</p>}
      <label>{alimtalk ? "알림톡 원문" : "문자 내용"}<textarea rows={6} maxLength={alimtalk ? 1000 : 2000} disabled={locked} value={content} onChange={event => setContent(event.target.value)} /></label>
      <p className={styles.help}>{alimtalk
        ? "알림톡에는 정보성 안내를 작성해 주세요. 변수는 #{학생이름}, #{휴원일}, #{학습내용}, #{잘한점}, #{다음목표}처럼 적습니다."
        : "문자 변수는 {{student}}, {{date}}, {{feedback}}처럼 영어·숫자·밑줄로 이름을 적습니다."} 학생과 보호자 이름은 자동으로 채워지며, 다른 변수는 발송할 때 공통 값이나 학생별 값으로 채울 수 있습니다.</p>
      {variableLimitExceeded && <p role="alert">알림톡 원문에는 서로 다른 변수를 8개까지 넣을 수 있습니다.</p>}
      {alimtalk && <><label>대체 문자 원문 (필수)<textarea rows={4} maxLength={2000} disabled={locked} value={fallback} onChange={event => setFallback(event.target.value)} /></label><label>기본 발송 방법<select value={policy} onChange={event => setPolicy(event.target.value as MessageChannelPolicy)}>{Object.entries(policyLabels).map(([value, label]) => <option key={value} value={value}>{label}</option>)}</select></label></>}
      {alimtalk && mode !== "import" && variables.filter(key => key !== "link").length > 0 && <section aria-label="학생 정보 연결"><h3>변수와 학생 정보 연결</h3><p className={styles.help}>연결한 정보는 발송할 때 자동으로 채웁니다. 학기·수업명은 수업, 출결 또는 리포트 발송에서 사용할 수 있습니다.</p>{variables.filter(key => key !== "link").map(key => <label key={key}>{`#{${key}}`}<select value={bindings[key] ?? ""} onChange={event => setBindings(current => { const next = { ...current }; if (event.target.value) next[key] = event.target.value as MessageVariableField; else delete next[key]; return next; })}><option value="">기본 변수 또는 직접 입력</option><option value="STUDENT_NAME">학생 이름</option><option value="GUARDIAN_NAME">보호자 이름</option><option value="SEMESTER_NAME">학기 이름</option><option value="CLASS_NAME">수업 이름</option></select></label>)}</section>}
      {mode === "import" && <><label>승인 코드<input maxLength={100} value={code} onChange={event => setCode(event.target.value.trim())} /></label><label className={styles.check}><input type="checkbox" checked={confirmed} onChange={event => setConfirmed(event.target.checked)} />뿌리오에서 승인된 코드와 원문을 그대로 옮겼습니다.</label></>}
      </fieldset>
      <details><summary>미리 보기</summary><div className={styles.preview}><strong>{brand.shortName}</strong><p>{content || "입력한 내용이 여기에 표시됩니다."}</p>{alimtalk && <p>대체 문자: {fallback}</p>}</div></details>
      <button className="primary-button" aria-label={mode === "new" ? "새 템플릿 저장" : undefined} disabled={!valid || isPending} type="submit">{mode === "import" ? "가져오기" : "템플릿 저장"}</button>
    </form>
  </Modal>;
}
