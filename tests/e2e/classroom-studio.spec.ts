import { readFile } from "node:fs/promises";
import { strFromU8, unzipSync } from "fflate";
import { expect, loginAs, test } from "./support/core-flow-fixture";

test("학생이 같은 교안의 프로젝트에서 격리된 예제를 실행하고 자기 작업을 시작한다", async ({page}) => {
  const template = {key:"test",version:0,definition:{title:"인사 만들기",base:1,price:0,cats:{terminal:{demo:"print('안녕')",starter:"print('시작')"}}}};
  const work = {id:"00000000-0000-4000-a000-000000000001",owner:1,author:"학생",method:"terminal",template:"test",plan:{title:"인사 만들기",code:"print('시작')",status:"planning",features:[]},feedback:{},version:0,publication:null};
  let started=false;
  await page.route("**/v1/lesson-collections/601/studio**", async route=>{
    const path=new URL(route.request().url()).pathname;
    if(path.endsWith("/studio")) return route.fulfill({json:{templates:[template],unlocked:["test"],mine:started?[{...work,title:work.plan.title,status:"planning"}]:[],students:[],gallery:[],purchases:{},profile:{pinned:null,avatar:null},balance:0,earned:0,completedChapters:[]}});
    if(path.endsWith("/works")) {started=true;work.id=route.request().postDataJSON().id;}
    return route.fulfill({json:work});
  });
  await page.goto("/lessons?collection=601&view=projects");await loginAs(page,"샘플학생01");
  await page.getByRole("button",{name:/인사 만들기/}).click();await page.getByText("예제 코드와 실행",{exact:true}).click();
  await page.getByRole("button",{name:"코드 실행",exact:true}).click();
  const frame=page.frameLocator('iframe[title="프로젝트 실행창"]');
  await expect(frame.locator("pre")).toHaveText("안녕\n");
  await expect(page.locator('iframe[title="프로젝트 실행창"]')).toHaveAttribute("sandbox","allow-scripts");
  await page.getByRole("button",{name:"새 작품 시작"}).click();await expect(page.getByLabel("작품 이름")).toHaveValue("인사 만들기");
  const downloadEvent = page.waitForEvent("download");
  await page.getByRole("button", { name: /AI용 기획서/ }).click();
  const download = await downloadEvent;
  expect(download.suggestedFilename()).toBe("인사 만들기_AI.zip");
  const files = unzipSync(await readFile((await download.path())!));
  expect(strFromU8(files["plan.md"])).toContain("# 인사 만들기");
  expect(strFromU8(files["main.py"])).toBe("print('시작')");
});
