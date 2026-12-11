import type { StudentDashboard } from "../../entities/dashboard/api/dashboard-repository";
import { studentStageLinks } from "../../features/students/StudentStageRoadmap";
import type { LearningProgress } from "../../entities/course/api/course-roadmap-mapper";
import { StudentLearningProgressPanel } from "../../features/students/StudentLearningProgressPanel";
import styles from "./LearningPathPage.module.css";

type ProgressBoundary = {
  canUpdate: boolean;
  command: { execute: (stageId: string) => Promise<void>; isPending: boolean; error: Error | null };
  query: { data: LearningProgress | null; isLoading: boolean; error: Error | null; retry: () => void };
};

export function LearningPathPage({ displayName, progress, enrolledCourses, onOpenBook }: {
  displayName: string;
  progress: ProgressBoundary;
  enrolledCourses: StudentDashboard["enrolledCourses"];
  onOpenBook: (collectionId: number) => void;
}) {
  return <section className={styles["learning-page"]}>
    <StudentLearningProgressPanel stageLinks={studentStageLinks(enrolledCourses, onOpenBook)} canUpdate={progress.canUpdate} commandError={progress.command.error} displayName={displayName} error={progress.query.error} isLoading={progress.query.isLoading} isPending={progress.command.isPending} onRetry={progress.query.retry} onUpdate={progress.command.execute} progress={progress.query.data} />
  </section>;
}
