import { PageTabs, PageTabPanels } from "../../shared/ui/PageTabs";
import { AttendanceNotifications } from "./AttendanceNotifications";
import { useState } from "react";
import { useSearchParams } from "react-router-dom";
import { AsyncStateNotice } from "../../shared/ui/AsyncStateNotice";
import { MessageComposer } from "./MessageComposer";
import { MessageHistory } from "./MessageHistory";
import { MessageTemplates } from "./MessageTemplates";
import type { MessagesPageProps } from "./message-page-types";
import styles from "./MessagesPage.module.css";

type MessageTab = "compose" | "history" | "templates" | "automatic";

export function MessagesPage(props: MessagesPageProps) {
  const [params, setParams] = useSearchParams();
  const requested = params.get("tab");
  const tab: MessageTab = requested === "history" || requested === "templates" || (requested === "automatic" && props.canManageBindings) ? requested : "compose";
  // 탭은 주소에 남겨 뒤로 가기·새로고침에서 같은 탭으로 돌아오게 한다.
  const setTab = (next: MessageTab) => {
    if (next === tab) return;
    const query = new URLSearchParams(params);
    if (next === "compose") query.delete("tab"); else query.set("tab", next);
    setParams(query);
  };
  const [templateId, setTemplateId] = useState("");
  const [draft, setDraft] = useState(0);
  const { failedCount = 0, needsConfirmationCount = 0 } = props.summary ?? {};
  const tabs = {
    id: "message", value: tab,
    options: [
      { value: "compose", label: "새 발송" },
      { value: "history", label: "문자 기록", count: failedCount + needsConfirmationCount,
        countLabel: [needsConfirmationCount && `확인 필요 ${needsConfirmationCount}건`, failedCount && `실패 ${failedCount}건`].filter(Boolean).join(", ") },
      { value: "templates", label: "템플릿" },
      ...(props.canManageBindings ? [{ value: "automatic", label: "자동 알림" } as const] : []),
    ],
  } as const;
  return <section className={styles.page}>
    <AsyncStateNotice error={props.summaryError} isLoading={false} isPending={false} message="발송 상태를 불러오지 못했습니다." onRetry={props.onRefreshSummary} retryLabel="상태 다시 불러오기" />
    <AsyncStateNotice error={props.error} isLoading={props.isLoading} isPending={props.isPending} onRetry={props.onRetry} />
    <PageTabs {...tabs} ariaLabel="문자 관리 보기" onChange={setTab} />
    <PageTabPanels {...tabs} keepMounted={{
      compose: <MessageComposer key={draft} {...props} active={tab === "compose"} templateId={templateId} setTemplateId={setTemplateId} onSent={() => {
        setDraft(value => value + 1);
        setTemplateId("");
        setTab("history");
        props.onRefreshSummary();
      }} />
    }}>
      {tab === "history" && <MessageHistory {...props} />}
      {tab === "automatic" && props.canManageBindings && <AttendanceNotifications access={props.attendance} templates={props.templates} />}
      {tab === "templates" && <MessageTemplates {...props} onUse={id => { setTemplateId(id); setTab("compose"); }} />}
    </PageTabPanels>
  </section>;
}
