import { BookOpenText } from "lucide-react";
import { AsyncStateNotice } from "../../shared/ui/AsyncStateNotice";
import styles from "./LessonsPage.module.css";

export type LessonLibraryLoadState = { error: Error | null; isLoading: boolean; retry: () => void };

export function UnavailableLesson({ loadState, onBack }: { loadState: LessonLibraryLoadState; onBack: () => void }) {
  return <section className={styles.emptyLessons}>
    {loadState.isLoading || loadState.error
      ? <LibraryNotice {...loadState} />
      : <><BookOpenText aria-hidden="true" size={24} /><strong>이 교안을 열 수 없습니다.</strong></>}
    <button className="ghost-button" type="button" onClick={onBack}>교안 목록</button>
  </section>;
}

export function EmptyLessonLibrary({ searching, student }: { searching: boolean; student: boolean }) {
  return <div className={styles.emptyLessons}>
    <BookOpenText aria-hidden="true" size={24} />
    <strong>{searching ? "검색 결과가 없습니다." : "등록된 교안이 없습니다."}</strong>
    <span>{searching ? "다른 검색어를 입력해 보세요." : student ? "수업에 교안이 배정되면 여기에 표시됩니다." : "첫 교안을 만들어 보세요. 교안 연결 관리에서 과정에 연결할 수 있습니다."}</span>
  </div>;
}

export function LibraryNotice(loadState: LessonLibraryLoadState) {
  return <AsyncStateNotice error={loadState.error} isLoading={loadState.isLoading} isPending={false} onRetry={loadState.retry} />;
}
