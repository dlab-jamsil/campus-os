import { History, Plus } from "lucide-react";
import { useEffect, useMemo, useRef, useState } from "react";
import type { ObjectiveSet } from "../../entities/objective/model/objective";
import { formatKoreaShortDateTime } from "../../shared/lib/korea-date";
import { AsyncStateNotice } from "../../shared/ui/AsyncStateNotice";
import { IconButton } from "../../shared/ui/IconButton";
import { InlineNotice } from "../../shared/ui/InlineNotice";
import { Modal } from "../../shared/ui/Modal";
import { useConfirmation } from "../../shared/ui/useConfirmation";
import { useUnsavedChanges } from "../../shared/ui/useUnsavedChanges";
import {
  collectionOwner, fieldPath, newObjective, objectiveLimits, sameDrafts, toDrafts, toInput, validateDrafts,
  type LessonObjectiveAccess, type ObjectiveDraft,
} from "./lesson-objective-draft";
import { LessonObjectiveHistory } from "./LessonObjectiveHistory";
import { LessonObjectiveRow } from "./LessonObjectiveRow";
import { LessonObjectiveView } from "./LessonObjectiveView";
import styles from "./LessonObjectives.module.css";
import viewStyles from "./LessonObjectiveView.module.css";

type Props = {
  access: LessonObjectiveAccess;
  collectionId: string;
  chapters: { id: string; title: string }[];
  onDirtyChange: (dirty: boolean) => void;
  onNotify: (message: string) => void;
  onError: (message: string) => void;
};

const savedBy = (set: Pick<ObjectiveSet, "updatedAt" | "updatedByName">) =>
  set.updatedByName ? `${set.updatedByName} · ${formatKoreaShortDateTime(set.updatedAt) ?? "시각 확인 필요"}` : "";

/** 교안 평가지표 탭. 목록 전체를 한 번에 저장하며 충돌하면 작성 내용을 유지한 채 최신 내용과 비교합니다. */
export function LessonObjectives({ access, collectionId, chapters, onDirtyChange, onNotify, onError }: Props) {
  const owner = useMemo(() => collectionOwner(collectionId), [collectionId]);
  const canEdit = access.canEdit(owner);
  const [set, setSet] = useState<ObjectiveSet | null>(null);
  const [saved, setSaved] = useState<ObjectiveDraft[]>([]);
  const [drafts, setDrafts] = useState<ObjectiveDraft[]>([]);
  const [loadState, setLoadState] = useState<{ loading: boolean; error: Error | null }>({ loading: true, error: null });
  const [reload, setReload] = useState(0);
  const [saving, setSaving] = useState(false);
  const [errors, setErrors] = useState(new Map<string, string>());
  const [formMessage, setFormMessage] = useState("");
  const [conflict, setConflict] = useState<{ latest: ObjectiveSet | null } | null>(null);
  const [viewingLatest, setViewingLatest] = useState(false);
  const [historyOpen, setHistoryOpen] = useState(false);
  // 첫 오류 초점은 알림 초점 효과 뒤에 실행되도록 상태로 요청합니다.
  const [focusRequest, setFocusRequest] = useState(0);
  const form = useRef<HTMLFormElement>(null);
  const notice = useRef<HTMLDivElement>(null);
  const summary = useRef<HTMLParagraphElement>(null);
  const confirm = useConfirmation();
  const { load, save: saveSet, error: describe, scopeKey } = access;

  // 충돌 처리 세대. 초안이나 기준본을 바꾸면 올려서 그 전에 시작한 최신본 조회 응답을 버립니다.
  const generation = useRef(0);
  const apply = (next: ObjectiveSet) => {
    generation.current += 1;
    const rows = toDrafts(next.items);
    setSet(next); setSaved(rows); setDrafts(rows); setErrors(new Map()); setFormMessage(""); setConflict(null);
  };
  useEffect(() => {
    const controller = new AbortController();
    setLoadState({ loading: true, error: null });
    load(owner, controller.signal).then(result => {
      if (controller.signal.aborted) return;
      apply(result); setLoadState({ loading: false, error: null });
    }).catch(cause => {
      if (controller.signal.aborted) return;
      const info = describe(cause);
      // 조회 실패에 공용 저장 문구(처리하지 못했어요)가 나오지 않게 합니다.
      setLoadState({ loading: false, error: new Error(info.status === 401 || info.status === 403 || info.status === 404 ? info.message : "평가지표를 불러오지 못했어요. 다시 시도해 주세요.") });
    });
    return () => controller.abort();
  }, [load, describe, owner, scopeKey, reload]);

  // 저장 버튼이 잠기면서 초점을 잃지 않도록 하단 바의 알림으로 초점을 옮깁니다.
  useEffect(() => { if (conflict || formMessage) notice.current?.focus(); }, [conflict, formMessage]);
  useEffect(() => {
    if (!focusRequest) return;
    const target = form.current?.querySelector<HTMLElement>("[data-objective-error]");
    if (!target) { notice.current?.focus(); return; }
    const field = target.matches("input, textarea, select, h2") ? target : target.querySelector<HTMLElement>("input, select");
    (field ?? target).focus(); target.scrollIntoView({ block: "center" });
  }, [focusRequest]);
  const dirty = set !== null && !sameDrafts(drafts, saved);
  useEffect(() => { onDirtyChange(dirty); }, [dirty, onDirtyChange]);
  useEffect(() => () => onDirtyChange(false), [onDirtyChange]);
  const { rememberField } = useUnsavedChanges(dirty, (from, to) => from.pathname !== to.pathname || from.search !== to.search);

  // 첫 오류 칸(행 오류면 지표 머리글)으로 초점과 화면을 옮깁니다. 대상이 없으면 저장 바 알림에 초점을 둡니다.
  const focusFirstError = () => setFocusRequest(value => value + 1);

  const update = (index: number, next: ObjectiveDraft) => {
    setDrafts(current => current.map((row, i) => i === index ? next : row));
    if (errors.size) setErrors(current => new Map([...current].filter(([path]) => !path.startsWith(`items[${index}]`))));
  };
  const move = (index: number, offset: -1 | 1) => {
    setDrafts(current => { const next = [...current]; [next[index], next[index + offset]] = [next[index + offset], next[index]]; return next; });
    setErrors(new Map());
  };
  const remove = async (index: number) => {
    const target = drafts[index];
    if (target.objectiveKey && !await confirm({
      title: "평가지표를 삭제할까요?",
      description: `‘${target.title.trim() || `지표 ${index + 1}`}’ 지표를 목록에서 뺍니다. 저장한 뒤에는 같은 지표를 되살릴 수 없고 새로 추가해야 해요.`,
      confirmLabel: "삭제", destructive: true,
    })) return;
    setDrafts(current => current.filter(row => row.id !== target.id)); setErrors(new Map());
  };
  const add = () => {
    const next = newObjective();
    setDrafts(current => [...current, next]);
    requestAnimationFrame(() => document.getElementById(`objective-${next.id}-title`)?.focus());
  };

  const submit = async (base = set) => {
    if (!base || saving) return;
    const local = validateDrafts(drafts);
    setFormMessage("");
    if (local.size) { setErrors(local); focusFirstError(); return; }
    setSaving(true); setErrors(new Map());
    try {
      // 충돌 후 내 내용으로 저장할 때도 편집할 수 없는 챕터 연결은 최신본을 따른다.
      const links = new Map(base.items.map(item => [item.objectiveKey, item.lessonIds]));
      const items = drafts.map(draft => draft.objectiveKey
        ? { ...draft, lessonIds: links.get(draft.objectiveKey) ?? draft.lessonIds }
        : draft);
      apply(await saveSet(owner, toInput(base.version, items)));
      onNotify("평가지표를 저장했습니다.");
      requestAnimationFrame(() => summary.current?.focus());
    } catch (cause) {
      const info = describe(cause);
      if (info.conflict) {
        const started = generation.current;
        const latest = await load(owner).catch(() => null);
        if (started !== generation.current) return;
        setConflict({ latest }); setFormMessage(info.message);
      } else if (info.paths.length) {
        // 저장 바 알림에도 어느 지표인지 적어 화면 밖 행 오류를 놓치지 않게 합니다.
        const rows = [...new Set(info.paths.map(path => Number(path.match(/^items\[(\d+)\]/)?.[1] ?? -1)).filter(row => row >= 0 && row < drafts.length))];
        setErrors(new Map(info.paths.map(path => [fieldPath(path), info.message])));
        setFormMessage(rows.length ? `지표 ${rows.map(row => row + 1).join(", ")} · ${info.message}` : info.message);
        focusFirstError();
      } else if (info.status === 400 || info.status === 422) setFormMessage(info.message);
      else onError(`${info.message} 작성한 내용은 이 화면에 남아 있어요.`);
    } finally { setSaving(false); }
  };
  // 최신본 재조회는 비교 대상만 갱신합니다. 작성 중인 초안은 사용자가 바꾸기를 확인할 때만 교체합니다.
  const [refetching, setRefetching] = useState(false);
  const refetchLatest = async () => {
    if (refetching) return;
    setRefetching(true);
    const started = generation.current;
    try { const latest = await load(owner); if (started === generation.current) setConflict({ latest }); }
    catch (cause) { if (started === generation.current) onError(`${describe(cause).message} 작성한 내용은 이 화면에 남아 있어요.`); }
    finally { setRefetching(false); }
  };
  // 최신본을 기준으로 삼아 내 초안을 다시 저장합니다. 실패해도 다음 저장은 최신 버전으로 보냅니다.
  const saveOverLatest = (latest: ObjectiveSet) => {
    // 바꾼 내용이 없으면 다른 사람의 저장을 덮어쓰지 않습니다.
    if (!dirty || sameDrafts(drafts, toDrafts(latest.items))) { apply(latest); return; }
    generation.current += 1;
    setSet(latest); setSaved(toDrafts(latest.items)); setConflict(null);
    void submit(latest);
  };
  const useLatest = async () => {
    const latest = conflict?.latest;
    if (!latest) return;
    if (!await confirm({ title: "최신 내용으로 바꿀까요?", description: "지금 작성한 평가지표 변경은 사라지고 먼저 저장된 내용을 불러와요.", confirmLabel: "최신 내용으로 바꾸기", destructive: true })) return;
    apply(latest);
  };


  if (loadState.loading || loadState.error) return <section className={styles.panel} aria-label="평가지표">
    <AsyncStateNotice error={loadState.error} isLoading={loadState.loading} isPending={false} onRetry={() => setReload(value => value + 1)} />
  </section>;
  if (!set) return null;

  const meta = savedBy(set);
  const header = <div className={styles.header}>
    <div><p ref={summary} tabIndex={-1} className={styles.summary}>{set.items.length ? `지표 ${set.items.length}개${meta ? ` · ${meta} 저장` : ""}` : "학생이 이 교안에서 도달할 목표와 단계별 채점 기준을 정해요."}</p></div>
    {set.revision > 0 && <IconButton label="평가지표 저장 이력" onClick={() => setHistoryOpen(true)}><History aria-hidden="true" size={18} /></IconButton>}
  </div>;
  const history = historyOpen && <LessonObjectiveHistory access={access} owner={owner} chapters={chapters} onClose={() => setHistoryOpen(false)} />;

  if (!canEdit) return <section className={styles.panel} aria-label="평가지표">
    {header}
    <InlineNotice>평가지표는 교안 편집 권한이 있어야 바꿀 수 있어요.</InlineNotice>
    <LessonObjectiveView items={set.items} chapters={chapters} label="평가지표 목록" />
    {history}
  </section>;

  const full = drafts.length >= objectiveLimits.items;
  const conflictBox = conflict && <div className={styles.conflict} role="alert" ref={notice} tabIndex={-1}>
        <div><p>{formMessage}</p><p>{conflict.latest?.updatedByName ? `${conflict.latest.updatedByName}님이 ${formatKoreaShortDateTime(conflict.latest.updatedAt) ?? "조금 전"}에 저장했어요. ` : ""}작성한 내용은 이 화면에 남아 있어요.</p></div>
        <div className={styles.conflictActions}>
          {conflict.latest && <button className="ghost-button" type="button" onClick={() => setViewingLatest(true)}>최신 내용 보기</button>}
          {conflict.latest ? <button className="ghost-button" type="button" disabled={saving} onClick={() => void useLatest()}>최신 내용으로 바꾸기</button>
            : <button className="ghost-button" type="button" disabled={refetching} onClick={() => void refetchLatest()}>{refetching ? "불러오는 중…" : "최신 내용 다시 불러오기"}</button>}
          {conflict.latest && <button className="ghost-button" type="button" disabled={saving || !dirty} onClick={() => void saveOverLatest(conflict.latest!)}>내 내용으로 저장</button>}
        </div>
      </div>;
  return <section className={styles.panel} aria-label="평가지표">
    {header}
    <form ref={form} noValidate onFocusCapture={rememberField} onSubmit={event => { event.preventDefault(); void submit(); }}>
      {!drafts.length ? <div className={styles.empty}>
        <p>{set.items.length ? "저장하면 모든 평가지표가 삭제돼요." : "아직 평가지표가 없어요. 지표를 추가해 목표와 채점 단계를 적어 주세요."}</p>
      </div> : <ol className={styles.rows} aria-label="평가지표 목록">
        {drafts.map((draft, index) => <li key={draft.id}>
          <LessonObjectiveRow draft={draft} index={index} count={drafts.length} errors={errors} disabled={saving}
            onChange={next => update(index, next)} onMove={offset => move(index, offset)} onRemove={() => void remove(index)} />
        </li>)}
      </ol>}
      <div className={styles.add}>
        <button className="ghost-button" type="button" disabled={saving || full} onClick={add}><Plus aria-hidden="true" size={16} />지표 추가</button>
        {full && <span className={styles.limit}>평가지표는 {objectiveLimits.items}개까지 저장할 수 있어요.</span>}
      </div>
      <div className={styles.actions}>
        {conflictBox}
        {!conflict && formMessage && <div className={styles.formError} role="alert" ref={notice} tabIndex={-1}>{formMessage} 작성한 내용은 이 화면에 남아 있어요.</div>}
        <div className={styles.saveActions}>
          <button className="ghost-button" type="button" disabled={saving || !dirty} onClick={() => apply(set)}>변경 취소</button>
          <button className="primary-button" type="submit" disabled={saving || !dirty || Boolean(conflict)}>{saving ? "저장 중…" : "평가지표 저장"}</button>
        </div>
      </div>
    </form>
    {viewingLatest && conflict?.latest && <Modal title="먼저 저장된 평가지표" className={viewStyles.dialog} onClose={() => setViewingLatest(false)}>
      <LessonObjectiveView items={conflict.latest.items} chapters={chapters} label="먼저 저장된 평가지표 목록" />
    </Modal>}
    {history}
  </section>;
}
