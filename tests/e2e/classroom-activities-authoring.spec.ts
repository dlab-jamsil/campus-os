import { openExerciseSettings } from "./support/lesson-authoring";
import { expect, installAuthMock, loginAs, test } from "./support/core-flow-fixture";

test("교안에 자유 연습장과 같은 프로젝트의 누적 따라 만들기 단계를 저장한다", async ({page})=>{
  await page.unroute("**/api/v1/**");
  const mock=await installAuthMock(page);
  await page.route("**/lesson-collections/601/studio",route=>route.fulfill({json:{templates:[
    {key:"hello",definition:{title:"인사",cats:{terminal:{demo:"print(1)\n# ---\nprint(2)"}}}}
  ]}}));
  await page.goto("/lessons?collection=601&chapter=201&page=401");
  await loginAs(page,"관리자");
  await page.getByRole("button",{name:"챕터 편집",exact:true}).click();
  await openExerciseSettings(page);
  const pane=page.getByRole("complementary",{name:"문제와 실습 편집"});
  await pane.getByRole("button",{name:"문제 추가",exact:true}).click();
  await pane.getByRole("button",{name:"자유 연습장 추가"}).click();
  await pane.getByLabel("연습장 처음 글").fill("오늘 배운 내용");
  await pane.getByRole("button",{name:"문제 추가",exact:true}).click();
  await pane.getByRole("button",{name:"프로젝트 따라 만들기"}).click();
  const dialog=pane.getByRole("region",{name:"프로젝트 따라 만들기"});
  await dialog.getByLabel("프로젝트 예제").selectOption("hello");
  await expect(dialog.getByRole("status")).toContainText("2단계");
  await dialog.getByRole("button",{name:"페이지에 단계 추가"}).click();
  await page.getByRole("button",{name:"저장",exact:true}).click();
  await expect.poll(()=>mock.getLessonMutations().length).toBeGreaterThan(0);
  const unit=(mock.getLessonMutations().at(-1)!.units as {contentBlocks:Record<string,unknown>[];gradingRules:{comparison:string;tests:{expectedOutput:string}[]}[]}[])[0];
  expect(unit.contentBlocks.some(b=>b.padStarter==="오늘 배운 내용"&&b.required)).toBeTruthy();
  expect(unit.contentBlocks.some(b=>b.projectKey==="hello")).toBeTruthy();
  const steps=unit.gradingRules.filter(r=>r.comparison==="CODE_LINES");
  expect(steps).toHaveLength(2);
  expect(steps[1].tests[0].expectedOutput).toBe("print(1)\n\nprint(2)");
});
