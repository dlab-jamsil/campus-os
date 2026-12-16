import { Plus } from "lucide-react";
import { IconButton } from "../../shared/ui/IconButton";
import { useEffect, useMemo, useState } from "react";
import { Link, useSearchParams } from "react-router-dom";
import type { CourseDefinition, RoadmapGroup } from "../../entities/models";
import { groupCoursesByTrack } from "../../entities/course/lib/course-groups";
import type { CourseLessonLink, LessonLinkOverviewItem } from "../../entities/course/model/lesson-links";
import { AsyncStateNotice } from "../../shared/ui/AsyncStateNotice";
import { SegmentedControl } from "../../shared/ui/SegmentedControl";
import { useConfirmation } from "../../shared/ui/useConfirmation";
import type { LessonCourseLinkAccess } from "./LessonCourseLinks";
import { AddCourseLessonsModal } from "./AddCourseLessonsModal";
import { CoursePicker } from "./CoursePicker";
import { CourseLinkDetail } from "./CourseLinkDetail";
import { CourseLinkConflicts, CourseLinkTable } from "./CourseLinkTable";
import styles from "./CourseLessonManager.module.css";

type Filter = "all" | "empty" | "attention";
type Props = {
  access: LessonCourseLinkAccess;
  tracks: RoadmapGroup[];
  /** 교안 게시. 교안 편집 권한이 있을 때만 받습니다. */
  onPublish?: (collectionId: string) => Promise<void>;
};

export function CourseLessonManager({ access, tracks, onPublish }: Props) {
  const [params, setParams] = useSearchParams();
  const filter: Filter = params.get("links") === "empty" ? "empty" : params.get("links") === "attention" ? "attention" : "all";
  const [overview, setOverview] = useState<Map<string, LessonLinkOverviewItem> | null>(null);
  const [overviewError, setOverviewError] = useState("");
  const [overviewRevision, setOverviewRevision] = useState(0);
  const { loadOverview } = access;
  useEffect(() => {
    const controller = new AbortController();
    void loadOverview(controller.signal)
      .then(items => { if (!controller.signal.aborted) { setOverview(new Map(items.map(item => [item.courseId, item]))); setOverviewError(""); } })
      .catch(() => { if (!controller.signal.aborted) setOverviewError("과정별 연결 수를 불러오지 못했습니다."); });
    return () => controller.abort();
  }, [loadOverview, overviewRevision]);

  // 개요를 받으면 사용자 범위(강사는 담당 반 과정)와 사용 중 과정으로 좁힙니다.
  const scoped = useMemo(() => overview ? access.courses.filter(course => overview.has(course.id)) : access.courses, [access.courses, overview]);
  const matches = (course: CourseDefinition) => {
    const item = overview?.get(course.id);
    return filter === "all" || (item && (filter === "empty" ? item.linkCount === 0 : item.contradictionCount > 0));
  };
  // 확인 필요에서 고친 과정이 바로 목록에서 사라지지 않도록 지금 보고 있는 과정은 필터를 바꿀 때까지 둡니다.
  const [sticky, setSticky] = useState<string | null>(null);
  const filtered = scoped.filter(item => matches(item) || item.id === sticky);
  const ordered = groupCoursesByTrack(filtered, tracks).flatMap(group => group.courses);
  const course = ordered.find(item => item.id === params.get("course")) ?? ordered[0];
  const courseId = course?.id;
  useEffect(() => { if (courseId) setSticky(courseId); }, [courseId]);
  const counts = { empty: overview ? [...overview.values()].filter(item => item.linkCount === 0).length : undefined, attention: overview ? [...overview.values()].filter(item => item.contradictionCount > 0).length : undefined };
  const describe = (item: CourseDefinition) => { const row = overview?.get(item.id); return !row ? undefined : row.contradictionCount ? "확인 필요" : row.linkCount ? `연결 ${row.linkCount}` : "연결 없음"; };

  const snapshot = courseId ? access.byCourse[courseId] : undefined;
  const links = (snapshot?.links ?? []).map(link => ({ ...link, allStudents: access.collections.find(item => item.id === link.collectionId)?.allStudents }));
  const [selectedId, setSelectedId] = useState<string | null>(params.get("focus"));
  const selected = links.find(item => item.collectionId === selectedId) ?? links[0];
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState("");
  const [pending, setPending] = useState(false);
  const [adding, setAdding] = useState(false);
  const [revision, setRevision] = useState(0);
  const [notice, setNotice] = useState("");
  const [previewClass, setPreviewClass] = useState("");
  const confirm = useConfirmation();
  const { load } = access;
  useEffect(() => {
    if (!courseId) return;
    const controller = new AbortController();
    setLoading(true); setError(""); setNotice(""); setAdding(false);
    void load(courseId, controller.signal).catch(cause => { if (!controller.signal.aborted) setError(cause instanceof Error ? cause.message : "교안 연결을 불러오지 못했습니다."); }).finally(() => { if (!controller.signal.aborted) setLoading(false); });
    return () => controller.abort();
  }, [courseId, load, revision]);
  const run = async (action: () => Promise<unknown>, message: string) => {
    if (pending) return;
    setPending(true); setError(""); setNotice("");
    try { await action(); setNotice(message); setOverviewRevision(value => value + 1); }
    catch (cause) { setError(cause instanceof Error ? cause.message : "변경을 저장하지 못했습니다."); throw cause; }
    finally { setPending(false); }
  };
  const change = (action: () => Promise<unknown>, message: string) => { void run(action, message).catch(() => undefined); };
  const disabled = pending || loading || !snapshot;
  const save = (next: Pick<CourseLessonLink, "collectionId" | "studentDefault">[]) => access.save(courseId!, next);
  const classes = access.classes.filter(item => item.courseId === courseId);
  const move = (index: number, offset: number) => { const next = [...links]; [next[index], next[index + offset]] = [next[index + offset], next[index]]; change(() => save(next), "교안 순서를 저장했습니다."); };
  const toggleDefault = (collectionId: string, checked: boolean) => change(() => save(links.map(item => item.collectionId === collectionId ? { ...item, studentDefault: checked } : item)), checked ? "과정 수강생 공개를 켰습니다." : "과정 수강생 공개를 껐습니다.");
  const publish = (link: CourseLessonLink) => change(async () => { await onPublish!(link.collectionId); await load(courseId!); }, `“${link.title}”을 게시했습니다. 이제 학생에게 보입니다.`);
  const setQuery = (changes: Record<string, string | null>) => { const next = new URLSearchParams(params); Object.entries(changes).forEach(([key, value]) => { if (value) next.set(key, value); else next.delete(key); }); setParams(next); };
  const filters = [{ value: "all" as const, label: "전체" }, { value: "empty" as const, label: "연결 없음", count: counts.empty }, { value: "attention" as const, label: "확인 필요", count: counts.attention }];

  return <section className={styles.manager} aria-label="교안 연결 관리">
    <header className={styles.heading}><div><h2>과정별 교안 연결</h2><p>{overview ? `과정 ${overview.size}개 · 연결 없음 ${counts.empty} · 확인 필요 ${counts.attention}` : "과정별 교안 순서와 학생에게 보이는 범위를 설정합니다."}</p></div><Link to="/lessons">교안 목록 열기</Link></header>
    <AsyncStateNotice {...access.catalogState} isPending={false} onRetry={access.catalogState.retry} />
    <AsyncStateNotice {...access.collectionState} isPending={false} onRetry={access.collectionState.retry} />
    <div className={styles.toolbar}>
      <div className={styles.picker}><CoursePicker ariaLabel="과정 선택" courses={filtered} describe={describe} disabled={pending} onChange={value => { setSelectedId(null); setQuery({ course: value, focus: null }); }} tracks={tracks} value={courseId ?? ""} /></div>
      <SegmentedControl ariaLabel="과정 연결 상태" onChange={value => { setSelectedId(null); setSticky(null); setQuery({ links: value === "all" ? null : value, course: null, focus: null }); }} options={filters} value={filter} />
      {overviewError && <p className={styles.inlineError} role="status">{overviewError}<button className={styles.textButton} onClick={() => setOverviewRevision(value => value + 1)} type="button">다시 불러오기</button></p>}
    </div>
    {!access.canEdit && <p className={styles.readOnly}>과정 연결과 과정 수강생 공개는 읽기 전용입니다. 담당 강사는 본인 반의 공개 설정을 바꿀 수 있습니다.</p>}
    {error && <div role="alert" className={styles.message}>{error}<button className="ghost-button" disabled={pending} type="button" onClick={() => setRevision(value => value + 1)}>다시 불러오기</button></div>}
    <p role="status" className={styles.status}>{notice}</p>
    {!course ? <p className={styles.emptyCourses} role="status">{filter === "attention" ? "공개 설정을 확인할 과정이 없습니다." : filter === "empty" ? "연결 없는 과정이 없습니다." : access.catalogState.isLoading ? "과정을 불러오는 중…" : "등록된 과정이 없습니다."}</p>
      : <div className={styles.panels}>
        <section className={styles.listPanel} aria-label="순서 있는 연결 목록">
          <div className={styles.panelHeading}><div><h3>{course.name}</h3><small>연결 교안 {links.length}개 · 위에서부터 학생에게 표시</small></div>{access.canEdit && <IconButton tone="primary" label="교안 추가" type="button" disabled={disabled || access.collectionState.isLoading || Boolean(access.collectionState.error)} onClick={() => setAdding(true)}><Plus aria-hidden="true" size={18} /></IconButton>}</div>
          <CourseLinkConflicts links={links} disabled={disabled} canEdit={access.canEdit} canPublish={Boolean(onPublish)} onPublish={publish} onTurnOffDefault={link => toggleDefault(link.collectionId, false)} />
          {loading && !snapshot ? <p role="status">교안 연결을 불러오는 중…</p> : !links.length ? <div className={styles.emptyLinks}><p>연결된 교안이 없습니다.</p>{access.canEdit && <p>교안 추가로 이 과정에서 쓸 교안을 연결해 주세요.</p>}</div>
            : <CourseLinkTable links={links} selectedId={selected?.collectionId} disabled={disabled} canEdit={access.canEdit} onSelect={setSelectedId} onMove={move} />}
        </section>
        <CourseLinkDetail links={links} selected={selected} classes={classes} classesLoading={access.classesLoading} classesError={access.classesError} retryClasses={access.retryClasses}
          canEdit={access.canEdit} disabled={disabled} previewClass={previewClass} onPreviewClass={setPreviewClass} onToggleDefault={toggleDefault}
          onOpenClass={(classId, collectionId, opened) => change(() => access.open(courseId!, classId, collectionId, opened), "반 공개 설정을 저장했습니다.")}
          onUnlink={collectionId => { void confirm({ title: "교안 연결을 해제할까요?", description: "이 과정의 연결과 반 공개 설정을 삭제합니다. 교안 원본은 유지됩니다.", confirmLabel: "연결 해제" }).then(accepted => { if (accepted) change(() => save(links.filter(item => item.collectionId !== collectionId)), "교안 연결을 해제했습니다."); }); }} />
      </div>}
    {adding && course && <AddCourseLessonsModal courseName={course.name} collections={access.collections} links={links} pending={pending} onClose={() => setAdding(false)} onAdd={async ids => { await run(() => access.save(course.id, [...links, ...ids.filter(id => !links.some(item => item.collectionId === id)).map(collectionId => ({ collectionId, studentDefault: false }))]), "교안을 목록 끝에 연결했습니다."); setAdding(false); }} />}
  </section>;
}
