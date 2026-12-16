/** 교안 목록(관리자·강사)의 교안 단위 요약. BE `GET /v1/lesson-collections/summary` 계약. */
export const lessonLibraryStatuses = ["ALL", "PUBLISHED", "DRAFT", "ATTENTION"] as const;
export const lessonLibrarySorts = ["UPDATED_DESC", "TITLE"] as const;
export type LessonLibraryStatus = (typeof lessonLibraryStatuses)[number];
export type LessonLibrarySort = (typeof lessonLibrarySorts)[number];
/** MINE은 강사 본인 담당 반 과정에 연결된 교안만입니다. */
export type LessonLibraryScope = "ALL" | "MINE";

export const LESSON_LIBRARY_PAGE_SIZE = 20;

export type LessonLibraryQuery = {
  query: string;
  courseId: string | null;
  status: LessonLibraryStatus;
  scope: LessonLibraryScope;
  sort: LessonLibrarySort;
  page: number;
  size: number;
};

export type LessonLibraryItem = {
  collectionId: string;
  title: string;
  published: boolean; allStudents?: boolean;
  chapterCount: number;
  unitCount: number;
  /** 교안·챕터·페이지 수정 중 가장 최근 시각입니다. */
  updatedAt: string | null;
  courseLinks: { count: number; first: { courseId: string; courseName: string } | null };
  /** contradiction은 게시 전인데 과정 수강생 공개가 켜진 연결이 있다는 뜻입니다. */
  visibility: { studentDefaultLinkCount: number; openedClassCount: number; contradiction: boolean };
  /** 최근 30일 안에 한 페이지 이상 방문한 학생 수입니다. */
  learningStudentCount: number;
  progressTargetStudentCount?: number | null;
  inProgressStudentCount?: number | null;
  completedStudentCount?: number | null;
  pendingReviewCount: number;
};

/** 필터와 무관하게 사용자 범위 전체 기준입니다. */
export type LessonLibraryAttention = {
  pendingReviewCount: number;
  pendingReviewCollectionCount: number;
  pendingReviewStudentCount: number;
  contradictionLinkCount: number;
  emptyCollectionCount: number;
};

export type LessonLibrarySummary = {
  content: LessonLibraryItem[];
  page: number;
  size: number;
  totalElements: number;
  totalPages: number;
  attention: LessonLibraryAttention;
};

export type LessonLibraryAccess = {
  summary: (query: LessonLibraryQuery, signal?: AbortSignal) => Promise<LessonLibrarySummary>;
  /** 가장 오래된 검토 대기 답안이 있는 교안입니다. 없으면 null입니다. */
  oldestPendingReview: (signal?: AbortSignal) => Promise<{ collectionId: string } | null>;
};

export type LessonLibraryVisibility = { label: string; tone: "normal" | "muted" | "warn" };

/** 학생 공개 열의 보조 문구. 모순(게시 전 + 과정 수강생 공개)은 경고로 보여 줍니다. 연결이 없으면 `—`입니다. */
export function lessonLibraryVisibility(item: Pick<LessonLibraryItem, "published" | "allStudents" | "visibility" | "courseLinks">): LessonLibraryVisibility {
  const { studentDefaultLinkCount, openedClassCount, contradiction } = item.visibility;
  if (item.published && item.allStudents) return { label: "전체 학생 공개", tone: "normal" };
  // 연결 과정이 없으면 공개할 반 자체가 없습니다. 연결 과정 칸의 `연결 없음`으로 충분하므로 비워 둡니다.
  if (item.courseLinks.count === 0 && !contradiction) return { label: "—", tone: "muted" };
  if (contradiction) return { label: "과정 수강생 공개 켜짐", tone: "warn" };
  if (!item.published) return { label: "학생에게 안 보임", tone: "muted" };
  if (studentDefaultLinkCount > 0) return { label: "과정 수강생 공개", tone: "normal" };
  if (openedClassCount > 0) return { label: `${openedClassCount}개 반에만 공개`, tone: "normal" };
  return { label: "공개한 반 없음", tone: "muted" };
}
