import { ContestQuickEntry } from "./ContestQuickEntry";
import { CalendarDays, CheckCircle2, ExternalLink, Flag, Pencil, Plus, RefreshCw, SearchCheck, MoreHorizontal, UserPlus, X } from "lucide-react";
import { IconButton } from "../../shared/ui/IconButton";
import { useActionFeedback } from "../../shared/ui/useActionFeedback";
import { useEffect, useId, useRef, useState } from "react";
import type { ContestCandidate, ContestCandidateDiff, ContestGuide, SaveContestCandidateInput, SaveContestInput } from "../../entities/contest/contest-guides";
import { AsyncStateNotice } from "../../shared/ui/AsyncStateNotice";
import { formatKoreaDateTime } from "../../shared/lib/korea-date";
import { useConfirmation } from "../../shared/ui/useConfirmation";
import { Modal } from "../../shared/ui/Modal";
import { StatusBadge } from "../../shared/ui/StatusBadge";
import type { useContestState } from "../../app/state/useContestState";
import { ContestRegistrationCount, ContestRegistrationsPanel } from "./ContestRegistrationsPanel";
import styles from "./ContestGuidePage.module.css";

type ContestState = ReturnType<typeof useContestState>;
const statusLabel = { DRAFT: "작성 중", PUBLISHED: "게시", ENDED: "보관됨" } as const;
type ContestFields = Omit<SaveContestInput, "id" | "version">;
const emptyDraft: ContestFields = { name: "", organizer: "", summary: "", fit: "", officialUrl: "", schedule: [""], preparation: [""] };
const candidateStatusLabel = { PENDING: "검토 필요", PUBLISHED: "게시됨", REJECTED: "제외됨" } as const;
const sourceStatusLabel = { NEVER: "수집 전", RUNNING: "수집 중", SUCCESS: "수집 완료", FAILED: "확인 필요" } as const;
const firstSchedule = (schedule: string[]) => schedule.find((item) => item.trim()) ?? "일정 미정 · 공식 공지를 확인하세요";
const isValidHttpsUrl = (value: string) => { try { const parsed = new URL(value); return parsed.protocol === "https:" && !!parsed.hostname; } catch { return false; } };
const normalizedContestDraft = (draft: ContestFields): ContestFields => ({
  name: draft.name.trim(),
  organizer: draft.organizer.trim(),
  summary: draft.summary.trim(),
  fit: draft.fit.trim(),
  officialUrl: draft.officialUrl.trim(),
  schedule: draft.schedule.map((item) => item.trim()).filter(Boolean),
  preparation: draft.preparation.map((item) => item.trim()).filter(Boolean),
});
const contestDraftError = (draft: ContestFields) => {
  if (!draft.name || !draft.organizer || !draft.summary || !draft.fit) return "대회명, 주최, 요약과 추천 대상을 모두 입력해 주세요.";
  if (!isValidHttpsUrl(draft.officialUrl)) return "공식 URL을 https://로 시작하는 전체 주소로 입력해 주세요.";
  if (!draft.schedule.length) return "주요 일정과 절차를 한 줄 이상 입력해 주세요.";
  if (!draft.preparation.length) return "준비 체크리스트를 한 줄 이상 입력해 주세요.";
  if (draft.schedule.length > 20 || draft.preparation.length > 20) return "일정과 준비 항목은 각각 20개까지 입력할 수 있습니다.";
  if ([draft.name, draft.organizer].some((item) => item.length > 150)) return "대회명과 주최는 150자 이내로 입력해 주세요.";
  if ([draft.summary, draft.fit, draft.officialUrl].some((item) => item.length > 500)) return "요약, 추천 대상과 공식 URL은 500자 이내로 입력해 주세요.";
  if ([...draft.schedule, ...draft.preparation].some((item) => item.length > 300)) return "일정과 준비 항목은 한 줄당 300자 이내로 입력해 주세요.";
  return null;
};

export function ContestGuidePage({ commands, mode, query }: { commands: ContestState["commands"]; mode: "admin" | "student" | "staff" | "teacher"; query: ContestState["query"] }) {
  const feedback = useActionFeedback();
  const [quickId, setQuickId] = useState<string | null>(null);
  const moreId = useId();
  const canRegister = query.canReadRegistrations && query.canManageRegistrations;
  const [selectedId, setSelectedId] = useState<string | null>(null);
  const confirm = useConfirmation();
  const [editing, setEditing] = useState<{ initial: ContestGuide | null; dirty: boolean } | null>(null);
  const editorTrigger = useRef<HTMLButtonElement | null>(null);
  useEffect(() => {
    if (!editing) {
      editorTrigger.current?.focus();
      editorTrigger.current = null;
    }
  }, [editing]);
  const switchEditor = async (target: ContestGuide | "new" | "close" | "review", trigger?: HTMLButtonElement) => {
    if (commands.save.isPending) return;
    const initial = typeof target === "string" ? null : target;
    const closing = target === "close" || target === "review";
    if (!closing && editing && editing.initial?.id === initial?.id) return;
    if (editing?.dirty && !await confirm({
      title: "작성 중인 내용이 있어요",
      description: "닫으면 입력한 내용이 사라져요.",
      cancelLabel: "계속 작성",
      closeLabel: "확인창 닫고 계속 작성",
      confirmLabel: "닫기",
    })) return;
    if (target !== "close") editorTrigger.current = trigger ?? null;
    setEditing(closing ? null : { initial, dirty: false });
    if (target === "review") setAdminView("review");
  };
  const [deleteTarget, setDeleteTarget] = useState<ContestGuide | null>(null);
  const [adminView, setAdminView] = useState<"guides" | "review">("guides");
  const selected = query.data.find((contest) => contest.id === selectedId) ?? query.data[0] ?? null;
  useEffect(() => setSelectedId((current) => query.data.some((item) => item.id === current) ? current : query.data[0]?.id ?? null), [query.data]);
  return <section className={styles.page}>
    <AsyncStateNotice error={query.error} isLoading={query.isLoading} isPending={commands.save.isPending || commands.publish.isPending || commands.end.isPending || commands.remove.isPending} onRetry={query.retry} />
    {feedback.notice}
    <p className={styles.pageGuide}>{mode === "admin" ? "대회 정보를 직접 작성하거나 공식 출처에서 수집한 내용을 검토해 게시합니다." : "캠퍼스가 추천하는 대회와 준비 일정을 확인하세요. 접수 전에는 공식 공지를 다시 확인해야 합니다."}</p>
    {mode === "admin" && query.canReview && <nav aria-label="대회 관리 보기" className={styles.viewTabs}><button aria-current={adminView === "guides" ? "page" : undefined} onClick={() => setAdminView("guides")} type="button">게시 정보</button><button aria-current={adminView === "review" ? "page" : undefined} disabled={commands.save.isPending} onClick={() => void switchEditor("review")} type="button">수집 정보 <span>{query.candidates.filter((item) => item.status === "PENDING").length}</span></button></nav>}
    {mode === "admin" && adminView === "review" ? <ContestReviewPanel commands={commands} contests={query.data} candidates={query.candidates} error={query.reviewError} onRetry={query.retry} sources={query.sources} /> : <>
    {mode === "student" && <section className={styles.scheduleNotice} aria-labelledby="contest-schedule-heading"><CalendarDays size={20} /><div><h3 id="contest-schedule-heading">캠퍼스 참가 일정</h3><p>{selected?.schedule[0] ?? "현재 LMS에 확정 등록된 단체 참가 일정이 없습니다."}</p></div></section>}
    {(mode === "admin" || canRegister) && <div className={styles.adminActions}>
      {canRegister && selected && !editing && <button type="button" className="primary-button" onClick={() => setQuickId("")}><UserPlus aria-hidden="true" size={17} /> 학생 신청·수상 등록</button>}
      {mode === "admin" && <><button className={editing || (canRegister && selected) ? "ghost-button" : "primary-button"} disabled={commands.save.isPending} onClick={(event) => void switchEditor("new", event.currentTarget)} type="button"><Plus aria-hidden="true" size={17} /> 새 대회</button>{selected && <IconButton label={`${selected.name} 대회 수정`} disabled={commands.save.isPending} onClick={(event) => void switchEditor(selected, event.currentTarget)} type="button"><Pencil aria-hidden="true" size={17} /></IconButton>}</>}
    </div>}
    {canRegister && quickId !== null && <ContestQuickEntry initialId={quickId} contests={query.data} registrations={query.registrations} actions={commands} onClose={() => setQuickId(null)} />}
    {editing && <ContestEditor key={editing.initial?.id ?? "new"} initial={editing.initial}
      isPending={commands.save.isPending} onCancel={() => void switchEditor("close")}
      onDirtyChange={(dirty) => setEditing((current) => current && { ...current, dirty })} onSave={async (input) => { const saved = await commands.save.execute(input) as ContestGuide; setSelectedId(saved.id); setEditing(null); }} />}
    {!editing && <section className={styles.layout}>
      <nav aria-label="대회 선택" className={styles.contestList}>{query.data.map((contest) => <div key={contest.id} role="group" aria-label={contest.name} className={styles.contestItem}>
        <button className={`selected-row ${styles.contestChoice}`} aria-current={contest.id === selected?.id ? "page" : undefined} onClick={() => setSelectedId(contest.id)} type="button"><span>{contest.organizer}</span><strong>{contest.name}</strong><p>{contest.summary}</p><SchedulePreview schedule={contest.schedule} />{mode === "admin" && <StatusBadge status={statusLabel[contest.status]} />}{query.canReadRegistrations && <ContestRegistrationCount contestId={contest.id} registrations={query.registrations} />}</button>
        {canRegister && <IconButton label={`${contest.name} 학생 신청·수상 등록`} className={styles.shortcut} onClick={() => { setSelectedId(contest.id); setQuickId(contest.id); }}><UserPlus size={17} aria-hidden="true" /></IconButton>}
      </div>)}</nav>
      {!selected ? query.error ? null : <div className="empty-state">{query.isLoading ? "대회 정보를 불러오는 중입니다." : mode === "admin" ? "새 대회를 등록해 주세요." : "게시된 대회 정보가 없습니다."}</div> : <article className={styles.detail}>
        <header><div><span className={styles.organizer}>{selected.organizer}</span><h2>{selected.name}</h2><p>{selected.summary}</p></div><a className={mode === "student" ? "primary-button button-brand" : "ghost-button"} href={selected.officialUrl} rel="noreferrer" target="_blank">공식 일정 확인 <ExternalLink aria-hidden="true" size={15} /></a></header>
        {mode === "admin" && <div className={styles.publishBar}><StatusBadge status={statusLabel[selected.status]} /><span>최근 수정 <time dateTime={selected.updatedAt}>{formatKoreaDateTime(selected.updatedAt)}</time></span>{selected.status !== "PUBLISHED" && <button className="primary-button" disabled={commands.publish.isPending} onClick={() => void feedback.run(() => commands.publish.execute({ id: selected.id, version: selected.version }))} type="button">학생에게 게시</button>}
          <IconButton popoverTarget={moreId} label={`${selected.name} 대회 더보기`}><MoreHorizontal aria-hidden="true" size={18} /></IconButton>
          <div key={selected.id} id={moreId} popover="auto" className={styles.more} role="group" aria-label={`${selected.name} 대회 작업`}>
            {selected.status === "PUBLISHED" && <button className="ghost-button" disabled={commands.end.isPending} onClick={() => void feedback.run(() => commands.end.execute({ id: selected.id, version: selected.version }))} popoverTarget={moreId} popoverTargetAction="hide" type="button">보관</button>}
            <button className="danger-button" disabled={commands.remove.isPending} onClick={() => setDeleteTarget(selected)} popoverTarget={moreId} popoverTargetAction="hide" type="button">삭제</button>
          </div>
        </div>}
        {query.canReadRegistrations && <ContestRegistrationsPanel key={selected.id} actions={query.canManageRegistrations ? commands : undefined} contestId={selected.id} contestName={selected.name} registrations={query.registrations} />}
        <section><h3>주요 일정과 절차</h3><small>운영자가 확인한 일정</small><ol>{selected.schedule.map((item, index) => <li key={`${index}-${item}`}><span>{index + 1}</span><div><strong>{item}</strong></div><CalendarDays size={18} /></li>)}</ol></section>
        <section><h3>이런 학생에게 잘 맞아요</h3><p>{selected.fit}</p></section>
        <section><h3>준비 체크리스트</h3><ol>{selected.preparation.map((item, index) => <li key={`${index}-${item}`}><span>{index + 1}</span><div><strong>{item}</strong><small>{index === 0 ? "공식 정보 확인" : index === 1 ? "수업과 연습" : "참가 전 점검"}</small></div><CheckCircle2 size={18} /></li>)}</ol></section>
        <aside><Flag size={18} /><p>참가를 희망하면 담당 강사와 먼저 상의해 현재 학습 단계와 준비 기간을 확인해 주세요.</p></aside>
      </article>}
    </section>}
    </>}
    {deleteTarget && <ContestDeleteDialog contest={deleteTarget} error={commands.remove.error} isPending={commands.remove.isPending} onClose={() => setDeleteTarget(null)} onConfirm={async () => { await commands.remove.execute({ id: deleteTarget.id, version: deleteTarget.version }); setDeleteTarget(null); }} />}
  </section>;
}

function ContestDeleteDialog({ contest, error, isPending, onClose, onConfirm }: { contest: ContestGuide; error: Error | null; isPending: boolean; onClose: () => void; onConfirm: () => Promise<void> }) {
  return <Modal ariaLabel="대회 삭제 확인" className={styles.deleteModal} dismissible={!isPending} onClose={onClose} title="대회 정보를 삭제할까요?">
    <div className={styles.deleteDialog}>
      <p><strong>{contest.name}</strong> 정보가 학생과 관리자 대회 목록에서 삭제됩니다.</p>
      <p>공식 출처에서 수집한 검수 이력은 기록으로 남습니다. 게시했던 대회 정보를 삭제하면 되돌릴 수 없습니다.</p>
      <p>현재 또는 이전 커리큘럼에서 참조하는 대회는 삭제할 수 없습니다. 이력이 있으면 대회를 보관해 기록을 남겨 주세요.</p>
      {error && <p className={styles.deleteError}>삭제하지 못했습니다. {error.message}</p>}
      <footer><button className="ghost-button" disabled={isPending} onClick={onClose} type="button">취소</button><button className="danger-button" disabled={isPending} onClick={() => void onConfirm().catch(() => undefined)} type="button">{isPending ? "삭제 중…" : "대회 삭제"}</button></footer>
    </div>
  </Modal>;
}

function ContestReviewPanel({ candidates, commands, contests, error, onRetry, sources }: { candidates: ContestState["query"]["candidates"]; commands: ContestState["commands"]; contests: ContestGuide[]; error: Error | null; onRetry: () => void; sources: ContestState["query"]["sources"] }) {
  const feedback = useActionFeedback();
  const pending = candidates.filter((item) => item.status === "PENDING");
  const hasKoiSource = sources.some((source) => source.adapterKey === "koi");
  const hasNypcSource = sources.some((source) => source.adapterKey === "nypc");
  const hasKcfSource = sources.some((source) => source.adapterKey === "kcf");
  const [candidateId, setCandidateId] = useState<string | null>(null);
  const [contestId, setContestId] = useState<string>("");
  const [editing, setEditing] = useState(false);
  const selected = candidates.find((item) => item.id === candidateId) ?? pending[0] ?? candidates[0] ?? null;
  const selectedContest = contests.find((item) => item.id === contestId) ?? null;
  const [diff, setDiff] = useState<ContestCandidateDiff | null>(null);
  const [diffKey, setDiffKey] = useState("");
  const [diffError, setDiffError] = useState("");
  const diffRequest = useRef(0);
  useEffect(() => setCandidateId((current) => candidates.some((item) => item.id === current) ? current : candidates.find((item) => item.status === "PENDING")?.id ?? candidates[0]?.id ?? null), [candidates]);
  const loadDiff = (candidate: ContestCandidate, nextContestId: string) => { const requestId = ++diffRequest.current; const key = `${candidate.id}:${nextContestId}`; setDiff(null); setDiffKey(""); setDiffError(""); void commands.compareCandidate.execute({ candidateId: candidate.id, contestId: nextContestId || null }).then((next) => { if (diffRequest.current === requestId) { setDiff(next); setDiffKey(key); } }).catch(() => { if (diffRequest.current === requestId) setDiffError("변경 내용을 비교하지 못했습니다. 다시 시도해 주세요."); }); };
  useEffect(() => { if (!selected || selected.status !== "PENDING") { diffRequest.current += 1; setContestId(""); setDiff(null); setDiffKey(""); setDiffError(""); return; } const nextId = selected.contestId ?? ""; setContestId(nextId); loadDiff(selected, nextId); }, [selected?.id, selected?.version]);
  const compareTo = (nextId: string) => { setContestId(nextId); if (selected) loadDiff(selected, nextId); };
  const comparisonReady = !!selected && diffKey === `${selected.id}:${contestId}` && !!diff && !diffError;
  return <section className={styles.reviewWorkspace}>
    <aside className={styles.sourceRail}><header><h3>공식 출처</h3><RefreshCw size={18} /></header>{sources.map((source) => <article key={source.id}><div><strong>{source.name}</strong><StatusBadge status={sourceStatusLabel[source.collectionStatus]} /></div><p>{source.allowedHost}</p><small>{source.lastAttemptAt ? <>최근 수집 <time dateTime={source.lastAttemptAt}>{formatKoreaDateTime(source.lastAttemptAt)}</time></> : "아직 수집하지 않았습니다."}</small>{source.lastFailureCode && <em>수집에 실패했습니다. 다시 시도해 주세요.</em>}<button className="ghost-button" disabled={!source.active || commands.collect.isPending} onClick={() => void feedback.run(() => commands.collect.execute(source))} type="button"><RefreshCw size={14} /> 지금 수집</button></article>)}{!hasKoiSource && !error && <SourcePreset description="한국정보올림피아드 공식 공고를 가져옵니다." error={commands.connectKoi.error} isPending={commands.connectKoi.isPending} label="KOI" name="KOI 공식 공지" onConnect={() => commands.connectKoi.execute(undefined)} />}{!hasNypcSource && !error && <SourcePreset description="NEXON Young Programmers Cup의 공식 공지와 일정을 가져옵니다." error={commands.connectNypc.error} isPending={commands.connectNypc.isPending} label="NYPC" name="NYPC 공식 공지" onConnect={() => commands.connectNypc.execute(undefined)} />}{!hasKcfSource && !error && <SourcePreset description="한국코드페어의 공식 운영요강과 일정을 가져옵니다." error={commands.connectKcf.error} isPending={commands.connectKcf.isPending} label="한국코드페어" name="한국코드페어 공식 공지" onConnect={() => commands.connectKcf.execute(undefined)} />}</aside>
    <div className={styles.reviewMain}>{feedback.notice}<header><div><h3>수집 정보 검토</h3><p>가져온 일정과 내용을 확인하고 새 대회로 게시하거나 기존 대회에 반영합니다.</p></div><SearchCheck size={24} /></header>{error ? <div className={styles.reviewError} role="alert"><span>{error.message}</span><button className="ghost-button" onClick={onRetry} type="button">다시 불러오기</button></div> : <div className={styles.reviewLayout}><nav aria-label="수집 정보 선택" className={styles.candidateList}>{candidates.map((candidate) => <button className="selected-row" aria-current={candidate.id === selected?.id ? "page" : undefined} key={candidate.id} onClick={() => { setCandidateId(candidate.id); setEditing(false); }} type="button"><span>{candidate.organizer}</span><strong>{candidate.name}</strong><SchedulePreview schedule={candidate.schedule} /><small>수집 시각 <time dateTime={candidate.collectedAt}>{formatKoreaDateTime(candidate.collectedAt)}</time> · {candidateStatusLabel[candidate.status]}</small></button>)}</nav>
      {!selected ? <div className="empty-state">검토할 수집 정보가 없습니다.</div> : editing ? <CandidateEditor initial={selected} isPending={commands.saveCandidate.isPending} onCancel={() => setEditing(false)} onSave={async (input) => { await commands.saveCandidate.execute(input); setEditing(false); }} /> : <article className={styles.candidateDetail}><header><div><StatusBadge status={candidateStatusLabel[selected.status]} /><h3>{selected.name}</h3><p>{selected.organizer} · 수집 시각 <time dateTime={selected.collectedAt}>{formatKoreaDateTime(selected.collectedAt)}</time></p></div><a className="ghost-button" href={selected.sourceUrl} rel="noreferrer" target="_blank">공식 원문 <ExternalLink size={14} /></a></header><p>{selected.summary}</p><CollectedSchedule schedule={selected.schedule} />{selected.status === "PENDING" && <><label className={styles.compareSelect}><span>이 정보를 어디에 반영할까요?</span><select aria-label="정보 반영 대상" onChange={(event) => compareTo(event.target.value)} value={contestId}><option value="">새 대회로 게시</option>{contests.map((contest) => <option key={contest.id} value={contest.id}>{contest.name}에 반영</option>)}</select></label>{contestId ? <section className={styles.diffPanel}><h4>기존 정보와 비교</h4>{commands.compareCandidate.isPending && !diffError ? <p>비교하는 중…</p> : diffError ? <div className={styles.diffFailure} role="alert"><span>{diffError}</span><button className="ghost-button" onClick={() => loadDiff(selected, contestId)} type="button">다시 비교</button></div> : diff?.changedFields.length ? <ul>{diff.changedFields.map((field) => <li key={field}><strong>{fieldLabel(field)}</strong><span><b>현재</b>{formatDiffValue(diff.fields[field]?.current)}</span><span><b>가져온 정보</b>{formatDiffValue(diff.fields[field]?.candidate)}</span></li>)}</ul> : comparisonReady ? <p>기존 정보와 달라진 내용이 없습니다.</p> : <p>비교 결과를 확인하고 있습니다.</p>}</section> : <CollectedInformation candidate={selected} />}<footer><button className={`ghost-button ${styles.excludeButton}`} disabled={commands.rejectCandidate.isPending} onClick={() => void feedback.run(() => commands.rejectCandidate.execute(selected))} type="button"><X size={15} /> 수집 정보 제외</button><IconButton label="가져온 정보 수정" onClick={() => setEditing(true)} type="button"><Pencil aria-hidden="true" size={17} /></IconButton><button className="primary-button" disabled={!comparisonReady || commands.publishCandidate.isPending} onClick={() => void feedback.run(() => commands.publishCandidate.execute({ candidateId: selected.id, candidateVersion: selected.version, contest: selectedContest }))} type="button">{contestId ? "선택 대회에 반영" : "새 대회로 게시"}</button></footer></>}</article>}
    </div>}</div>
  </section>;
}

function SourcePreset({ description, error, isPending, label, name, onConnect }: { description: string; error: Error | null; isPending: boolean; label: string; name: string; onConnect: () => Promise<unknown> }) {
  const feedback = useActionFeedback();
  return <section className={styles.sourcePreset}>{feedback.notice}<div><strong>{name}</strong><span>연결 가능</span></div><p>{description} 확인 전에는 학생에게 게시되지 않습니다.</p>{error && <em role="alert">연결하지 못했습니다. {error.message}</em>}<button className="primary-button" disabled={isPending} onClick={() => void feedback.run(onConnect)} type="button">{isPending ? "연결하고 수집하는 중…" : `${label} 출처 연결 및 수집`}</button></section>;
}

function CollectedSchedule({ schedule }: { schedule: string[] }) {
  return <section className={styles.collectedSchedule}><header><CalendarDays size={18} /><h4>가져온 일정</h4></header>{schedule.length ? <ol>{schedule.map((item, index) => <li key={`${index}-${item}`}><span>{index + 1}</span><p>{item}</p></li>)}</ol> : <p>공식 원문에서 확인된 일정이 없습니다. 게시 전에 직접 확인해 주세요.</p>}</section>;
}

function SchedulePreview({ schedule }: { schedule: string[] }) {
  return <p className={styles.schedulePreview}><CalendarDays aria-hidden="true" size={14} />{firstSchedule(schedule)}</p>;
}

function CollectedInformation({ candidate }: { candidate: ContestCandidate }) {
  return <section className={styles.importedPanel}><h4>가져온 정보</h4><dl><div><dt>주최</dt><dd>{candidate.organizer}</dd></div><div><dt>추천 대상</dt><dd>{candidate.fit}</dd></div><div><dt>공식 URL</dt><dd><a href={candidate.officialUrl} rel="noreferrer" target="_blank">{candidate.officialUrl}<ExternalLink size={13} /></a></dd></div><div><dt>준비 목록</dt><dd>{candidate.preparation.join(" · ")}</dd></div></dl></section>;
}

const fieldLabel = (field: string) => ({ name: "대회명", organizer: "주최", summary: "요약", fit: "추천 대상", officialUrl: "공식 URL", schedule: "일정과 절차", preparation: "준비 목록" }[field] ?? field);
const formatDiffValue = (value: unknown) => Array.isArray(value) ? value.join(" · ") : value == null || value === "" ? "없음" : String(value);

function CandidateEditor({ initial, isPending, onCancel, onSave }: { initial: ContestCandidate; isPending: boolean; onCancel: () => void; onSave: (input: SaveContestCandidateInput) => Promise<void> }) {
  const feedback = useActionFeedback();
  const [draft, setDraft] = useState<SaveContestCandidateInput>({ id: initial.id, name: initial.name, organizer: initial.organizer, summary: initial.summary, fit: initial.fit, officialUrl: initial.officialUrl, schedule: initial.schedule, preparation: initial.preparation, version: initial.version });
  const set = (key: keyof SaveContestCandidateInput, value: string | string[]) => setDraft((current) => ({ ...current, [key]: value }));
  const valid = draft.name.trim() && draft.organizer.trim() && draft.summary.trim() && draft.fit.trim() && isValidHttpsUrl(draft.officialUrl) && draft.schedule.some((item) => item.trim()) && draft.preparation.some((item) => item.trim());
  return <article onChange={feedback.clear} className={styles.editor}>{feedback.notice}<header><div><h3>{initial.name} 수집 정보 수정</h3></div><StatusBadge status="검토 필요" /></header><div className={styles.formGrid}><label><span>대회명</span><input aria-label="가져온 대회명" required onChange={(event) => set("name", event.target.value)} value={draft.name} /></label><label><span>주최</span><input aria-label="가져온 주최" required onChange={(event) => set("organizer", event.target.value)} value={draft.organizer} /></label><label className={styles.wide}><span>요약</span><textarea aria-label="가져온 요약" required onChange={(event) => set("summary", event.target.value)} rows={3} value={draft.summary} /></label><label className={styles.wide}><span>추천 대상</span><textarea aria-label="가져온 추천 대상" required onChange={(event) => set("fit", event.target.value)} rows={2} value={draft.fit} /></label><label className={styles.wide}><span>공식 URL · HTTPS</span><input aria-label="가져온 공식 URL" required onChange={(event) => set("officialUrl", event.target.value)} type="url" value={draft.officialUrl} /></label><label className={styles.wide}><span>일정과 절차 · 한 줄에 하나</span><textarea aria-label="가져온 일정과 절차" required onChange={(event) => set("schedule", event.target.value.split("\n"))} rows={4} value={draft.schedule.join("\n")} /></label><label className={styles.wide}><span>준비 목록 · 한 줄에 하나</span><textarea aria-label="가져온 준비 목록" required onChange={(event) => set("preparation", event.target.value.split("\n"))} rows={4} value={draft.preparation.join("\n")} /></label></div><footer><button className="ghost-button" onClick={onCancel} type="button">취소</button><button className="primary-button" disabled={!valid || isPending} onClick={() => void feedback.run(() => onSave({ ...draft, schedule: draft.schedule.map((item) => item.trim()).filter(Boolean), preparation: draft.preparation.map((item) => item.trim()).filter(Boolean) }))} type="button">수정 내용 저장</button></footer></article>;
}

function ContestEditor({ initial, isPending, onCancel, onDirtyChange, onSave }: { initial: ContestGuide | null; isPending: boolean; onCancel: () => void; onDirtyChange: (dirty: boolean) => void; onSave: (input: SaveContestInput) => Promise<void> }) {
  const [original] = useState<ContestFields>(initial ? { name: initial.name, organizer: initial.organizer, summary: initial.summary, fit: initial.fit, officialUrl: initial.officialUrl, schedule: initial.schedule, preparation: initial.preparation } : emptyDraft);
  const [draft, setDraft] = useState(original);
  const nameInput = useRef<HTMLInputElement>(null);
  useEffect(() => { nameInput.current?.focus(); }, []);
  const [validationError, setValidationError] = useState("");
  const set = (key: keyof ContestFields, value: string | string[]) => {
    const next = { ...draft, [key]: value };
    setValidationError("");
    setDraft(next);
    onDirtyChange(JSON.stringify(next) !== JSON.stringify(original));
  };
  const submit = async () => {
    const normalized = normalizedContestDraft(draft);
    const error = contestDraftError(normalized);
    if (error) { setValidationError(error); return; }
    setValidationError("");
    try { await onSave(initial ? { ...normalized, id: initial.id, version: initial.version } : { ...normalized, version: 0 }); } catch (cause) { setValidationError(cause instanceof Error ? cause.message : "저장하지 못했습니다. 다시 시도해 주세요."); }
  };
  return <form className={styles.editor} noValidate onSubmit={(event) => { event.preventDefault(); void submit(); }}><header><div><h3>{initial ? `${initial.name} 수정` : "새 대회 초안"}</h3><p>{initial ? "게시 정보와 학생 안내 내용을 함께 수정합니다." : "저장하면 작성 중 상태로 등록되며, 검토 후 학생에게 게시할 수 있습니다."}</p></div><StatusBadge status={initial ? statusLabel[initial.status] : "작성 중"} /></header><div className={styles.formGrid}><label><span>대회명</span><input ref={nameInput} aria-label="대회명" maxLength={150} onChange={(event) => set("name", event.target.value)} required value={draft.name} /></label><label><span>주최</span><input aria-label="주최" maxLength={150} onChange={(event) => set("organizer", event.target.value)} required value={draft.organizer} /></label><label className={styles.wide}><span>요약</span><textarea aria-label="요약" maxLength={500} onChange={(event) => set("summary", event.target.value)} required rows={3} value={draft.summary} /></label><label className={styles.wide}><span>추천 대상</span><textarea aria-label="추천 대상" maxLength={500} onChange={(event) => set("fit", event.target.value)} required rows={2} value={draft.fit} /></label><label className={styles.wide}><span>공식 URL · HTTPS</span><input aria-describedby="contest-url-hint" aria-label="공식 URL" autoComplete="url" maxLength={500} name="officialUrl" onChange={(event) => set("officialUrl", event.target.value)} placeholder="https://example.com/notice" required type="url" value={draft.officialUrl} /><small id="contest-url-hint">학생이 일정과 참가 자격을 최종 확인할 공식 공지 주소입니다.</small></label><label className={styles.wide}><span>주요 일정과 절차 · 한 줄에 하나</span><textarea aria-label="주요 일정과 절차" onChange={(event) => set("schedule", event.target.value.split("\n"))} required rows={5} value={draft.schedule.join("\n")} /></label><label className={styles.wide}><span>준비 체크리스트 · 한 줄에 하나</span><textarea aria-label="준비 체크리스트" onChange={(event) => set("preparation", event.target.value.split("\n"))} required rows={5} value={draft.preparation.join("\n")} /></label></div><footer><p className={validationError ? styles.formError : styles.formHint} role={validationError ? "alert" : undefined}>{validationError || (initial ? "필수 항목을 확인한 뒤 저장하세요." : "필수 항목을 입력한 뒤 초안으로 저장하세요.")}</p><button className="ghost-button" disabled={isPending} onClick={onCancel} type="button">취소</button><button className="primary-button" disabled={isPending} type="submit">{isPending ? "저장 중…" : initial ? "수정 내용 저장" : "초안 저장"}</button></footer></form>;
}
