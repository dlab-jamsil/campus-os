import type { LessonLibraryAttention as Attention } from "../../entities/lesson/library-summary";
import styles from "./LessonLibraryAttention.module.css";

type Props = {
  attention: Attention;
  reviewBusy: boolean;
  reviewError: string;
  onReview: () => void;
  onShowAttention: () => void;
  /** 공개 설정 모순은 고치는 곳(과정별 교안 연결의 확인 필요)으로 보냅니다. */
  onShowVisibility: () => void;
};

type Cell = { key: string; count: number; title: string; detail: string; action: string; run: () => void; busy?: boolean };

/** 교안 목록 맨 위의 처리할 것. 0건 칸은 동작 없이 접고, 모두 0이면 영역을 그리지 않습니다. */
export function LessonLibraryAttention({ attention, reviewBusy, reviewError, onReview, onShowAttention, onShowVisibility }: Props) {
  const cells: Cell[] = [
    { key: "review", count: attention.pendingReviewCount, title: "검토 대기 답안", detail: attention.pendingReviewCount ? `교안 ${attention.pendingReviewCollectionCount}개 · 학생 ${attention.pendingReviewStudentCount}명` : "검토할 답안이 없습니다", action: "답안 확인", run: onReview, busy: reviewBusy },
    { key: "visibility", count: attention.contradictionLinkCount, title: "공개 설정 확인", detail: "게시하면 해당 과정의 모든 반에 공개되는 교안", action: "공개 설정 보기", run: onShowVisibility },
    { key: "empty", count: attention.emptyCollectionCount, title: "챕터 없는 교안", detail: "학생에게 빈 교안으로 보입니다", action: "보기", run: onShowAttention },
  ];
  const open = cells.filter(cell => cell.count > 0);
  if (!open.length) return null;
  const first = open[0];
  return <section aria-label="처리할 것" className={styles.attention} data-multiple={open.length > 1} data-testid="lesson-library-attention">
    {cells.map(cell => <div className={styles.cell} data-empty={cell.count === 0} data-first={cell === first} key={cell.key} data-cell={cell.key}>
      <span className={styles.count}>{cell.count}</span>
      <span className={styles.text}>
        <strong>{cell.title}</strong>
        <span className={styles.detail}>{cell.detail}</span>
        {open.length > 1 && <span className={styles.position}>처리할 것 {open.length}개 중 1</span>}
      </span>
      {cell.count > 0 && <button className={styles.link} disabled={cell.busy} onClick={cell.run} type="button">{cell.busy ? "여는 중…" : cell.action}</button>}
    </div>)}
    {reviewError && <p className={styles.error} role="alert">{reviewError}</p>}
  </section>;
}
