import { addLessonQuestion, openPaper } from "./support/lesson-authoring";
import { showReaderPane } from "./support/lesson-reader-pane";
import { readFileSync } from "node:fs";
import { mockLearningSummary } from "./support/learning-summary-mock";
import { expect, installAuthMock, loginAs, test } from "./support/core-flow-fixture";

const questions = [
  { id: "q-choice", type: "question", kind: "choice", prompt: "파이썬의 출력 함수는?", choices: ["print", "input"], required: true },
  { id: "q-short", type: "question", kind: "short", prompt: "언어 이름을 입력하세요", choices: [], required: true },
  { id: "q-essay", type: "question", kind: "essay", prompt: "반복문이 필요한 이유를 설명하세요", choices: [], required: true },
];
const lesson = { ...JSON.parse(readFileSync(new URL("../api/fixtures/lesson-page.json", import.meta.url), "utf8")).content[0], audience: "STUDENT", units: [
  { id: 401, sequence: 1, title: "개념 확인", content: null, contentSchemaVersion: 1, contentBlocks: questions, gradingRules: null, answerRules: null, attachments: [] },
  { id: 402, sequence: 2, title: "자유롭게 읽기", content: null, contentSchemaVersion: 1, contentBlocks: [{id:"read",type:"paragraph",text:"문제를 풀기 전에도 읽을 수 있습니다."}], gradingRules: null, answerRules: null, attachments: [] },
] };
const answer = (id: number, blockId: string, kind: string, value: string, status: string) => ({id,lessonId:201,unitId:401,studentId:4,blockId,kind,answer:value,status,feedback:"",version:0,submittedAt:"2026-10-06T07:00:00Z",reviewedAt:null as string | null});
async function questionLesson(page: import("@playwright/test").Page) {
  await page.route("**/api/v1/lessons?*", route => route.fulfill({json:{content:[lesson],page:0,size:100,totalElements:1,totalPages:1}}));
}
for (const width of [1280,390]) test(`${width}px 여러 Markdown을 검토·재정렬하고 실패 항목부터 다시 등록한다`, async ({page}) => {
  await page.setViewportSize({width,height:width===390?844:720});
  await page.unroute("**/api/v1/**"); const mock=await installAuthMock(page);
  let attempts=0;
  await page.route("**/api/v1/lesson-collections/601/chapters",route => { attempts++; return attempts===2 ? route.fulfill({status:500,json:{message:"일시적인 오류"}}) : route.fallback(); });
  await page.goto("/lessons?collection=601"); await loginAs(page,"관리자");
  await page.getByRole("button", { name: "Markdown 가져오기", exact: true }).click();
  await page.getByLabel("Markdown 파일 선택",{exact:true}).setInputFiles([
    {name:"01.md",mimeType:"text/markdown",buffer:Buffer.from("# 변수\n## 개념\n값을 저장합니다.\n## 실습\n```python\nprint(1)\n```")},
    {name:"02.md",mimeType:"text/markdown",buffer:Buffer.from("# 반복문\n## 반복\n여러 번 실행합니다.")},
  ]);
  await page.getByLabel("02.md 위로").click();
  await page.getByRole("button", { name: /반복문 02.md/ }).click();
  await page.getByLabel("가져올 챕터명").fill("반복문 시작");
  await expect(page.getByRole("button",{name:"2개 챕터 등록",exact:true})).toBeEnabled();
  await page.screenshot({path:`.impeccable/review/import-${width}.png`,fullPage:true});
  expect(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth)).toBeTruthy();
  await page.getByRole("button",{name:"2개 챕터 등록",exact:true}).click();
  await expect(page.getByText("1/2개 챕터 등록",{exact:true})).toBeVisible();
  await expect(page.getByRole("button", { name: "알림 닫기", exact: true })).toHaveCount(0);
  await page.getByRole("button",{name:"미등록 항목 다시 시도",exact:true}).click();
  await expect(page.getByText("2/2개 챕터 등록",{exact:true})).toBeVisible();
  expect(mock.getLessonMutations().map(l=>l.title)).toEqual(["반복문 시작","변수"]);
  await page.getByRole("button",{name:"교안으로 돌아가기",exact:true}).click();
  await expect(page.getByRole("region", { name: "챕터 목차", exact: true })).toContainText("반복문 시작");
});
test("객관식 재제출·단답형 정답·서술형 확인 대기를 저장하고 미완료 페이지를 자유롭게 이동한다", async ({page}) => {
  await questionLesson(page);
  let answers: ReturnType<typeof answer>[]=[];
  await page.route("**/api/v1/lessons/201/progress",route=>route.fulfill({json:{lessonId:201,units:lesson.units.map((u: {id:number;sequence:number})=>({unitId:u.id,sequence:u.sequence,attemptCount:answers.length,finalResult:null,completedAt:null,canProceed:true,completionType:u.id===401?"QUESTIONS":"READING",submissionBlockIds:[],answers:u.id===401?answers:[],visitedAt:null}))}}));
  await page.route("**/api/v1/lessons/201/units/401/answers",route=>{const body=route.request().postDataJSON();const q=questions.find(q=>q.id===body.blockId)!;const saved=answer(answers.length+1,body.blockId,q.kind,body.answer,q.kind==="essay"?"PENDING":body.answer==="input"?"INCORRECT":"CORRECT");answers=[...answers.filter(a=>a.blockId!==saved.blockId),saved];return route.fulfill({json:saved});});
  await page.goto("/lessons?collection=601&chapter=201&page=401"); await loginAs(page,"샘플학생01");
  await page.getByRole("button",{name:"다음 페이지",exact:true}).click(); await expect(page).toHaveURL(/page=402/);
  await page.getByRole("button",{name:"이전 페이지",exact:true}).click();
  const choice=page.getByLabel("객관식 문제",{exact:true});
  await expect(choice).toBeVisible();
  await expect(page.getByRole("button", {name: /^(읽기|활동) 완료$/})).toHaveCount(0);
  await choice.getByLabel("input",{exact:true}).check();await choice.getByRole("button",{name:"채점하기",exact:true}).click();await expect(choice.getByRole("status")).toHaveText("다시 풀기");
  await choice.getByLabel("print",{exact:true}).check();await choice.getByRole("button",{name:"채점하기",exact:true}).click();await expect(choice.getByRole("status")).toHaveText("정답");
  await page.getByRole("tab", { name: /^문제 2/ }).click();
  const short=page.getByLabel("단답형 문제",{exact:true});await short.getByLabel("답안",{exact:true}).fill("Python");await short.getByRole("button",{name:"채점하기",exact:true}).click();await expect(short.getByRole("status")).toHaveText("정답");
  await page.getByRole("tab", { name: /^문제 3/ }).click();
  const essay=page.getByLabel("서술형 문제",{exact:true});await essay.getByLabel("답안",{exact:true}).fill("같은 동작을 여러 번 실행할 때 필요합니다.");await essay.getByRole("button",{name:"선생님께 제출",exact:true}).click();await expect(essay.getByRole("status")).toHaveText("선생님 확인 대기");
  for(const width of [1280,390]) {await page.setViewportSize({width,height:width===390?844:720});await page.getByLabel("교안 설명",{exact:true}).first().evaluate(el => { el.scrollTop = 0; }); await page.screenshot({path:`.impeccable/review/questions-${width}.png`,fullPage:true});expect(await page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth)).toBeTruthy();}
  await page.reload(); await showReaderPane(page); await page.getByRole("tab", { name: /^문제 3/ }).click(); await expect(essay.getByLabel("답안",{exact:true})).toHaveValue("같은 동작을 여러 번 실행할 때 필요합니다.");
});
for (const width of [1280,390]) test(`${width}px 학습 현황 검토 대기 큐에서 답안을 확인하고 피드백을 저장한다`,async({page})=>{
  await page.setViewportSize({width,height:width===390?844:720});await questionLesson(page);
  const learning = await mockLearningSummary(page, { chapters: [{ chapterId: 201, title: "파이썬 기초", unitIds: [401] }], unitTitle: () => "개념 확인", students: [{ studentId: 4, name: "샘플학생01", classId: 46007, className: "토요 파이썬", completedUnitIds: [], visitedUnitIds: [401], lastLearnedAt: "2026-10-06T07:00:00Z", risk: null, answers: [
    { ...answer(81,"q-essay","essay","같은 일을 반복하기 위해 사용해요.","PENDING"), kind: "essay" },
    { ...answer(82,"q-another","essay","추가 설명입니다.","PENDING"), kind: "essay", submittedAt: "2026-10-06T07:05:00Z" },
  ] }] });
  let finishReview!: () => void;
  const reviewResponse = new Promise<void>(resolve => { finishReview = resolve; });
  await page.route("**/api/v1/lesson-collections/601/answers/81/review", async route => { await reviewResponse; await route.fallback(); });
  await page.goto("/lessons?collection=601&view=learning");await loginAs(page,"관리자");
  const queue = page.getByRole("region", { name: "검토 대기 답안", exact: true });
  await expect(queue).toContainText("2개 · 오래된 순");
  await queue.getByRole("button", { name: "샘플학생01 파이썬 기초 개념 확인 답안 확인", exact: true }).first().click();
  const panel = page.getByRole(width < 1100 ? "dialog" : "region", { name: "샘플학생01", exact: true });
  await expect(panel.getByText("반복문이 필요한 이유를 설명하세요",{exact:true})).toBeVisible();
  await expect(panel.locator("[data-answer-id='81']")).toBeFocused();
  await panel.getByLabel("학생에게 남길 피드백").first().fill("예시를 들어 잘 설명했어요.");
  await panel.getByLabel("학생에게 남길 피드백").nth(1).fill("다른 답안의 작성 중인 피드백");
  expect(await page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth)).toBeTruthy();
  await panel.getByRole("button",{name:"확인 완료",exact:true}).first().click();
  await expect(panel.getByLabel("학생에게 남길 피드백").first()).toBeDisabled();
  await expect(panel.getByLabel("학생에게 남길 피드백").first()).toHaveValue("예시를 들어 잘 설명했어요.");
  await expect(panel.getByLabel("학생에게 남길 피드백").nth(1)).toBeEditable();
  await expect(panel.getByRole("button",{name:"다시 작성 요청",exact:true}).first()).toBeDisabled();
  finishReview();
  await expect(panel.getByText("피드백: 예시를 들어 잘 설명했어요.",{exact:true})).toBeVisible();
  await expect(panel.getByLabel("학생에게 남길 피드백")).toHaveValue("다른 답안의 작성 중인 피드백");
  expect(learning.reviews).toEqual([{ answerId: 81, body: { version: 0, approved: true, feedback: "예시를 들어 잘 설명했어요." } }]);
  await expect(queue).toContainText("1개 · 오래된 순");
  await expect(page.getByLabel("학습 요약", { exact: true })).toContainText("검토 대기1개");
});

test("본문 중간에 이미지를 삽입하고 객관식 정답을 비공개 규칙으로 저장한다", async ({ page }) => {
  await page.unroute("**/api/v1/**"); const mock = await installAuthMock(page);
  await page.goto("/lessons?collection=601&chapter=201&page=401"); await loginAs(page,"관리자");
  await page.getByRole("button",{name:"챕터 편집",exact:true}).click();
  await openPaper(page);
  await page.getByRole("tab", { name: "일반 편집", exact: true }).click();
  await page.getByRole("button",{name:"1번 블록 뒤에 추가",exact:true}).click();
  await page.getByRole("group",{name:"1번째 위치에 추가할 블록"}).getByRole("button",{name:"이미지와 동영상",exact:true}).click();
  const dialog = page.getByRole("dialog",{name:"자료 추가"});
  await expect(dialog.getByLabel("자료 유형")).toHaveValue("file");
  await dialog.getByLabel("자료명").fill("중간 설명 그림");
  await dialog.getByLabel("파일 선택").setInputFiles({name:"diagram.png",mimeType:"image/png",buffer:Buffer.from("image fixture")});
  await dialog.getByRole("button",{name:"추가",exact:true}).click(); await expect(dialog).toHaveCount(0);
  await addLessonQuestion(page);
  await page.getByLabel("문제 내용",{exact:true}).fill("올바른 함수는?");
  await page.getByLabel("보기 1 내용",{exact:true}).fill("print");
  await page.getByLabel("보기 2 내용",{exact:true}).fill("input");

  await page.getByRole("radio",{name:"1번을 정답으로"}).check();
  await page.getByRole("button",{name:"저장",exact:true}).click();
  await expect(page.getByRole("status").filter({ hasText: "챕터를 저장했습니다." })).toBeVisible();
  const unit=(mock.getLessonMutations().at(-1)!.units as Array<Record<string,unknown>>)[0];
  expect((unit.contentBlocks as Array<Record<string,unknown>>)[1]).toMatchObject({type:"media",alt:"중간 설명 그림"});
  expect(unit.answerRules).toEqual([{blockId:expect.any(String),acceptedAnswers:["print"],caseSensitive:false}]);
  expect((unit.contentBlocks as Array<Record<string,unknown>>).find(b=>b.type==="question")).not.toHaveProperty("acceptedAnswers");
});

test("제출 전 답안은 다른 페이지와 챕터를 왕복해도 유지한다", async ({ page }) => {
  await page.unroute("**/api/v1/**"); await installAuthMock(page,{includeSecondLessonChapter:true});
  const second={...lesson,id:202,title:"반복문 프로젝트",units:[{...lesson.units[1],id:405,sequence:1}]};
  await page.route("**/api/v1/lessons?*",route=>route.fulfill({json:{content:[lesson,second],page:0,size:100,totalElements:2,totalPages:1}}));
  await page.route("**/api/v1/lessons/201/progress",route=>route.fulfill({json:{lessonId:201,units:lesson.units.map((u:{id:number;sequence:number})=>({unitId:u.id,sequence:u.sequence,attemptCount:0,finalResult:null,completedAt:null,canProceed:true,completionType:u.id===401?"QUESTIONS":"READING",submissionBlockIds:[],answers:[],visitedAt:null}))}}));
  await page.goto("/lessons?collection=601&chapter=201&page=401"); await loginAs(page,"샘플학생01");
  await page.getByLabel("객관식 문제",{exact:true}).getByLabel("print",{exact:true}).check();
  await page.getByRole("tab", { name: /^문제 2/ }).click();
  await page.getByLabel("단답형 문제",{exact:true}).getByLabel("답안",{exact:true}).fill("Python");
  await page.getByRole("tab", { name: /^문제 3/ }).click();
  await page.getByLabel("서술형 문제",{exact:true}).getByLabel("답안",{exact:true}).fill("작성 중인 긴 설명입니다.");
  await page.getByRole("button",{name:"다음 페이지",exact:true}).click(); await expect(page).toHaveURL(/page=402/);
  await page.getByRole("button",{name:"반복문 프로젝트 챕터로 이동",exact:true}).click(); await expect(page).toHaveURL(/chapter=202&page=405/);
  await page.goBack(); await expect(page).toHaveURL(/chapter=201&page=402/); await page.goBack(); await expect(page).toHaveURL(/chapter=201&page=401/);
  await expect(page.getByLabel("객관식 문제",{exact:true}).getByLabel("print",{exact:true})).toBeChecked();
  await expect(page.getByLabel("단답형 문제",{exact:true}).getByLabel("답안",{exact:true})).toHaveValue("Python");
  await expect(page.getByLabel("서술형 문제",{exact:true}).getByLabel("답안",{exact:true})).toHaveValue("작성 중인 긴 설명입니다.");
});
