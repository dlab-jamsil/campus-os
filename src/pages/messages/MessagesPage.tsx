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
  const [draft, setDraft] = useState(0);
  return <section className={styles.page}>
    <AsyncStateNotice error={props.summaryError} isLoading={false} isPending={false} message="발송 상태를 불러오지 못했습니다." onRetry={props.onRefreshSummary} retryLabel="상태 다시 불러오기" />
    <AsyncStateNotice error={props.error} isLoading={props.isLoading} isPending={props.isPending} onRetry={props.onRetry} />
    <div className={styles.tabs} aria-label="문자 관리 보기" role="tablist">{([["compose", "새 발송"], ["history", "문자 기록"], ["templates", "템플릿"], ...(props.canManageBindings ? [["automatic", "자동 알림"] as const] : [])] as const).map(([value, label]) => <button key={value} type="button" role="tab" id={`message-${value}-tab`} aria-selected={tab === value} aria-controls={`message-${value}-panel`} onClick={() => setTab(value)}>{label}{value === "history" && <MessageStatusBadges summary={props.summary} />}</button>)}</div>
    <div role="tabpanel" id="message-compose-panel" aria-labelledby="message-compose-tab" hidden={tab !== "compose"}>
      <MessageComposer key={draft} {...props} active={tab === "compose"} templateId={templateId} setTemplateId={setTemplateId} onSent={() => {
        setDraft(value => value + 1);
        setTemplateId("");
        setTab("history");
        props.onRefreshSummary();
      }} />
    </div>
    {tab !== "compose" && <div role="tabpanel" id={`message-${tab}-panel`} aria-labelledby={`message-${tab}-tab`}>
      {tab === "history" && <MessageHistory {...props} />}
      {tab === "automatic" && props.canManageBindings && <AttendanceNotifications access={props.attendance} templates={props.templates} />}
      {tab === "templates" && <MessageTemplates {...props} onUse={id => { setTemplateId(id); setTab("compose"); }} />}
    </div>}
  </section>;
}
