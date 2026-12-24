import { RefreshCw, Send } from "lucide-react";
import { useEffect, useMemo, useState } from "react";
import { FilterChip } from "../../shared/ui/FilterChip";
import { FormField, SelectControl } from "../../shared/ui/FormControls";
import { IconButton } from "../../shared/ui/IconButton";
import { LoadingSkeleton } from "../../shared/ui/LoadingSkeleton";
import { StatusBadge } from "../../shared/ui/StatusBadge";
import { isNoticeReady, noticeStatusLabel, reportStatusLabel } from "../../entities/portal-report/notice-labels";
import type { ReportNoticeAccess, ReportNoticePhase, ReportNoticeRow } from "../../entities/portal-report/notice-models";
import { ReportMessageDialog } from "./ReportMessageDialog";
import { ReportNoticeBatchModal } from "./ReportNoticeBatchModal";
import styles from "./ReportNoticePanel.module.css";

type Props = { access: ReportNoticeAccess; semesterId: string; semesterName: string; phase: ReportNoticePhase; phaseLabel: string; canIssue: boolean };
type NoticeFilter = "all" | "ready" | "failed" | "notified" | "unpublished";
const filters: readonly [NoticeFilter, string, (row: ReportNoticeRow) => boolean][] = [
  ["all", "전체", () => true],
  ["ready", "안내 전", isNoticeReady],
  // 최신 안내 상태로 판정한다. 첫 안내 성공 뒤 다시 보내기가 실패하면 notified=true와 FAILED가 함께 온다.
  ["failed", "발송 실패", row => row.published && row.noticeStatus === "FAILED"],
  ["notified", "안내함", row => row.published && row.notified],
  ["unpublished", "공개 전", row => !row.published],
];
const noticedAt = (value: string) => new Date(value).toLocaleString("ko-KR", { timeZone: "Asia/Seoul", month: "numeric", day: "numeric", hour: "2-digit", minute: "2-digit" });

/** 공개한 리포트의 보호자 안내 현황. 학생별 보내기와 반 전체 보내기를 제공하며 성공 표시는 서버 결과로만 한다. */
export function ReportNoticePanel({ access, semesterId, semesterName, phase, phaseLabel, canIssue }: Props) {
  const [rows, setRows] = useState<ReportNoticeRow[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState(false);
  const [complete, setComplete] = useState(true);
  const [reload, setReload] = useState(0);
  const [classId, setClassId] = useState("all");
  const [filter, setFilter] = useState<NoticeFilter>("all");
  const [single, setSingle] = useState<ReportNoticeRow | null>(null);
  const [batchOpen, setBatchOpen] = useState(false);
  const messages = useMemo(() => access.messages(phase), [access, phase]);
  useEffect(() => {
    const controller = new AbortController();
    setLoading(true); setError(false);
    access.overview(semesterId, phase, { signal: controller.signal })
      .then(next => { if (!controller.signal.aborted) { setRows(next.rows); setComplete(next.complete); setLoading(false); } })
      .catch(() => { if (!controller.signal.aborted) { setError(true); setLoading(false); } });
    return () => controller.abort();
  }, [access, semesterId, phase, reload]);
  const classes = useMemo(() => [...new Map(rows.map(row => [row.classId, row.className])).entries()], [rows]);
  const selectedClass = classes.length === 1 ? classes[0][0] : classes.some(([id]) => id === classId) ? classId : "all";
  const classRows = selectedClass === "all" ? rows : rows.filter(row => row.classId === selectedClass);
  const visible = classRows.filter(filters.find(([value]) => value === filter)![2]);
  const className = classes.find(([id]) => id === selectedClass)?.[1] ?? "";

  return <section className={`section-panel ${styles.panel}`} aria-label="리포트 안내" data-testid="report-notice-panel">
    <div className={styles.controls}>
      <FormField className={styles.classField} label="반"><SelectControl aria-label="리포트 안내 반" value={selectedClass} disabled={classes.length <= 1} onChange={event => setClassId(event.target.value)}>{classes.length !== 1 && <option value="all">전체 반</option>}{classes.map(([id, name]) => <option key={id} value={id}>{name}</option>)}</SelectControl></FormField>
      <div className={styles.primary}>
        <IconButton label="리포트 안내 목록 다시 불러오기" disabled={loading} onClick={() => setReload(value => value + 1)}><RefreshCw aria-hidden="true" size={18} /></IconButton>
        <button className={["primary-button", styles.send].join(" ")} type="button" disabled={selectedClass === "all" || loading || error || !complete} onClick={() => setBatchOpen(true)}><Send aria-hidden="true" size={16} />반 전체에 안내 보내기</button>
      </div>
    </div>
    {!loading && !error && !complete && <p className={styles.hint} role="alert">학생이 많아 목록을 모두 불러오지 못했어요. 확인한 명단과 실제 받는 보호자가 달라질 수 있어 반 전체 보내기를 막았어요. 학생별로 보내 주세요.</p>}
    {complete && selectedClass === "all" && classes.length > 1 && <p className={styles.hint}>반을 고르면 그 반 보호자에게 한 번에 보낼 수 있어요.</p>}
    <div className={styles.filters} role="group" aria-label="안내 상태">{filters.map(([value, label, match]) => <FilterChip key={value} pressed={filter === value} count={classRows.filter(match).length} onClick={() => setFilter(value)}>{label}</FilterChip>)}</div>
    {loading ? <LoadingSkeleton label="리포트 안내 현황을 불러오는 중" rows={4} />
      : error ? <div className={styles.state} role="alert"><p>리포트 안내 현황을 불러오지 못했어요. 인터넷 연결을 확인한 뒤 다시 불러와 주세요.</p><button className="ghost-button" type="button" onClick={() => setReload(value => value + 1)}>다시 불러오기</button></div>
      : !rows.length ? <p className={styles.state} role="status">{semesterName} {phaseLabel} 리포트 대상이 없어요.</p>
      : !visible.length ? <p className={styles.state} role="status">조건에 맞는 학생이 없어요.</p>
      : <div className={styles.table}><div className={styles.head} aria-hidden="true"><span>학생</span><span>리포트</span><span>보호자 안내</span><span /></div><ul className={styles.rows} aria-label={`${phaseLabel} 리포트 안내 대상`}>{visible.map(row => {
        const notice = noticeStatusLabel(row);
        const again = row.notified || row.noticeStatus === "FAILED";
        return <li key={row.enrollmentId} className={styles.row}>
          <span className={styles.identity}><strong>{row.studentName}</strong><small>{row.className} · {row.courseName}</small></span>
          <span className={styles.status}><span className={styles.label}>리포트</span><StatusBadge status={reportStatusLabel(row)} /></span>
          <span className={styles.status}><span className={styles.label}>보호자 안내</span><StatusBadge status={notice} />{row.noticedAt && row.published && <small>{noticedAt(row.noticedAt)}</small>}</span>
          <span className={styles.action}>{row.published && <button className="ghost-button" type="button" aria-label={`${row.studentName} 리포트 안내 ${again ? "다시 보내기" : "보내기"}`} onClick={() => setSingle(row)}>{again ? "다시 보내기" : "보내기"}</button>}</span>
        </li>;
      })}</ul></div>}
    {single && <ReportMessageDialog scope={{ enrollmentId: single.enrollmentId, semesterId, studentId: single.studentId, phase }} studentName={single.studentName} access={messages} canIssue={canIssue} onClose={() => { setSingle(null); setReload(value => value + 1); }} />}
    {batchOpen && selectedClass !== "all" && <ReportNoticeBatchModal className={className} classId={selectedClass} semesterId={semesterId} semesterName={semesterName} phase={phase} phaseLabel={phaseLabel} rows={classRows} canIssue={canIssue} onSend={access.sendBatch} onSent={() => setReload(value => value + 1)} onClose={() => setBatchOpen(false)} />}
  </section>;
}
