import { FilePlus2, RefreshCw } from "lucide-react";
import { useEffect, useRef, useState } from "react";
import { reportRequestError } from "../../../entities/portal-report/block-content";
import { isApiError } from "../../../shared/api/api-error";
import type { ReportOverviewStatus } from "../../../entities/portal-report/notice-models";
import { reportStatusLabels, reportStatusOrder } from "../../../entities/portal-report/report-status";
import type { BatchDraftResult, ReportProgressRow, ReportReviewAccess } from "../../../entities/portal-report/review-models";
import type { ReportPhase } from "../../../entities/report-template/models";
import { AsyncStateNotice } from "../../../shared/ui/AsyncStateNotice";
import { FilterChip } from "../../../shared/ui/FilterChip";
import { ReportClassPicker, reportClasses, type ClassInfo } from "../ReportClassPicker";
import { IconButton } from "../../../shared/ui/IconButton";
import { LoadingSkeleton } from "../../../shared/ui/LoadingSkeleton";
import { useConfirmation } from "../../../shared/ui/useConfirmation";
import { ReportProgressRows } from "./ReportProgressRows";
import { useReportProgress } from "./useReportProgress";
import styles from "./ReportProgressPanel.module.css";

type Props = { classInfo: ClassInfo;
  access: ReportReviewAccess;
  semesterId: string;
  semesterName: string;
  phase: ReportPhase;
  phaseLabel: string;
  /** Admins see 검토하기 on rows waiting for review. */
  canReview: boolean;
  onOpen: (row: ReportProgressRow) => void;
};
type Filter = "all" | ReportOverviewStatus;
type BatchMessage = { tone: "status" | "alert"; text: string };

const batchErrors: Record<string, string> = {
  PORTAL_REPORT_BATCH_TOO_LARGE: "한 번에 100명까지 만들 수 있어요. 학생별로 작성을 시작해 주세요.",
};

const batchResultMessage = (created: number, existing: number) => `초안 ${created}개를 만들었어요. 이미 있던 리포트 ${existing}개는 그대로 뒀어요.`;

/** 학기·유형·반별 리포트 작성 현황. 상태별 개수는 서버 counts를 그대로 쓰고 반 단위 초안은 서버 결과로만 알린다. */
export function ReportProgressPanel({ classInfo, access, semesterId, semesterName, phase, phaseLabel, canReview, onOpen }: Props) {
  const [classId, setClassId] = useState("all");
  const [filter, setFilter] = useState<Filter>("all");
  const [classes, setClasses] = useState<ReturnType<typeof reportClasses>>([]);
  const [creating, setCreating] = useState(false);
  const [batchMessage, setBatchMessage] = useState<BatchMessage | null>(null);
  const messageRef = useRef<HTMLParagraphElement>(null);
  const confirm = useConfirmation();
  const progress = useReportProgress(access, semesterId, phase, classId === "all" ? undefined : classId);
  const { data } = progress;
  // The class options come only from an all-classes answer; a single class answer would shrink the list to that class.
  useEffect(() => {
    if (!data || progress.classId !== undefined) return;
    const next = reportClasses(data.rows);
    setClasses(next);
    if (next.length === 1) setClassId(next[0].id);
  }, [data, progress.classId]);
  useEffect(() => { if (batchMessage) messageRef.current?.focus({ preventScroll: true }); }, [batchMessage]);

  const className = classes.find(item => item.id === classId)?.name ?? "";
  const counts = data?.counts;
  const visible = data ? data.rows.filter(row => filter === "all" || row.status === filter) : [];
  const notStarted = counts?.NOT_STARTED ?? 0;
  const createDrafts = async () => {
    const accepted = await confirm({
      title: `${className} ${phaseLabel} 리포트 초안을 만들까요?`,
      description: `작성 전인 ${notStarted}명의 초안을 게시된 양식과 확정된 학기 학습 목표로 만들어요. 이미 작성을 시작한 리포트는 그대로 둬요.`,
      confirmLabel: `${notStarted}명 초안 만들기`, destructive: false,
    });
    if (!accepted) return;
    setCreating(true); setBatchMessage(null);
    try {
      let result: BatchDraftResult;
      try { result = await access.batchDrafts({ semesterId, phase, classId }); } catch (cause) {
        const failure = reportRequestError(cause);
        // Only a 4xx answer proves the server rejected the whole batch. A lost answer, a 5xx or an unreadable 200 may hide a committed batch.
        if (isApiError(cause) && cause.kind !== "invalid-response" && failure.status !== undefined && failure.status >= 400 && failure.status < 500) {
          setBatchMessage({ tone: "alert", text: batchErrors[failure.code] ?? (failure.status === 422 || failure.status === 409 ? failure.message : "초안을 만들지 못했어요. 아무 초안도 만들지 않았어요. 잠시 뒤 다시 시도해 주세요.") });
          return;
        }
        setBatchMessage({ tone: "alert", text: "초안을 만들었는지 확인하지 못했어요. 작성 현황을 다시 불러오는 중이에요." });
        const reloaded = await progress.reload();
        setBatchMessage({ tone: "alert", text: reloaded
          ? "초안을 만들었는지 확인하지 못했어요. 작성 현황을 다시 불러왔어요. 작성 전 개수를 확인한 뒤 필요하면 다시 만들어 주세요."
          : "초안을 만들었는지 확인하지 못했어요. 작성 현황도 불러오지 못했어요. 잠시 뒤 목록을 새로고침해 확인해 주세요." });
        return;
      }
      setBatchMessage({ tone: "status", text: batchResultMessage(result.created, result.existing) });
      if (!await progress.reload()) setBatchMessage({ tone: "status", text: `${batchResultMessage(result.created, result.existing)} 작성 현황은 아직 불러오지 못했어요. 잠시 뒤 다시 불러와 주세요.` });
    } finally { setCreating(false); }
  };

  return <section className={`section-panel ${styles.panel}`} aria-label={`${phaseLabel} 리포트 작성 현황`} data-testid="report-progress-panel" aria-busy={progress.loading || creating}>
    <div className={styles.controls}>
      <ReportClassPicker info={classInfo} classes={classes} label="작성 현황 반" value={classId} disabled={creating} onChange={id => { setClassId(id); setBatchMessage(null); }} />
      <div className={styles.primary}>
        <IconButton label="작성 현황 다시 불러오기" disabled={progress.loading || creating} onClick={() => void progress.reload()}><RefreshCw aria-hidden="true" size={18} /></IconButton>
        {classId !== "all" && <button className={`primary-button ${styles.create}`} type="button" disabled={!notStarted || progress.loading || !!progress.error || creating} onClick={() => void createDrafts()}><FilePlus2 aria-hidden="true" size={16} />반 전체 초안 만들기</button>}
      </div>
    </div>
    {batchMessage && <p ref={messageRef} tabIndex={-1} className={styles.message} data-tone={batchMessage.tone} role={batchMessage.tone}>{batchMessage.text}</p>}
    {counts && !progress.error && <select className={styles.mobileFilter} aria-label="리포트 상태" value={filter} onChange={event => setFilter(event.target.value as Filter)}>
      <option value="all">전체 {data.total}명</option>
      {reportStatusOrder.map(status => <option key={status} value={status}>{reportStatusLabels[status]} {counts[status]}명</option>)}
    </select>}
    {counts && !progress.error && <div className={styles.filters} role="group" aria-label="리포트 상태">
      <FilterChip pressed={filter === "all"} count={data.total} onClick={() => setFilter("all")}>전체</FilterChip>
      {reportStatusOrder.map(status => <FilterChip key={status} pressed={filter === status} count={counts[status]} onClick={() => setFilter(status)}>{reportStatusLabels[status]}</FilterChip>)}
    </div>}
    {progress.error ? <AsyncStateNotice error={progress.error} isLoading={false} isPending={false} message="작성 현황을 불러오지 못했어요. 인터넷 연결을 확인한 뒤 다시 불러와 주세요." onRetry={progress.reload} />
      : progress.loading && !data ? <LoadingSkeleton label="리포트 작성 현황을 불러오는 중" rows={4} />
      : !data?.rows.length ? <p className={styles.state} role="status">{semesterName} {phaseLabel} 리포트 대상이 없어요.</p>
      : <>
        {!data.complete && <p className={styles.hint} role="status">학생이 많아 목록 일부만 보여요. 상태별 개수는 전체 기준이에요.</p>}
        {!visible.length ? <p className={styles.state} role="status">{filter === "all" ? "보여 줄 리포트가 없어요." : `‘${reportStatusLabels[filter]}’ 상태인 리포트가 없어요.`}</p>
          : <ReportProgressRows rows={visible} phaseLabel={phaseLabel} canReview={canReview} onOpen={onOpen} />}
      </>}
  </section>;
}
