import { ChevronLeft, ChevronRight } from "lucide-react";
import styles from "./ClassroomPager.module.css";

export function ClassroomPager({
  position, index,
  total,
  previous,
  next,
  nextChapter,
  readingPending,
  editing,
}: {
  position?: React.ReactNode;
  index: number;
  total: number;
  previous?: () => void;
  next?: () => void;
  nextChapter?: string;
  readingPending?: boolean;
  editing: boolean;
}) {
  const suffix = editing ? " 편집" : "";
  return (
    <nav data-reading-pending={readingPending || undefined} className={styles.pager} aria-label="페이지 이동">
      <button
        aria-label={"이전 페이지" + suffix}
        disabled={!previous}
        onClick={previous}
        type="button"
      >
        <ChevronLeft size={15} />
        이전
      </button>
      {position ?? <span aria-label={`챕터 내 ${index} / ${total}`}>
        {index} / {total}
      </span>}
      <button
        aria-label={
          nextChapter ? nextChapter + " 챕터로 이동" : "다음 페이지" + suffix
        }
        disabled={!next}
        onClick={next}
        type="button"
      >
        {nextChapter ? "다음 챕터" : "다음"}
        <ChevronRight size={15} />
      </button>
    </nav>
  );
}
