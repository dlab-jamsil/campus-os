import { discardPrompts } from "../../shared/ui/discardPrompts";
import { ArrowLeft, Columns3, List, MessageSquarePlus, RotateCcw } from "lucide-react";
import { IconButton } from "../../shared/ui/IconButton";
import { useDiscardConfirmation, useHasUnsavedChanges } from "../../shared/ui/useUnsavedChanges";
import { useEffect, useRef, useState } from "react";
import type { CounselingResult, CounselingContactInput, CounselingDetail, CounselingLead, CreateCounselingLeadInput, LeadStatus } from "../../entities/counseling/api/counseling-repository";
import { FormField, TextInput } from "../../shared/ui/FormControls";
import { PageTabs } from "../../shared/ui/PageTabs";
import { CounselingDetailPanel } from "./CounselingDetailPanel";
import { guardianRole } from "../../entities/guardian/guardian-display";
import { closedCounselingStatus, counselingTabOf, counselingTabs, shortDate, counselingLanes, counselingStatusLabels, type CounselingTab } from "./counseling-view";
import styles from "./CounselingPage.module.css";
import { LoadingSkeleton } from "../../shared/ui/LoadingSkeleton";
import { CounselingCreateModal } from "./CounselingCreateModal";

const guardianLabel = (lead: CounselingLead) => guardianRole({ relationship: lead.guardianRelationship });

function contactLabel(contact: CounselingLead["lastTrialGuideContact"]) {
  if (contact === undefined) return "확인 불가";
  if (contact === null) return "아직 안 함";
  return shortDate(contact.occurredAt) + (contact.type === "SMS" ? " 문자" : " 전화");
}

function LeadRow({ lead, onOpen, selected }: { lead: CounselingLead; onOpen: (row: HTMLButtonElement) => void; selected: boolean }) {
  return <button aria-current={selected ? "true" : undefined} className={`${styles.leadRow} selected-row`} onClick={event => onOpen(event.currentTarget)} type="button">
    <span className={styles.identity}><strong>{lead.studentName}</strong><small>{lead.grade ?? "학년 미정"} · {guardianLabel(lead)}</small></span>
    <span className={styles.leadStatus} data-status={lead.status}>{counselingStatusLabels[lead.status]}</span>
    <span><small>문의 온 날</small>{shortDate(lead.createdAt)}</span>
    <span><small>체험 수업</small>{shortDate(lead.trialClassAt)}</span>
    <span><small>체험 안내 연락</small>{contactLabel(lead.lastTrialGuideContact)}</span>
    <span><small>상담 후 연락</small>{contactLabel(lead.lastFollowUpContact)}</span>
  </button>;
}

type StatusFilter = CounselingTab | "ALL";

type CounselingPageProps = {
  classOptions: Array<{ id: number; label: string; description?: string }>;
  courseOptions: Array<{ id: number; label: string }>;
  conflictId: number | null;
  createError: Error | null;
  detail: CounselingDetail | null;
  error: Error | null;
  isLoading: boolean;
  isPending: boolean;
  leads: CounselingLead[];
  onSaveResult: (result: CounselingResult) => Promise<unknown>;
  onChangeStatus: (input: { status: LeadStatus; nextContactAt: string | null }) => Promise<unknown>;
  onRevealPhone: (leadId: number) => Promise<string>;
  onCompleteContact: (input: CounselingContactInput) => Promise<unknown>;
  onConvert: (classId: number) => Promise<unknown>;
  onCreate: (input: CreateCounselingLeadInput) => Promise<unknown>;
  onRetry: () => void;
  onSaveMemo: (memo: string) => Promise<unknown>;
  onSelect: (id: number | null) => Promise<void>;
  selectedId: number | null;
};

export function CounselingPage({ classOptions, courseOptions, conflictId, createError, detail, error, isLoading, isPending, leads, onSaveResult, onChangeStatus, onCompleteContact, onRevealPhone, onConvert, onCreate, onRetry, onSaveMemo, onSelect, selectedId }: CounselingPageProps) {
  const hasDirty = useHasUnsavedChanges();
  const { confirmDiscard } = useDiscardConfirmation();
  const [createOpen, setCreateOpen] = useState(false);
  const [requestedStatus, setStatusFilter] = useState<StatusFilter>("active");
  const [requestedSearch, setSearch] = useState("");
  const [closedOpen, setClosedOpen] = useState(false);
  const [board, setBoard] = useState(false);
  const [openedId, setOpenedId] = useState<number | null>(null);
  const back = useRef<HTMLButtonElement>(null);
  const origin = useRef<{ row: HTMLButtonElement; y: number } | null>(null);
  const matches = (lead: CounselingLead, query: string) =>
    [lead.studentName, guardianLabel(lead), lead.interestedCourseName, lead.assigneeName]
      .join(" ").toLowerCase().includes(query.trim().toLowerCase());
  const inStatus = (lead: CounselingLead, filter: StatusFilter) =>
    filter === "ALL" || counselingTabOf(lead.status) === filter;
  // 409 재조회로 조건이 달라져도 편집 패널이 한 번이라도 사라지면 초안이 유실된다.
  const conflicted = conflictId !== null && conflictId === selectedId && hasDirty()
    ? leads.find(lead => lead.leadId === conflictId) : undefined;
  const search = conflicted && !matches(conflicted, requestedSearch) ? "" : requestedSearch;
  const statusFilter = conflicted && !inStatus(conflicted, requestedStatus) ? counselingTabOf(conflicted.status) : requestedStatus;
  useEffect(() => {
    if (requestedSearch !== search) setSearch(search);
    if (requestedStatus !== statusFilter) setStatusFilter(statusFilter);
  }, [requestedSearch, requestedStatus, search, statusFilter]);

  const results = leads.filter(lead => matches(lead, search));
  const filtered = results.filter(lead => inStatus(lead, statusFilter));
  const selected = filtered.find(lead => lead.leadId === selectedId);
  const detailOpen = !!selected && selectedId === openedId;
  const closed = filtered.filter(lead => lead.status === closedCounselingStatus);
  const closedExpanded = closedOpen || selected?.status === closedCounselingStatus;

  useEffect(() => {
    if (selectedId !== null && !selected) { setOpenedId(null); void onSelect(null); }
  }, [selectedId, selected, onSelect]);

  const filterBy = (query: string, filter: StatusFilter) => {
    const apply = () => { setSearch(query); setStatusFilter(filter); };
    if (selected && (!matches(selected, query) || !inStatus(selected, filter))) {
      confirmDiscard(() => { void onSelect(null); setOpenedId(null); apply(); });
    } else apply();
  };
  const openLead = (id: number, row: HTMLButtonElement) => {
    const open = () => {
      origin.current = { row, y: window.scrollY };
      setOpenedId(id);
      if (id !== selectedId || error) void onSelect(id);
    };
    if (id === selectedId) open();
    else confirmDiscard(open, discardPrompts.move);
  };
  useEffect(() => {
    if (detailOpen && back.current?.offsetWidth) {
      window.scrollTo(0, 0);
      back.current.focus({ preventScroll: true });
    } else if (!detailOpen && origin.current) {
      const { row, y } = origin.current;
      origin.current = null;
      if (row.isConnected && window.matchMedia("(max-width: 900px)").matches) {
        window.scrollTo(0, y);
        row.focus({ preventScroll: true });
      }
    }
  }, [detailOpen]);
  const renderRow = (lead: CounselingLead) => <LeadRow key={lead.leadId} lead={lead} onOpen={row => openLead(lead.leadId, row)} selected={selectedId === lead.leadId} />;
  const statusOptions: Array<{ value: StatusFilter; label: string; count: number }> = counselingTabs.map(tab => ({
    ...tab, count: results.filter(lead => inStatus(lead, tab.value)).length,
  }));
  if (board) statusOptions.unshift({ count: results.length, label: "전체", value: "ALL" });
  const listFilter = statusFilter === "ALL" ? selected ? counselingTabOf(selected.status) : "active" : statusFilter;
  useEffect(() => {
    if (!board) return;
    const narrow = window.matchMedia("(max-width: 1279px)");
    const switchToList = () => {
      if (narrow.matches) { setStatusFilter(listFilter); setBoard(false); }
    };
    narrow.addEventListener("change", switchToList);
    return () => narrow.removeEventListener("change", switchToList);
  }, [board, listFilter]);

  if (error && leads.length === 0) {
    return <section className="section-panel" role="alert"><p>{error.message}</p><button className="ghost-button" onClick={onRetry} type="button">다시 불러오기</button></section>;
  }
  if (isLoading && leads.length === 0) return <LoadingSkeleton label="상담 목록을 불러오는 중" rows={6} variant="table" />;
  return (
    <section className={styles.page} data-testid="counseling-page" data-open={detailOpen} data-board={board}>
      <article className={`section-panel ${styles.main}`}>
        <div className={styles.commandBar}>
          <IconButton className={styles.viewToggle} label={board ? "목록 보기" : "칸반 보기"} onClick={() => { setStatusFilter(board ? listFilter : "ALL"); setBoard(!board); }}>
            {board ? <List size={17} /> : <Columns3 size={17} />}
          </IconButton>
          <button className="primary-button" onClick={() => confirmDiscard(() => { if (hasDirty()) void onSelect(null); setCreateOpen(true); }, discardPrompts.move)} type="button">
            <MessageSquarePlus aria-hidden="true" size={17} />새 상담 등록
          </button>
        </div>
        <div className={styles.filters}>
          <FormField className={styles.searchField} label="검색">
            <TextInput aria-label="상담 검색" onChange={(event) => filterBy(event.target.value, statusFilter)} placeholder="학생, 보호자, 과정, 담당 검색" value={search} />
          </FormField>
          <PageTabs id="counseling-status" controls="counseling-results" ariaLabel="상담 상태" onChange={filter => filterBy(search, filter)} options={statusOptions} value={statusFilter} />
        </div>

        <div role="tabpanel" id="counseling-results" aria-labelledby={`counseling-status-${statusFilter}-tab`}>
        <div className={styles.list} role="region" aria-label="상담 목록">
          {!board || statusFilter === "closed" ? filtered.map(renderRow) : <>
          <div className={styles.board}>
            {counselingLanes.filter((lane) => statusFilter === "ALL" || statusFilter === counselingTabOf(lane.statuses[0])).map((lane) => {
              const items = filtered.filter((lead) => lane.statuses.includes(lead.status));
              return <section aria-labelledby={`counseling-lane-${lane.id}`} className={styles.column} data-lane={lane.id} key={lane.id}>
                <header className={styles.laneHeader}>
                  <h3 id={`counseling-lane-${lane.id}`}>{lane.label}</h3>
                  <small>{lane.scope}</small>
                </header>
                {items.length === 0 && filtered.length > 0 && <p className={styles.laneEmpty}>{lane.empty}</p>}
                {items.map(renderRow)}
              </section>;
            })}
          </div>
          {closed.length > 0 && <section aria-label="종료한 상담" className={styles.closed}>
            <button aria-controls="counseling-closed-list" aria-expanded={closedExpanded} className="ghost-button" onClick={() => {
              if (selected?.status === closedCounselingStatus) confirmDiscard(() => { void onSelect(null); setClosedOpen(false); });
              else setClosedOpen(!closedExpanded);
            }} type="button">
              종료 {closed.length}건 · {closedExpanded ? "접기" : "더보기"}
            </button>
            {closedExpanded && <div className={styles.closedList} id="counseling-closed-list">
              {closed.map(renderRow)}
            </div>}
          </section>}
          </>}
          {filtered.length === 0 && (
            <div className={styles.empty} role="status">
              <strong>{leads.length === 0 ? "등록된 상담이 없습니다." : "조건에 맞는 상담이 없습니다."}</strong>
              <span>{leads.length === 0 ? "새 상담을 등록해 주세요." : "검색어나 상태 필터를 바꿔 보세요."}</span>
              {leads.length > 0 && <IconButton label="필터 초기화" onClick={() => { setSearch(""); setStatusFilter(board ? "ALL" : "active"); }} type="button"><RotateCcw aria-hidden="true" size={17} /></IconButton>}
            </div>
          )}
        </div>
        </div>
      </article>

      {selected && <div className={styles.detail}>
        <button ref={back} className={`ghost-button ${styles.back}`} type="button" onClick={() => confirmDiscard(() => {
          setOpenedId(null);
          void onSelect(null);
        }, discardPrompts.move)}><ArrowLeft aria-hidden="true" size={17} />상담 목록</button>
        {error && <div role="alert"><p>상담 상세를 불러오지 못했습니다.</p><button className="ghost-button" onClick={() => selectedId ? void onSelect(selectedId) : onRetry()} type="button">상세 다시 불러오기</button></div>}
        {isLoading && !detail && <LoadingSkeleton label="상담 상세를 불러오는 중" />}
        {detail && detail.lead.leadId === selectedId && <CounselingDetailPanel onRevealPhone={onRevealPhone} key={detail.lead.leadId} matchesFilter={lead => matches(lead, search) && inStatus(lead, statusFilter)} onEdit={() => setOpenedId(selectedId)} courseOptions={courseOptions} classOptions={classOptions} detail={detail} onSaveResult={onSaveResult} onChangeStatus={onChangeStatus} onCompleteContact={onCompleteContact} onConvert={onConvert} onSaveMemo={onSaveMemo} />}
      </div>}
      {createOpen && <CounselingCreateModal courses={courseOptions} error={createError} isPending={isPending} onClose={() => setCreateOpen(false)} onCreate={async input => { const saved = await onCreate(input); setStatusFilter("active"); setSearch(""); return saved; }} />}
    </section>
  );
}
