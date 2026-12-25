import type { AiQueries } from "../../entities/campus-settings/api/ai";
import { IconButton } from "../../shared/ui/IconButton";
import { Settings2 } from "lucide-react";
import type { MessageIntegration } from "../../entities/campus-settings/api/message-integration";
import { MessageIntegrationPanel } from "../../features/settings/MessageIntegrationPanel";
import type { PageId } from "../../entities/models";
import type { CampusSettingAudit, CampusSettings } from "../../entities/campus-settings/models";
import type { UpdateCampusSettingsInput } from "../../entities/campus-settings/api/campus-settings-repository";
import { CampusSettingsForm } from "../../features/settings/CampusSettingsForm";
import { isApiError } from "../../shared/api/api-error";
import styles from "./SettingsPage.module.css";
import { LoadingSkeleton } from "../../shared/ui/LoadingSkeleton";
import { useSearchParams } from "react-router-dom";
import { PageTabPanels, PageTabs } from "../../shared/ui/PageTabs";
import { ReportTemplatesPanel } from "../../features/report-template/ReportTemplatesPanel";
import { TemplateBindingsPanel } from "../../features/report-template/TemplateBindingsPanel";
import type { ReportTemplateAccess } from "../../features/report-template/workspace";
import { ReviewPolicyPanel } from "../../features/portal-report/review/ReviewPolicyPanel";
import type { ReportReviewAccess } from "../../entities/portal-report/review-models";

type SettingsTab = "campus" | "report-templates" | "report-bindings" | "report-review";
const settingsTabs: { value: SettingsTab; label: string }[] = [
  { value: "campus", label: "캠퍼스 운영" },
  { value: "report-templates", label: "리포트 템플릿" },
  { value: "report-bindings", label: "리포트 적용 범위" },
  { value: "report-review", label: "리포트 검토" },
];

const changedFieldLabels: Record<string, string> = {
  AI_ASSIST_ENABLED: "AI 작성 도우미 사용", AI_ASSIST_PURPOSES: "AI 허용 용도",
  AI_ASSIST_DAILY_LIMIT_PER_ACCOUNT: "AI 계정별 한도", AI_ASSIST_MONTHLY_BUDGET_MICRO_USD: "AI 월 예산",
  TEMPORARY_PASSWORD_PREFIX: "임시 비밀번호 접두어", TEMPORARY_PASSWORD_DIGIT_COUNT: "임시 비밀번호 숫자 자리수",
  CAMPUS_NAME: "캠퍼스명", TIMEZONE: "시간대", DEFAULT_SEMESTER_WEEKS: "기본 학기 주수",
  SMS_SENDER_NUMBER: "문자 발신번호", ABSENCE_NOTIFICATION_POLICY: "결석 안내 정책",
  MAKEUP_NOTIFICATION_POLICY: "보강 안내 정책", FEEDBACK_NOTIFICATION_POLICY: "피드백 안내 정책",
};

const missingSettings = "캠퍼스 설정이 아직 만들어지지 않았어요.";
const requestSettings = "시스템 담당자에게 생성을 요청한 뒤 다시 불러와 주세요.";

const getErrorMessage = (error: Error | null, context: "load" | "save") => {
  if (!error) return null;
  if (isApiError(error)) {
    if (error.status === 400) return "입력한 설정을 확인해 주세요.";
    if (error.status === 403) return "캠퍼스 설정은 관리자만 확인하고 변경할 수 있습니다.";
    if (error.status === 404) return missingSettings;
    if (error.status === 409) return "다른 관리자가 먼저 변경했습니다. 최신 설정을 확인한 뒤 다시 저장해 주세요.";
  }
  return context === "load" ? "캠퍼스 설정을 불러오지 못했습니다." : "캠퍼스 설정을 저장하지 못했습니다.";
};

const formatChangedAt = (value: string) => new Intl.DateTimeFormat("ko-KR", { dateStyle: "medium", timeStyle: "short" }).format(new Date(value));

function AuditList({ audits }: { audits: CampusSettingAudit[] }) {
  return <section aria-labelledby="settings-audits-heading" className={styles.auditPanel}>
    <div className={styles.panelHeading}><h2 id="settings-audits-heading">최근 변경 이력</h2><span>최신 {audits.length}건</span></div>
    {audits.length === 0 ? <p className={styles.empty}>아직 변경 이력이 없습니다.</p> : <ol className={styles.auditList}>
      {audits.map((audit) => <li key={audit.id}>
        <div><strong>{audit.actorName}</strong><time dateTime={audit.changedAt}>{formatChangedAt(audit.changedAt)}</time></div>
        <p>{audit.changedFields.map((field) => changedFieldLabels[field] ?? "기타 설정").join(", ")}</p>
      </li>)}
    </ol>}
  </section>;
}

/** 설정은 관리자 전용이다. 탭은 주소 query(tab)에 남겨 뒤로 가기와 새로고침에서 복원한다. */
export function SettingsPage({ reportTemplates, reportReview, ...campus }: Parameters<typeof CampusSettingsTab>[0] & { reportTemplates: ReportTemplateAccess; reportReview: ReportReviewAccess }) {
  const [params, setParams] = useSearchParams();
  const requested = params.get("tab");
  const tab: SettingsTab = settingsTabs.some((option) => option.value === requested) ? requested as SettingsTab : "campus";
  const setTab = (next: SettingsTab) => setParams((current) => {
    const query = new URLSearchParams();
    if (next !== "campus") query.set("tab", next);
    if (next === "report-templates" && current.get("template")) query.set("template", current.get("template")!);
    return query;
  });
  const tabs = { id: "settings", value: tab, options: settingsTabs };
  return <div className={styles.page}>
    <PageTabs {...tabs} ariaLabel="설정 영역" onChange={setTab} />
    <PageTabPanels {...tabs}>
      {tab === "campus" && <CampusSettingsTab {...campus} />}
      {tab === "report-templates" && <ReportTemplatesPanel access={reportTemplates} />}
      {tab === "report-bindings" && <TemplateBindingsPanel access={reportTemplates} />}
      {tab === "report-review" && <ReviewPolicyPanel access={reportReview} />}
    </PageTabPanels>
  </div>;
}

function CampusSettingsTab({ commands, onNavigate, query }: {
  commands: { ai: AiQueries | null; integration: MessageIntegration | null; update: { execute: (input: UpdateCampusSettingsInput) => Promise<unknown>; isPending: boolean; error: Error | null } };
  onNavigate: (page: PageId) => void;
  query: {
    data: { settings: CampusSettings | null; audits: CampusSettingAudit[] };
    isLoading: boolean; error: Error | null; reloadWarning: Error | null;
    conflictUnresolved: boolean; retry: () => void;
  };
}) {
  const { settings, audits } = query.data;
  if (query.isLoading && !settings) return <LoadingSkeleton label="캠퍼스 운영 설정을 불러오는 중" rows={5} />;
  if (query.error && !settings) return <div className={styles.state} role="alert">
    <strong>{getErrorMessage(query.error, "load")}</strong>
    <p>{isApiError(query.error) && query.error.status === 404 ? requestSettings : "잠시 후 다시 시도해 주세요."}</p>
    <button className="ghost-button" onClick={query.retry} type="button">다시 불러오기</button>
  </div>;
  if (!settings) return <div className={styles.state}><strong>{missingSettings}</strong><p>{requestSettings}</p><button className="ghost-button" onClick={query.retry} type="button">다시 불러오기</button></div>;

  return <div className={styles.page}>
    {(query.reloadWarning || query.conflictUnresolved) && <div className={styles.warning} role="status">
      <span>{query.conflictUnresolved
        ? "다른 관리자의 최신 설정을 불러오지 못했습니다. 다시 불러오기 전에는 저장할 수 없습니다."
        : "설정 화면은 유지했지만 최신 설정 또는 변경 이력을 모두 확인하지 못했습니다."}</span>
      <button className="ghost-button" onClick={query.retry} type="button">최신 설정 다시 불러오기</button>
    </div>}
    <div className={styles.layout}>
      <CampusSettingsForm ai={commands.ai} error={getErrorMessage(commands.update.error, "save")} isLocked={query.conflictUnresolved} isPending={commands.update.isPending} onSave={commands.update.execute} settings={settings} />
      <aside className={styles.side}>
        {commands.integration && <MessageIntegrationPanel api={commands.integration} />}
        <AuditList audits={audits} />
        <section className={styles.notePanel}><h2>결제 안내</h2><p>결제 내역과 상세 결제 관리는 기존 외부 문서에서 계속 관리합니다.</p></section>
        <section className={styles.accessPanel}>
          <div><h2>강사별 권한</h2></div>
          <IconButton label="강사 권한 관리" onClick={() => onNavigate("instructors")} type="button"><Settings2 aria-hidden="true" size={17} /></IconButton>
        </section>
      </aside>
    </div>
  </div>;
}
