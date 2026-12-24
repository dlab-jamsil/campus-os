import { useState } from "react";
import type { ImportAlimtalkInput, MessageChannelPolicy, MessageTemplate, MessageTemplateInput, MessageVariableField } from "../../entities/messages/message-models";
import { hasReportLink, hasRetiredBinding, needsReport, retiredStudentFields, alimtalkVariableLabel, studentFieldLabels, templateVariableNames, validAlimtalkSyntax } from "../../entities/messages/message-template-variables";
import { DraftCancelButton, DraftModal } from "../../shared/ui/DraftModal";
import { useActionFeedback } from "../../shared/ui/useActionFeedback";
import { brand } from "../../shared/config/brand";
import styles from "./MessageTemplates.module.css";

type Props = { mode: "new" | "edit"; template: MessageTemplate | null; canManageBindings: boolean; isPending: boolean; onClose: () => void; onSave: (input: MessageTemplateInput) => Promise<unknown>; onImport: (input: ImportAlimtalkInput) => Promise<unknown> };
export function TemplateEditor({ mode, template, canManageBindings, isPending, onClose, onSave, onImport }: Props) {
  const [name, setName] = useState(template?.name ?? ""); const [content, setContent] = useState(template?.content ?? "");
  const [channel, setChannel] = useState<MessageTemplateInput["channel"]>(template && template.channel !== "UNRECOGNIZED" ? template.channel : "TEXT");
  const [fallback, setFallback] = useState(template?.fallbackContent ?? ""); const [code, setCode] = useState("");
  const [policy, setPolicy] = useState<MessageChannelPolicy>(template?.defaultChannelPolicy ?? (template?.fallbackContent ? "ALIMTALK_FIRST" : "ALIMTALK_ONLY"));
  const [bindings, setBindings] = useState<Record<string, MessageVariableField>>(template?.variableBindings ?? {});
  const [confirmed, setConfirmed] = useState(false);
  const feedback = useActionFeedback();
  const alimtalk = channel === "ALIMTALK";
  const importing = mode === "new" && alimtalk;
  const locked = alimtalk && ["PENDING", "APPROVED", "SUSPENDED"].includes(template?.providerBinding?.status ?? "");
  const contentVariables = templateVariableNames(alimtalk, content);
  const withCode = alimtalk && contentVariables.some(key => bindings[key] === "PARENT_CODE" || key === "parentCode");
  const sendPolicy = withCode ? "ALIMTALK_ONLY" : policy;
  const useSms = alimtalk && sendPolicy !== "ALIMTALK_ONLY";
  const variables = useSms ? templateVariableNames(true, content, fallback) : contentVariables;
  const variableLimitExceeded = alimtalk && contentVariables.filter(key => key !== "[*이름*]").length > 8;

  const variableBindings = Object.fromEntries(Object.entries(bindings).filter(([key]) => variables.includes(key)));
  const reportOnly = alimtalk && needsReport(variableBindings);
  const codeKeys = Object.keys(variableBindings).filter(key => variableBindings[key] === "PARENT_CODE");
  const invalidCode = codeKeys.length > 0 && (codeKeys.length !== 1 || !/^\[\*[1-8]\*\]$/.test(codeKeys[0]) || !contentVariables.includes(codeKeys[0]) || hasReportLink(content, variableBindings) || contentVariables.includes("parentCode"));
  const invalidSyntax = alimtalk && (!validAlimtalkSyntax(content) || (useSms && !validAlimtalkSyntax(fallback)));
  const savedBindings = locked ? { ...Object.fromEntries(Object.entries(template?.variableBindings ?? {}).filter(([key]) => !variables.includes(key))), ...variableBindings } : variableBindings;
  const delivery = {
    variableBindings: savedBindings,
    defaultChannelPolicy: sendPolicy,
    ...(useSms ? { fallbackContent: fallback } : !locked && template?.fallbackContent ? { fallbackContent: "" } : {}),
  };
  const missingLink = reportOnly && !withCode && (!hasReportLink(content, variableBindings) || (useSms && !hasReportLink(fallback, variableBindings)));
  const retiredBinding = alimtalk && hasRetiredBinding(variableBindings);
  const valid = !invalidCode && !missingLink && !retiredBinding && name.trim() && content.trim() && (!alimtalk || ((!useSms || fallback.trim()) && content.length <= 1000 && !invalidSyntax && !variableLimitExceeded)) && (!importing || (/^[A-Za-z0-9_.:-]{1,100}$/.test(code) && confirmed));
  return <DraftModal draft={{ name, content, channel, fallback, code, policy, bindings, confirmed }} title={mode === "edit" ? "템플릿 수정" : "새 템플릿"} onClose={onClose} dismissible={!isPending}>
    <form className={styles.editor} onSubmit={event => { event.preventDefault(); if (!valid || isPending) return; void feedback.run(async () => { if (importing) await onImport({ name, content, providerTemplateId: code, ...delivery }); else await onSave({ name, content, channel, ...(alimtalk ? { ...delivery, purpose: "INFORMATIONAL" } : {}) }); onClose(); }); }}>
      {feedback.notice}<fieldset disabled={isPending}><div className={styles.fields}><label>이름<input maxLength={100} autoComplete="off" value={name} onChange={event => setName(event.target.value)} /></label><label>템플릿 종류<select name="templateChannel" value={channel} disabled={mode === "edit"} onChange={event => { setChannel(event.target.value as MessageTemplateInput["channel"]); setConfirmed(false); }}><option value="TEXT">문자</option>{canManageBindings && <option value="ALIMTALK">알림톡 (뿌리오 승인 완료)</option>}{template && !["TEXT", "ALIMTALK"].includes(template.channel) && <option value={template.channel}>{template.channel}</option>}</select></label></div>
      {importing && <p className={styles.notice}>뿌리오에서 승인받은 코드와 원문을 그대로 입력하세요. 연결해도 발송되지 않습니다.</p>}
      {importing && <label>승인 코드<input maxLength={100} value={code} onChange={event => setCode(event.target.value.trim())} /></label>}
      {locked && <p className={styles.notice}>심사 중이거나 승인된 원문은 바꿀 수 없습니다. 심사 결과를 기록하거나 수정본을 만든 뒤 편집해 주세요.</p>}
      <label>{alimtalk ? "알림톡 원문" : "문자 내용"}<textarea rows={6} maxLength={alimtalk ? 1000 : 2000} disabled={locked} value={content} onChange={event => setContent(event.target.value)} /></label>
      <p className={styles.help}>{alimtalk
        ? "뿌리오 변수는 [*이름*]과 [*1*]부터 [*8*]까지입니다. 같은 번호에는 같은 값이 들어갑니다."
        : "문자 변수는 {{student}}, {{date}}, {{feedback}}처럼 영어·숫자·밑줄로 이름을 적습니다."}</p>
      {invalidSyntax && <p role="alert">변수 표기를 확인하세요. 한 본문에 뿌리오 변수와 기존 이름형 변수를 섞을 수 없습니다.</p>}
      {variableLimitExceeded && <p role="alert">알림톡 원문에는 서로 다른 변수를 8개까지 넣을 수 있습니다.</p>}
      {alimtalk && !withCode && (policy === "SMS_ONLY"
        ? <p className={styles.help}>기존 설정에 따라 문자로만 발송합니다.</p>
        : <label className={styles.check}><input type="checkbox" checked={useSms} disabled={locked && !fallback} onChange={event => setPolicy(event.target.checked ? "ALIMTALK_FIRST" : "ALIMTALK_ONLY")} />알림톡 발송 실패 시 문자로 보내기</label>)}
      {useSms && <label>{policy === "SMS_ONLY" ? "문자 내용" : "대체 문자 원문 (필수)"}<textarea required rows={4} maxLength={2000} disabled={locked} value={fallback} onChange={event => setFallback(event.target.value)} /></label>}
      {alimtalk && (Object.values(savedBindings).includes("GUARDIAN_NAME") || variables.some(key => (key === "guardian" || key === "보호자이름") && !savedBindings[key])) && <p role="status" className={styles.help}>보호자 이름이 연결되어 있습니다. 이름이 등록되지 않은 경우 다른 정보로 변경해 주세요.</p>}
      {alimtalk && variables.filter(key => key !== "link").length > 0 && <section aria-label="학생 정보 연결"><h3>자동으로 채울 정보</h3><p className={styles.help}>연결한 정보는 발송할 때 자동으로 채웁니다. 학기·수업명은 수업, 출결 또는 리포트 발송에서 사용할 수 있습니다.</p>{variables.filter(key => key !== "link").map(key => <label key={key}>{alimtalkVariableLabel(key, contentVariables)}<select value={bindings[key] ?? ""} onChange={event => setBindings(current => { const next = { ...current }; if (event.target.value) next[key] = event.target.value as MessageVariableField; else delete next[key]; return next; })}><option value="">{key.startsWith("[*") ? "작성할 때 직접 입력" : "기본값 사용 또는 직접 입력"}</option>{Object.entries(studentFieldLabels).filter(([field]) => (field !== "GUARDIAN_NAME" && !retiredStudentFields.includes(field)) || bindings[key] === field).map(([field, label]) => <option key={field} value={field}>{label}</option>)}</select></label>)}</section>}
      {withCode && <p className={styles.help}>뿌리오에서 승인받은 ‘전체 피드백 보기’ 버튼에 공통 주소(https://dlabjamsil.com/parent)를 설정해 주세요. 확인번호는 알림톡에만 보내며 대체 문자는 발송하지 않습니다.</p>}
      {retiredBinding && <p role="alert">학습 내용 미리보기는 리포트 안내에 넣을 수 없어요. 리포트 안내는 리포트 준비와 링크만 보내요. 다른 정보로 연결하거나 직접 입력으로 바꿔 주세요.</p>}
      {invalidCode && <p role="alert">확인번호는 알림톡 본문의 번호 하나에만 연결하고 개인 링크는 제외해 주세요.</p>}
      {reportOnly && <p className={styles.help}>공개 리포트에서만 보낼 수 있습니다. 피드백은 ‘이번 시기 학습’의 첫 50자 이내로 표시하고, 긴 글은 말줄임표를 포함합니다.</p>}
      {missingLink && <p role="alert">공통 버튼을 쓰려면 본문에 보호자 확인번호를 연결하세요. {useSms ? "개인 링크는 알림톡과 대체 문자 모두 보호자 리포트 링크가 필요합니다." : "개인 링크는 알림톡 본문에 보호자 리포트 링크를 연결하세요."}</p>}
      {importing && <><label className={styles.check}><input type="checkbox" checked={confirmed} onChange={event => setConfirmed(event.target.checked)} />뿌리오에서 승인된 코드와 원문을 그대로 옮겼습니다.</label></>}
      </fieldset>
      <details><summary data-disclosure>미리 보기</summary><div className={styles.preview}><strong>{brand.shortName}</strong><p>{content || "입력한 내용이 여기에 표시됩니다."}</p>{withCode ? <span className={styles.buttonExample}>전체 피드백 보기</span> : useSms && <p>대체 문자: {fallback}</p>}</div></details>
      <div className={styles.editorActions}><DraftCancelButton /><button className="primary-button" aria-label={mode === "new" && !alimtalk ? "새 템플릿 저장" : undefined} disabled={!valid || isPending} type="submit">{importing ? "연결 저장" : "템플릿 저장"}</button></div>
    </form>
  </DraftModal>;
}
