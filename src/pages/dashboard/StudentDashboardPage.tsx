import { useLessonProgressOverview } from "../../features/lessons/useLessonProgressOverview";
import type { LoadProgressSummary } from "../../entities/lesson/progress-summary";
import { CalendarClock } from "lucide-react";
import type { ReactNode } from "react";
import type { LearningProgress } from "../../entities/course/api/course-roadmap-mapper";
import type { StudentDashboard } from "../../entities/dashboard/api/dashboard-repository";
import type { Lesson, LessonCollection, PageId } from "../../entities/models";
import { AsyncStateNotice } from "../../shared/ui/AsyncStateNotice";
import { studentStageLinks, StudentStageRoadmap, unassignedRoadmapMessage } from "../../features/students/StudentStageRoadmap";
import { StudentLearningPanel } from "../../features/dashboard/learning/StudentLearningPanel";
import { CurriculumPositionLine } from "../../features/curriculum-board/CurriculumPositionLine";
import type { CurriculumBoard, CurriculumPlacementState } from "../../entities/curriculum/models";
import styles from "./StudentDashboardPage.module.css";

type Navigate = (page: PageId, options?: { replace?: boolean; search?: string }) => void;
const attendanceLabel: Record<string, string> = { ABSENT: "결석", LATE: "지각" };
const makeupLabel: Record<string, string> = { REQUESTED: "보강 일정 확인 중", SCHEDULED: "보강 예정", COMPLETED: "보강 완료", SKIPPED: "보강 미진행" };

type BoardQuery<T> = { data: T | null; error: Error | null; isLoading: boolean; retry: () => void };

export function StudentDashboardPage({ curriculumBoard, curriculumPlacement, portfolioPanel, announcementPanel, dashboardError, dashboard, learningProgress, onNavigate, lessons, collections, lessonsLoading, lessonsError, onRetryLessons, onLoadProgressSummary }: { curriculumBoard: BoardQuery<CurriculumBoard>; curriculumPlacement: BoardQuery<CurriculumPlacementState>; portfolioPanel?: ReactNode; lessons: Lesson[]; collections: LessonCollection[]; lessonsLoading: boolean; lessonsError: Error | null; onRetryLessons: () => void; onLoadProgressSummary: LoadProgressSummary; announcementPanel: ReactNode; dashboardError: ReactNode; dashboard: StudentDashboard | null; learningProgress: { data: LearningProgress | null; error: Error | null; isLoading: boolean; retry: () => void }; onNavigate: Navigate }) {
  const assigned = new Set(collections.flatMap(collection => collection.lessonIds));
  const progress = useLessonProgressOverview(lessons.filter(lesson => assigned.has(lesson.id)), Boolean(dashboard) && !lessonsLoading && !lessonsError, onLoadProgressSummary);
  if (!dashboard) return <section className={styles.home}>{dashboardError ?? <div role="status">내 학습 정보를 불러오는 중입니다.</div>}{announcementPanel}</section>;
  const programs = learningProgress.data?.programs ?? [];
  const stageLinks = studentStageLinks(dashboard.enrolledCourses, id => onNavigate("lessons", { search: `?collection=${id}` }));
  return <section className={styles.home}>
    <StudentLearningPanel contexts={Object.fromEntries(collections.map((collection) => [collection.id, [...new Set(dashboard.enrolledCourses.filter((course) => String(course.lessonCollectionId) === collection.id).map((course) => `${course.courseName} · ${course.className}`))].join(" / ") || collection.course || collection.summary]))} lessons={lessons} collections={collections} isLoading={lessonsLoading || progress.loading} error={lessonsError?.message || progress.error} onRetry={lessonsError ? onRetryLessons : progress.retry} progress={progress.data} onOpen={(search) => onNavigate("lessons", { search })} />
    <section className={styles.layout}>
      <div className={styles.main}>
        <CurriculumPositionLine board={curriculumBoard} placement={curriculumPlacement} onOpenCurriculum={() => onNavigate("progress")} fallback={<div className={styles.roadmap}>
          <AsyncStateNotice error={learningProgress.error} isLoading={learningProgress.isLoading} isPending={false} onRetry={learningProgress.retry} />
          {!learningProgress.isLoading && !learningProgress.error && learningProgress.data && (programs.length
            ? <><StudentStageRoadmap programs={programs} stageLinks={stageLinks} /><button className="ghost-button" onClick={() => onNavigate("progress")} type="button">전체 로드맵</button></>
            : <p className={styles.empty}>{unassignedRoadmapMessage}</p>)}
        </div>} />
      </div>
      <aside className={styles.side}>
        <article className={`section-panel ${styles.attendance}`} aria-labelledby="attendance-notices-heading">
          <div className={styles.sideHeading}><CalendarClock aria-hidden="true" size={19} /><h2 id="attendance-notices-heading">출결·보강 일정</h2></div>
          {dashboard.attendanceNotices.length === 0 ? <p className={styles.empty}>확인할 결석이나 보강 일정이 없습니다.</p> : <ul>{dashboard.attendanceNotices.map((item) => <li key={item.sessionId}>
            <div><strong>{item.className}</strong><time dateTime={item.sessionDate}>{item.sessionDate}</time></div><span>{attendanceLabel[item.attendanceStatus] ?? item.attendanceStatus}</span><p>{item.makeupStatus ? makeupLabel[item.makeupStatus] ?? item.makeupStatus : item.attendanceStatus === "ABSENT" ? "보강 일정이 등록되지 않았습니다." : "지각으로 기록되었습니다."}{item.makeupDate ? ` · ${item.makeupDate}` : ""}</p>
          </li>)}</ul>}
        </article>
        <article className={`section-panel ${styles.summary}`}><strong>{dashboard.pendingAssessmentCount > 0 ? `미응시 평가 ${dashboard.pendingAssessmentCount}개` : "현재 응시할 평가가 없어요"}</strong>{dashboard.pendingAssessmentCount > 0 && <button className="ghost-button" onClick={() => onNavigate("testing")} type="button">진단 테스트 열기</button>}</article>
      </aside>
    </section>
    {portfolioPanel}
    {announcementPanel}
  </section>;
}
