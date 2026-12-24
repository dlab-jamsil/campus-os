// Synthetic schemaVersion 2 parent report following BE #535 ParentReport (docs/PARENT_PORTAL_API.md #534).
const attendanceSummary = { from: "2026-09-01", through: "2026-12-01", total: 12, present: 10, late: 1, absent: 1, unconfirmed: 0, scheduledMakeups: 0, completedMakeups: 1, entries: [{ date: "2026-11-14", sessionNumber: 10, status: "ABSENT", makeupStatus: "COMPLETED" }, { date: "2026-11-21", sessionNumber: 11, status: "PRESENT", makeupStatus: null }] };
const work = { id: 21, courseId: 71, courseName: "Python C1", title: "날씨 알림 프로그램", description: "조건문으로 날씨에 맞는 준비물을 알려 줍니다.", tool: "PYGAME", sourceUrl: null, mediaType: "NONE", mediaUrl: null, mediaAltText: null, featured: false, publicComment: null, publishedAt: "2026-11-30T03:00:00Z" };
export const rubricAttainment = { scale: "RUBRIC", passLevel: 3, passedGoals: 2, scoredGoals: 3, totalGoals: 3, rate: 0.6667 };
export const blockReport = {
  id: 31, semesterId: 11, semesterName: "2026 가을학기", courseId: 71, courseName: "Python C1", phase: "ENDING", authorName: "테스트강사", publisherName: "테스트강사",
  body: "조건문과 반복문을 연결해 작은 프로그램을 완성했습니다.", sharedAt: "2026-12-02T03:00:00Z", kind: "REPORT", sections: null, attendanceSummary, approvedWorks: [work],
  schemaVersion: 2, templateName: "마무리 기본", templateRevision: 3, attainment: rubricAttainment,
  blocks: [
    { key: "attendance", type: "ATTENDANCE", label: "이번 학기 출결", value: { summary: attendanceSummary } },
    { key: "metrics", type: "METRICS", label: "학습 지표", value: { items: [{ metric: "ATTENDANCE", value: 92 }, { metric: "LESSON_PROGRESS", value: 85 }, { metric: "WORK_COUNT", value: 3 }] } },
    { key: "goalScores", type: "GOAL_SCORES", label: "학기 목표 도달", value: { attainment: rubricAttainment, items: [
      { goalKey: "loop", title: "반복문으로 같은 동작을 줄일 수 있다", levels: 4, value: 4, levelLabel: "스스로 응용", comment: "새 문제에도 반복문을 먼저 떠올려요.", rate: 1, passed: true },
      { goalKey: "if", title: "조건에 따라 다른 결과를 만들 수 있다", levels: 4, value: 3, levelLabel: "혼자 해결", comment: "", rate: 0.75, passed: true },
      { goalKey: "debug", title: "오류 메시지를 읽고 원인을 찾을 수 있다", levels: 4, value: 2, levelLabel: "도움 받아 해결", comment: "오류 줄 번호부터 함께 보는 연습을 이어 갑니다.", rate: 0.5, passed: false },
    ] } },
    { key: "strengths", type: "STRENGTHS", label: "잘한 점", value: { items: [{ goalKey: "loop", goalTitle: "반복문으로 같은 동작을 줄일 수 있다", text: "친구에게 반복문을 설명하며 스스로 정리했어요." }, { goalKey: null, goalTitle: null, text: "수업 시작 전에 지난 내용을 먼저 복습해 와요." }] } },
    { key: "improvements", type: "IMPROVEMENTS", label: "다음 학기에 함께 채울 점", value: { items: [{ goalKey: "debug", goalTitle: "오류 메시지를 읽고 원인을 찾을 수 있다", issue: "오류가 나면 처음부터 다시 쓰는 경우가 있어요.", remedy: "오류 메시지의 줄 번호를 먼저 확인하는 습관을 수업마다 연습합니다." }] } },
    { key: "achievements", type: "ACHIEVEMENTS", label: "이번 학기 성과", value: { workIds: [21], certifications: [{ id: 5, title: "코딩 기초 인증", date: "2026-11-20", detail: "취득" }], contests: [{ id: 6, title: "교내 코딩 대회", date: "2026-11-08", detail: "장려상" }], extra: [{ title: "발표회 참여", description: "완성한 프로그램을 가족 앞에서 소개했어요." }] } },
    { key: "future", type: "PORTFOLIO_TIMELINE", label: "앞으로 추가될 유형", value: { anything: true } },
    { key: "closing", type: "TEXT", label: "선생님 한마디", value: { text: "한 학기 동안 꾸준히 성장했어요.\n다음 학기에는 작은 게임을 직접 설계해 봐요." } },
  ],
};
const goals = [{ goalKey: "loop", title: "반복문으로 같은 동작을 줄일 수 있다", description: "같은 코드를 여러 번 쓰지 않고 반복문으로 바꿔요." }, { goalKey: "if", title: "조건에 따라 다른 결과를 만들 수 있다", description: null }];
export const beginningBlockReport = {
  ...blockReport, id: 32, semesterName: "2026 겨울학기", phase: "BEGINNING", sharedAt: "2026-12-10T03:00:00Z", attendanceSummary: null, approvedWorks: [], attainment: undefined, templateName: "학기 초 기본", templateRevision: 1,
  blocks: [
    { key: "classIntro", type: "CLASS_INTRO", label: "수업 소개", value: { text: "이번 학기에는 파이썬으로 생활 속 문제를 해결하는 프로그램을 만듭니다." } },
    { key: "goals", type: "GOAL_LIST", label: "이번 학기 목표", value: { goals, studentNote: "처음 배우는 내용도 질문을 잘해서 기대돼요." } },
  ],
};
export const middleBlockReport = {
  ...blockReport, id: 33, semesterName: "2026 겨울학기", phase: "MIDDLE", sharedAt: "2026-12-20T03:00:00Z", approvedWorks: [], templateName: "중간 기본", templateRevision: 2,
  attainment: { scale: "PERCENT", passLevel: null, passedGoals: null, scoredGoals: 1, totalGoals: 2, rate: null },
  blocks: [
    { key: "goalScores", type: "GOAL_SCORES", label: "목표 평가", value: { attainment: { scale: "PERCENT", passLevel: null, passedGoals: null, scoredGoals: 1, totalGoals: 2, rate: null }, items: [
      { goalKey: "loop", title: "반복문으로 같은 동작을 줄일 수 있다", levels: 4, value: 80, levelLabel: null, comment: "", rate: 0.8, passed: null },
      { goalKey: "if", title: "조건에 따라 다른 결과를 만들 수 있다", levels: 4, value: null, levelLabel: null, comment: "", rate: null, passed: null },
    ] } },
  ],
};
delete (beginningBlockReport as Record<string, unknown>).attainment;
