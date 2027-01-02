import { ChevronRight } from "lucide-react";
import { useState } from "react";
import type { LearningBlock, LearningPage, StudentLearning, StudentLearningAccess } from "../../entities/lesson/student-learning";
import { duration, needsHelp, problem, verdict, when } from "./display";
import { AttemptViewer } from "./AttemptViewer";
import styles from "./LearningSummary.module.css";

type Target = { page: LearningPage; block: LearningBlock; label: string };

export function LearningSummary({ data, access }: { data: StudentLearning; access: StudentLearningAccess }) {
  const [target, setTarget] = useState<Target>();
  const [limit, setLimit] = useState(10);
  const rows = data.pages.flatMap(page => page.blocks.map((block, index) => ({
    page, block, label: problem(block.kind) + (page.blocks.length > 1 ? ` (${index + 1}/${page.blocks.length})` : ""),
  }))).sort((a, b) => Date.parse(b.block.submittedAt) - Date.parse(a.block.submittedAt));
  const unresolved = rows.filter(row => needsHelp(row.block));
  const today = data.pages.flatMap(page => page.todayActiveSeconds === null ? [] : [page.todayActiveSeconds]);
  const chapters = new Map<number, LearningPage[]>();
  for (const page of data.pages) {
    if (!chapters.has(page.lessonId)) chapters.set(page.lessonId, []);
    chapters.get(page.lessonId)?.push(page);
  }
  const first = unresolved[0];
  const hasActivity = rows.length || data.pages.some(p => p.visitedAt || p.completedAt || p.activeSeconds || p.explanationCount);
  const open = (row: Target) => setTarget(row);
  return <div className={styles.grid}>
    <section className={styles.focus}>
      <h3>지금 도울 문제</h3>
      {first ? <>
        <h4>{first.page.pageTitle}</h4>
        <p>{first.page.chapterTitle} · {first.label}</p>
        <p><strong>{verdict[first.block.status]}</strong>　{first.block.attempts}회 제출　{when(first.block.submittedAt)}</p>
        <button className="primary-button" type="button" onClick={() => open(first)}>최근 답안 보기</button>
        {unresolved.length > 1 && <details><summary>다른 미해결 문제 {unresolved.length - 1}개</summary>
          {unresolved.slice(1).map(row => <button type="button" key={`${row.page.unitId}:${row.block.kind}:${row.block.blockId}`} onClick={() => open(row)}>{row.page.pageTitle} · {row.label} · {verdict[row.block.status]}</button>)}
        </details>}
      </> : <p>{!hasActivity ? "아직 학습 기록이 없습니다." : rows.length ? "최근 답안에 오답이나 수정 요청, 실행 오류가 없습니다." : "제출한 답안이 없어 막힌 문제를 확인할 수 없습니다."}</p>}
    </section>
    <section>
      <h3>오늘 학습량 <small>{data.today}</small></h3>
      <dl>
        <div><dt>활동 시간</dt><dd>{duration(today.length ? today.reduce((a, b) => a + b, 0) : null)}</dd></div>
        <div><dt>제출</dt><dd>{rows.reduce((n, row) => n + row.block.todayAttempts, 0)}회</dd></div>
        <div><dt>해결한 문제</dt><dd>{rows.filter(row => row.block.solvedToday).length}개</dd></div>
      </dl>
      {today.length > 0 && today.length < data.pages.length && <small>시간이 측정된 {today.length}개 페이지 기준입니다.</small>}
    </section>
    <section>
      <h3>제출한 문제 <small>최근 제출순</small></h3>
      {!rows.length && <p>제출한 답안이 없습니다.</p>}
      {rows.slice(0, limit).map(row => <button key={`${row.page.unitId}:${row.block.kind}:${row.block.blockId}`} className={styles.row} type="button" onClick={() => open(row)}>
        <span><small>{row.page.chapterTitle} · {row.label}</small>{row.page.pageTitle}<small>{when(row.block.submittedAt)} · {row.block.attempts}회 제출</small></span>
        <b data-help={needsHelp(row.block)}>{verdict[row.block.status]}</b><ChevronRight size={16} aria-hidden="true" />
      </button>)}
      {rows.length > limit && <button className="ghost-button" type="button" onClick={() => setLimit(limit + 10)}>문제 더 보기</button>}
    </section>
    <section>
      <h3>페이지 진도 <small>{data.pages.filter(p => p.completedAt).length} / {data.pages.length} 완료</small></h3>
      {[...chapters.values()].map(pages => <details key={pages[0].lessonId}>
        <summary>{pages[0].chapterTitle} <small>{pages.filter(p => p.completedAt).length} / {pages.length}</small></summary>
        {pages.map(page => <div key={page.unitId} className={styles.unit}>{page.pageTitle}
          <small>{page.completedAt ? "완료" : page.visitedAt || page.blocks.length || page.activeSeconds ? "학습 중" : "시작 전"} · 활동 {duration(page.activeSeconds)}</small>
          <small>해설 {page.explanationCount}회 {page.lastExplanationAt && `(최근 ${when(page.lastExplanationAt)})`}</small>
        </div>)}
      </details>)}
    </section>
    {target && <AttemptViewer {...target} studentId={data.studentId} access={access} onClose={() => setTarget(undefined)} />}
  </div>;
}
