import { AttendanceNotifications } from "./AttendanceNotifications";
import { MessageStatusBadges } from "../../features/message-status/MessageStatusBadges";
import { useState } from "react";
import { AsyncStateNotice } from "../../shared/ui/AsyncStateNotice";
import { MessageComposer } from "./MessageComposer";
import { MessageHistory } from "./MessageHistory";
import { MessageTemplates } from "./MessageTemplates";
import type { MessagesPageProps } from "./message-page-types";
import styles from "./MessagesPage.module.css";

export function MessagesPage(props: MessagesPageProps) {
  const [tab, setTab] = useState<"compose" | "history" | "templates" | "automatic">("compose");
  const [templateId, setTemplateId] = useState("");
  return <section className={styles.page}>
    {props.summary?.practiceMode && <p className={styles.mode} role="status">연습 모드: 실제로 보내지지 않습니다</p>}
    {props.summaryError && <p role="alert">발송 상태를 불러오지 못했습니다. <button className="ghost-button" type="button" onClick={props.onRefreshSummary}>상태 다시 불러오기</button></p>}
    <AsyncStateNotice error={props.error} isLoading={props.isLoading} isPending={props.isPending} />
    {props.error && <button className="ghost-button" onClick={props.onRetry} type="button">다시 불러오기</button>}
    <div className={styles.tabs} aria-label="문자 관리 보기" role="tablist">{([["compose", "새 발송"], ["history", "문자 기록"], ["templates", "템플릿"], ...(props.canManageBindings ? [["automatic", "자동 알림"] as const] : [])] as const).map(([value, label]) => <button key={value} type="button" role="tab" id={`message-${value}-tab`} aria-selected={tab === value} aria-controls={`message-${value}-panel`} onClick={() => setTab(value)}>{label}{value === "history" && <MessageStatusBadges summary={props.summary} />}</button>)}</div>
    <div role="tabpanel" id={`message-${tab}-panel`} aria-labelledby={`message-${tab}-tab`}>
      {tab === "compose" && <MessageComposer {...props} initialTemplateId={templateId} onSent={() => { setTab("history"); props.onRefreshSummary(); }} />}
      {tab === "history" && <MessageHistory {...props} />}
      {tab === "automatic" && props.canManageBindings && <AttendanceNotifications access={props.attendance} templates={props.templates} />}
      {tab === "templates" && <MessageTemplates {...props} onUse={id => { setTemplateId(id); setTab("compose"); }} />}
    </div>
  </section>;
}
