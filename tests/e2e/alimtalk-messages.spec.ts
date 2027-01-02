import { installMessages } from "./support/messaging-follow-up-fixture";
import { expect, installAuthMock, loginAs, loginWithCredentials, test } from "./support/core-flow-fixture";


test("대체 문자는 선택한 경우만 필수이고 승인 전에는 문자만 접수한다", async ({ page }) => {
  const mutations = await installMessages(page);
  await page.goto("/messages"); await loginAs(page, "관리자");
  await page.getByRole("tab", { name: "템플릿", exact: true }).click();
  await page.getByRole("button", { name: "템플릿 추가" }).click();
  await page.getByLabel("이름", { exact: true }).fill("새 수업 알림");
  await page.getByLabel("템플릿 종류").selectOption("ALIMTALK");
  await page.getByLabel("알림톡 원문").fill("#{학생이름} 학생 수업 안내");
  await expect(page.getByRole("button", { name: "초안 저장" })).toHaveCount(0);
  await page.getByLabel("승인 코드").fill("APPROVED");
  await page.getByRole("checkbox", { name: /승인된 코드/ }).check();
  const sms = page.getByLabel("알림톡 발송 실패 시 문자로 보내기");
  await expect(sms).not.toBeChecked();
  await expect(page.getByLabel("대체 문자 원문 (필수)")).toHaveCount(0);
  await expect(page.getByRole("button", { name: "연결 저장" })).toBeEnabled();
  await sms.check();
  await expect(page.getByRole("button", { name: "연결 저장" })).toBeDisabled();
  await page.keyboard.press("Escape");
  await page.getByRole("dialog", { name: "작성 중인 내용이 있어요" }).getByRole("button", { name: "닫기", exact: true }).click();
  expect(mutations).toHaveLength(0);
  await page.getByRole("tab", { name: "새 발송", exact: true }).click();
  await page.getByRole("combobox", { name: "템플릿", exact: true }).selectOption("1202");
  await expect(page.getByRole("radio", { name: /^알림톡 우선/ })).toBeDisabled();
  await expect(page.getByRole("radio", { name: /^문자만/ })).toBeChecked();
  await page.getByLabel("제목", { exact: true }).fill("문자 안내");
  await page.getByRole("list", { name: "발송 대상 학생" }).getByRole("checkbox").first().check();
  await page.getByRole("button", { name: "발송 내용 확인" }).click();
  await page.getByRole("button", { name: "발송 접수", exact: true }).click();
  expect(mutations.at(-1)?.body).toMatchObject({ channelPolicy: "SMS_ONLY", templateId: 1202 });
});

for (const { width, height } of [{ width: 1280, height: 720 }, { width: 390, height: 844 }]) {
  test(`${width}px 공통 값과 두 학생의 피드백을 함께 입력하고 알림톡과 대체 문자를 확인한다`, async ({ page }) => {
    await page.setViewportSize({ width, height });
    await page.unroute("**/api/v1/**");
    await installAuthMock(page, { includeSecondStudent: true });
    const mutations = await installMessages(page, {
      content: "#{학생이름} 학생의 수업 안내입니다. 학습 내용 #{학습내용}, 다음 목표 #{다음목표}, 수업일 #{수업일}.",
      fallbackContent: "#{학생이름} 학생 #{수업일}: #{학습내용} / #{다음목표}",
      alimtalkSendable: true,
    });
    await page.goto("/messages");
    await loginAs(page, "관리자");
    await page.getByRole("combobox", { name: "템플릿", exact: true }).selectOption("1202");
    await page.getByLabel("제목", { exact: true }).fill("수업 피드백");
    const students = page.getByRole("list", { name: "발송 대상 학생" }).getByRole("checkbox");
    await students.nth(0).check();
    await students.nth(1).check();
    await page.getByLabel("수업일 (공통)").fill("12월 14일");
    await page.getByRole("checkbox", { name: "학습내용 학생별로 입력" }).check();
    await page.getByRole("checkbox", { name: "다음목표 학생별로 입력" }).check();

    const first = page.getByRole("group", { name: "샘플학생01", exact: true });
    const second = page.getByRole("group", { name: "이서윤", exact: true });
    await first.getByLabel("학습내용").fill("반복문");
    await first.getByLabel("다음목표").fill("중첩 반복문");
    await second.getByLabel("학습내용").fill("함수");
    await expect(first.getByText("2 / 2개 입력")).toBeVisible();
    await expect(second.getByText("1 / 2개 입력")).toBeVisible();
    const confirm = page.getByRole("button", { name: "발송 내용 확인" });
    await expect(confirm).toBeDisabled();
    await expect(page.getByText(/학생별 입력 누락\(1명\)/)).toBeVisible();
    await second.getByLabel("다음목표").fill("반환값");
    await confirm.click();

    const preview = page.getByRole("region", { name: "발송 전 확인" });
    const previewStudent = preview.getByRole("combobox", { name: "미리 볼 학생" });
    await previewStudent.fill("샘플학생01"); await previewStudent.press("Enter");
    await expect(preview).toContainText("샘플학생01 학생의 수업 안내입니다. 학습 내용 반복문, 다음 목표 중첩 반복문");
    await previewStudent.fill("이서윤"); await previewStudent.press("Enter");
    await expect(preview).toContainText("이서윤 학생의 수업 안내입니다. 학습 내용 함수, 다음 목표 반환값");
    await expect(preview).toContainText("이서윤 학생 12월 14일: 함수 / 반환값");
    expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBeLessThanOrEqual(width);
    await preview.getByRole("button", { name: "발송 접수" }).click();
    await expect.poll(() => mutations.find(item => item.path.endsWith("/bulk"))?.body).toMatchObject({
      channelPolicy: "ALIMTALK_FIRST",
      variables: { 수업일: "12월 14일" },
      studentVariables: {
        4: { 학습내용: "반복문", 다음목표: "중첩 반복문" },
        5: { 학습내용: "함수", 다음목표: "반환값" },
      },
    });
  });
}

test("심사 기록과 승인 코드, 반려 및 수정본은 binding version을 보낸다", async ({ page }) => {
  const mutations = await installMessages(page);
  await page.goto("/messages"); await loginAs(page, "관리자");
  await page.getByRole("tab", { name: "템플릿", exact: true }).click();
  await page.getByText("뿌리오 심사", { exact: true }).click();
  await expect(page.getByRole("button", { name: "심사 요청 기록" })).toBeDisabled();
  await page.getByLabel("뿌리오에서 이 원문으로 심사를 신청했습니다.").check();
  await page.getByRole("button", { name: "심사 요청 기록" }).click();
  await page.getByLabel("반려 사유").fill("원문을 확인해 주세요");
  await page.getByRole("button", { name: "반려 기록하기" }).click();
  await page.getByLabel(/수정본을 만들면/).check();
  await page.getByRole("button", { name: "수정본 만들기" }).click();
  await page.getByLabel("뿌리오에서 이 원문으로 심사를 신청했습니다.").check();
  await page.getByRole("button", { name: "심사 요청 기록" }).click();
  await page.getByLabel("승인 코드", { exact: true }).fill("MOCK-APPROVED");
  await page.getByLabel("뿌리오 승인 원문이 현재 원문과 같습니다.").check();
  await page.getByRole("button", { name: "승인 코드 연결", exact: true }).click();
  await expect(page.getByText("MOCK-APPROVED", { exact: true }).first()).toBeVisible();
  expect(mutations.map(item => item.body.version)).toEqual([0, 1, 2, 3, 4]);
  await page.getByText("심사 이력", { exact: true }).click();
  await expect(page.getByText("2차 · 승인됨", { exact: true })).toBeVisible();
  await page.getByRole("button", { name: "이 템플릿으로 작성" }).click();
  await expect(page.getByRole("radio", { name: /^알림톡 우선/ })).toBeChecked();
});

test("확인 기록은 선택과 근거가 필요하며 대체 문자를 원 건과 묶는다", async ({ page }) => {
  const mutations = await installMessages(page);
  await page.goto("/messages"); await loginAs(page, "관리자");
  await page.getByRole("tab", { name: "문자 기록" }).click();
  await expect(page.getByRole("region", { name: "문제 건" }).locator("article")).toHaveCount(1);
  await expect(page.getByText("알림톡 실패 → 대체 문자 접수됨")).not.toBeVisible();
  await page.getByText(/접수·대기 내역 1건/).click();
  await expect(page.getByText("알림톡 실패 → 대체 문자 접수됨")).toBeVisible();
  await page.getByRole("button", { name: "뿌리오에서 확인 후 기록" }).click();
  await expect(page.getByRole("button", { name: "기록하기", exact: true })).toBeDisabled();
  await page.getByRole("radio", { name: "보내졌어요", exact: true }).check();
  await page.getByLabel("확인 메모").fill("사용내역에서 접수 결과 확인");
  await page.getByRole("button", { name: "기록하기", exact: true }).click();
  await expect(page.getByText("모두 접수됨", { exact: true })).toBeVisible();
  expect(mutations).toEqual([{ path: "/api/v1/messages/deliveries/901/reconciliation", body: { result: "ACCEPTED", note: "사용내역에서 접수 결과 확인" } }]);
});

test("직원은 알림톡을 읽고 사용할 수 있지만 심사와 가져오기는 변경할 수 없다", async ({ page }) => {
  await installMessages(page);
  await page.goto("/messages"); await loginWithCredentials(page, "staff");
  await page.getByRole("tab", { name: "템플릿", exact: true }).click();
  await page.getByText("뿌리오 심사", { exact: true }).click();
  await expect(page.getByRole("button", { name: "뿌리오 승인 템플릿 연결" })).toHaveCount(0);
  await expect(page.getByRole("button", { name: "심사 요청 기록" })).toHaveCount(0);
  await expect(page.getByRole("button", { name: "내용 수정" })).toHaveCount(0);
  await expect(page.getByText("심사 기록과 승인 코드 연결은 관리자만 변경할 수 있습니다.")).toBeVisible();
});

test("승인 템플릿 가져오기는 코드와 원문 확인 후 저장한다", async ({ page }) => {
  const mutations = await installMessages(page);
  await page.goto("/messages"); await loginAs(page, "관리자");
  await page.getByRole("tab", { name: "템플릿", exact: true }).click();
  await page.getByText("뿌리오 심사", { exact: true }).click();
  await expect(page.getByRole("button", { name: "뿌리오 승인 템플릿 연결" })).toHaveCount(0);
  await page.getByRole("button", { name: "템플릿 추가" }).click();
  await page.getByLabel("템플릿 종류").selectOption("ALIMTALK");
  await page.getByLabel("이름", { exact: true }).fill("가져온 안내");
  await page.getByLabel("알림톡 원문").fill("[*9*]");
  await expect(page.getByText(/변수 표기를 확인/)).toBeVisible();
  await page.getByLabel("알림톡 원문").fill("[*8*] [*이름*] [*8*]");
  await expect(page.getByRole("combobox", { name: "[*이름*]" }).getByRole("option", { name: "보호자 이름" })).toHaveCount(0);
  await page.getByRole("combobox", { name: "[*이름*]" }).selectOption("STUDENT_NAME");
  await expect(page.getByRole("combobox", { name: "[*8*]" })).toHaveCount(1);
  await page.getByLabel("알림톡 발송 실패 시 문자로 보내기").check();
  await page.getByLabel("대체 문자 원문 (필수)").fill("수업 문자 안내");
  await page.getByLabel("승인 코드", { exact: true }).fill("MOCK-IMPORT");
  await expect(page.getByRole("button", { name: "연결 저장", exact: true })).toBeDisabled();
  await page.getByLabel("뿌리오에서 승인된 코드와 원문을 그대로 옮겼습니다.").check();
  await page.getByRole("button", { name: "연결 저장", exact: true }).click();
  await expect(page.getByRole("dialog")).toHaveCount(0);
  expect(mutations).toHaveLength(1);
  expect(mutations[0]).toMatchObject({ path: "/api/v1/messages/templates/alimtalk-imports", body: { variableBindings: { "[*이름*]": "STUDENT_NAME" }, providerTemplateId: "MOCK-IMPORT", defaultChannelPolicy: "ALIMTALK_FIRST", fallbackContent: "수업 문자 안내" } });
});

test("확인 기록 실패 후 입력을 유지하고 다시 기록할 수 있다", async ({ page }) => {
  const mutations = await installMessages(page);
  await page.route("**/api/v1/messages/deliveries/901/reconciliation", route => route.fulfill({ status: 503, contentType: "application/json", body: JSON.stringify({ message: "잠시 후 다시 시도해 주세요." }) }), { times: 1 });
  await page.goto("/messages"); await loginAs(page, "관리자");
  await page.getByRole("tab", { name: "문자 기록" }).click();
  await page.getByRole("button", { name: "뿌리오에서 확인 후 기록" }).click();
  await page.getByRole("radio", { name: "안 보내졌어요", exact: true }).check();
  await page.getByLabel("확인 메모").fill("사용내역에서 미접수 확인");
  await page.getByRole("button", { name: "기록하기", exact: true }).click();
  await expect(page.getByRole("dialog").getByRole("alert")).toBeVisible();
  await expect(page.getByLabel("확인 메모")).toHaveValue("사용내역에서 미접수 확인");
  await page.getByRole("button", { name: "기록하기", exact: true }).click();
  await expect(page.getByRole("dialog")).toHaveCount(0);
  expect(mutations).toHaveLength(1);
  expect(mutations[0].body.result).toBe("FAILED");
});

for (const width of [1280, 768, 390]) {
  test(`알림톡 화면 시각 검증 ${width}`, async ({ page }) => {
    await page.setViewportSize({ width, height: width === 1280 ? 720 : width === 768 ? 1024 : 844 });
    await installMessages(page);
    await page.goto("/messages"); await loginAs(page, "관리자");
    const capture = async (screen: string) => {
      if (screen !== "reconciliation") await page.evaluate(() => window.scrollTo(0, 0));
      expect(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth)).toBe(true);
      if (process.env.CAPTURE_587) await page.screenshot({ path: `docs/reviews/587-alimtalk/${screen}-${width}.png`, fullPage: screen !== "reconciliation", animations: "disabled" });
    };
    await capture("compose");
    await page.getByRole("tab", { name: "문자 기록" }).click();
    if (width === 1280) {
      const first = await page.getByRole("combobox", { name: "발송 선택" }).boundingBox();
      const second = await page.getByRole("combobox", { name: "기록 학생" }).boundingBox();
      expect(first && second && Math.abs(first.y - second.y)).toBeLessThan(1);
      expect(first && second && Math.abs(first.height - second.height)).toBeLessThan(1);
    }
    await capture("history");
    await page.getByRole("button", { name: "뿌리오에서 확인 후 기록" }).click(); await capture("reconciliation");
    await page.keyboard.press("Escape");
    await page.getByRole("tab", { name: "템플릿", exact: true }).click(); await capture("templates");
  });
}

test("리포트 링크 템플릿은 알림톡과 대체 문자 모두 보호자 링크가 필요하고 학습 내용 미리보기는 고를 수 없다", async ({page}) => {
  const mutations = await installMessages(page);
  await page.goto("/messages"); await loginAs(page, "관리자");
  await page.getByRole("tab", { name: "템플릿", exact: true }).click();
  await page.getByRole("button", { name: "템플릿 추가" }).click();
  await page.getByLabel("템플릿 종류").selectOption("ALIMTALK");
  await page.getByLabel("이름", {exact:true}).fill("학습 안내");
  await page.getByLabel("승인 코드").fill("REPORT_01");
  await page.getByLabel("알림톡 원문").fill("이번 학습 [*2*] [*1*]");
  await page.getByLabel("알림톡 발송 실패 시 문자로 보내기").check();
  await page.getByLabel("대체 문자 원문 (필수)").fill("학습 [*2*]");
  await expect(page.getByRole("combobox", { name: "[*2*]" }).locator('option[value="FEEDBACK_PREVIEW"]')).toHaveCount(0);
  await page.getByRole("combobox", { name: "[*2*]" }).selectOption("STUDENT_NAME");
  await page.getByRole("combobox", { name: "[*1*]" }).selectOption("REPORT_LINK");
  await expect(page.getByText(/모두 보호자 리포트 링크/)).toBeVisible();
  await page.getByRole("checkbox", { name: /승인된 코드/ }).check();
  await expect(page.getByRole("button", { name: "연결 저장" })).toBeDisabled();
  await page.getByLabel("대체 문자 원문 (필수)").fill("학습 [*2*] [*1*]");
  await page.getByRole("button", { name: "연결 저장" }).click();
  await expect(page.getByRole("dialog")).toHaveCount(0);
  expect(mutations).toHaveLength(1);
  expect(mutations[0].body).toMatchObject({ variableBindings: { "[*1*]":"REPORT_LINK", "[*2*]":"STUDENT_NAME" } });
});

test("학습 내용 미리보기가 연결된 기존 템플릿은 연결을 바꾸기 전까지 저장할 수 없다", async ({ page }) => {
  const mutations = await installMessages(page, { content: "이번 학습 [*2*] [*1*]", fallbackContent: "학습 [*2*] [*1*]", alimtalkSendable: false, variableBindings: { "[*2*]": "FEEDBACK_PREVIEW", "[*1*]": "REPORT_LINK" } });
  await page.goto("/messages"); await loginAs(page, "관리자");
  await page.getByRole("tab", { name: "템플릿", exact: true }).click();
  await page.getByRole("button", { name: "내용 수정", exact: true }).click();
  const dialog = page.getByRole("dialog", { name: "템플릿 수정" });
  const preview = dialog.getByRole("combobox", { name: "[*2*]" });
  await expect(preview).toHaveValue("FEEDBACK_PREVIEW");
  await expect(dialog.getByRole("alert").filter({ hasText: "학습 내용 미리보기는 리포트 안내에 넣을 수 없어요." })).toBeVisible();
  // 쓸 수 없다는 경고 옆에 예전 50자 미리보기 사용법이 함께 나오지 않는다.
  await expect(dialog).not.toContainText("50자");
  await expect(dialog).not.toContainText("공개 리포트에서만 보낼 수 있습니다.");
  await expect(dialog.getByRole("button", { name: "템플릿 저장" })).toBeDisabled();
  await preview.selectOption("STUDENT_NAME");
  await expect(preview.locator('option[value="FEEDBACK_PREVIEW"]')).toHaveCount(0);
  await expect(dialog.getByRole("alert").filter({ hasText: "학습 내용 미리보기" })).toHaveCount(0);
  await expect(dialog).toContainText("공개 리포트에서만 보낼 수 있습니다.");
  await dialog.getByRole("button", { name: "템플릿 저장" }).click();
  await expect(dialog).toHaveCount(0);
  expect(mutations.at(-1)?.body).toMatchObject({ variableBindings: { "[*1*]": "REPORT_LINK", "[*2*]": "STUDENT_NAME" } });
});

test("보호자 확인번호는 직접 입력하지 않고 알림톡으로만 보낸다", async ({ page }) => {
  const mutations = await installMessages(page, {
    content: "#{학생이름} 학생의 피드백입니다. #{내용} 확인번호 #{parentCode}",
    fallbackContent: "대체 문자",
    alimtalkSendable: true,
  });
  await page.goto("/messages");
  await loginAs(page, "관리자");
  await page.getByRole("combobox", { name: "템플릿", exact: true }).selectOption("1202");
  await expect(page.getByRole("radio", { name: /^알림톡만/ })).toBeChecked();
  await expect(page.getByRole("radio", { name: /^문자만/ })).toBeDisabled();
  await expect(page.getByLabel("parentCode (공통)")).toHaveCount(0);
  await page.getByLabel("제목", { exact: true }).fill("피드백");
  await page.getByLabel("내용 (공통)").fill("잘했습니다");
  await page.getByRole("list", { name: "발송 대상 학생" }).getByRole("checkbox").first().check();
  await page.getByRole("button", { name: "발송 내용 확인" }).click();
  await page.getByRole("button", { name: "발송 접수", exact: true }).click();
  expect(mutations.at(-1)?.body).toMatchObject({ channelPolicy: "ALIMTALK_ONLY", variables: { 내용: "잘했습니다" } });
  expect(JSON.stringify(mutations.at(-1)?.body)).not.toContain("parentCode");
});

test("공통 버튼용 알림톡은 개인 주소와 대체 문자 없이 학생 이름과 확인번호를 연결한다", async ({ page }) => {
  const mutations = await installMessages(page);
  await page.goto("/messages"); await loginAs(page, "관리자");
  await page.getByRole("tab", { name: "템플릿", exact: true }).click();
  await page.getByRole("button", { name: "템플릿 추가" }).click();
  await page.getByLabel("템플릿 종류").selectOption("ALIMTALK");
  await page.getByLabel("이름", { exact: true }).fill("학습 피드백");
  await page.getByLabel("승인 코드").fill("REPORT_CODE");
  await page.getByLabel("알림톡 원문").fill("[*2*] 리포트가 준비되었습니다 확인번호 [*6*]");
  await page.getByRole("combobox", { name: "[*2*]" }).selectOption("STUDENT_NAME");
  await page.getByRole("combobox", { name: "[*6*]" }).selectOption("PARENT_CODE");
  await expect(page.getByLabel("대체 문자 원문 (필수)")).toHaveCount(0);
  await page.getByRole("checkbox", { name: /승인된 코드/ }).check();
  await page.getByRole("button", { name: "연결 저장" }).click();
  await expect(page.getByRole("dialog")).toHaveCount(0);
  expect(mutations[0].body).toMatchObject({ defaultChannelPolicy: "ALIMTALK_ONLY", variableBindings: { "[*6*]": "PARENT_CODE", "[*2*]": "STUDENT_NAME" } });
});


test("대체 문자를 해제하면 문자 전용 변수와 원문 없이 알림톡만 저장한다", async ({ page }) => {
  const mutations = await installMessages(page);
  await page.goto("/messages"); await loginAs(page, "관리자");
  await page.getByRole("tab", { name: "템플릿", exact: true }).click();
  await page.getByRole("button", { name: "템플릿 추가" }).click();
  await page.getByLabel("템플릿 종류").selectOption("ALIMTALK");
  await page.getByLabel("이름", { exact: true }).fill("새 안내");
  await page.getByLabel("승인 코드").fill("MOCK-ONLY");
  await page.getByLabel("알림톡 원문").fill("수업 안내입니다.");
  const sms = page.getByLabel("알림톡 발송 실패 시 문자로 보내기");
  await sms.check();
  await page.getByLabel("대체 문자 원문 (필수)").fill("[*3*] 안내");
  await page.getByRole("combobox", { name: "[*3*]" }).selectOption("STUDENT_NAME");
  await sms.uncheck();
  await expect(page.getByRole("combobox", { name: "[*3*]" })).toHaveCount(0);
  await page.getByRole("checkbox", { name: /승인된 코드/ }).check();
  await page.getByRole("button", { name: "연결 저장" }).click();
  await expect(page.getByRole("dialog")).toHaveCount(0);
  expect(mutations[0].body).toMatchObject({ defaultChannelPolicy: "ALIMTALK_ONLY", variableBindings: {} });
  expect(mutations[0].body).not.toHaveProperty("fallbackContent");
});

for (const [width, height] of [[390, 844], [768, 1024], [1280, 720]]) {
  test(`${width}px 문자 작성 순서와 발송 방법 높이, 알림톡 예시와 심사 원문을 구분한다`, async ({ page }, testInfo) => {
    await page.setViewportSize({ width, height });
    await installMessages(page);
    await page.goto("/messages");
    await loginAs(page, "관리자");
    const policies = page.getByRole("group", { name: "보내는 방법" });
    const fields = [page.getByRole("combobox", { name: "템플릿", exact: true }), page.getByRole("textbox", { name: "제목", exact: true }),
      page.getByRole("textbox", { name: "발송 내용", exact: true }), policies, page.locator("input[type=datetime-local]")];
    await expect(fields[0].locator("option")).toHaveCount(2);
    await expect(policies).toHaveAccessibleDescription("SMS 또는 긴 문자(LMS)로 보냅니다.");
    const boxes = await Promise.all(fields.map(field => field.boundingBox()));
    boxes.slice(1).forEach((box, i) => expect(box!.y).toBeGreaterThanOrEqual(boxes[i]!.y + boxes[i]!.height));
    expect(boxes[3]!.height).toBeLessThan(120);
    const radios = await policies.getByRole("radio").evaluateAll(nodes => nodes.map(node => node.getBoundingClientRect().toJSON()));
    expect(radios).toHaveLength(3);
    for (const i of [0, 1]) expect(radios[i].right - radios[i + 1].x).toBeCloseTo(1, 1);
    for (const radio of radios) {
      expect(radio.y).toBe(radios[0].y);
      expect(radio.height).toBeGreaterThanOrEqual(width <= 900 ? 44 : 40);
    }
    await policies.evaluate(node => node.scrollIntoView({ block: "center" }));
    await page.screenshot({ path: testInfo.outputPath(`composer-${width}.png`), fullPage: true });
    await page.getByRole("tab", { name: "템플릿", exact: true }).click();
    const example = page.getByText("학생 이름 → 예: 샘플학생01");
    await expect(example).toBeVisible();
    await expect(page.getByText(/#\{|\[\*/).first()).toBeHidden();
    await example.scrollIntoViewIfNeeded();
    await page.screenshot({ path: testInfo.outputPath(`template-${width}.png`), fullPage: true });
    await page.getByText("뿌리오 심사", { exact: true }).click();
    await expect(page.getByText("#{학생이름} → [*1*] · 학생 이름")).toBeVisible();
  });
}

test("알림톡 전용 템플릿은 직접 입력 번호를 구분하고 대체 문자와 변수를 숨긴다", async ({ page }) => {
  await installMessages(page, { content: "[*1*] / [*2*]", fallbackContent: "대체 안내 [*3*]", defaultChannelPolicy: "ALIMTALK_ONLY", alimtalkSendable: true });
  await page.goto("/messages");
  await loginAs(page, "관리자");
  await page.getByRole("tab", { name: "템플릿", exact: true }).click();
  await expect(page.getByText("입력값 1 / 입력값 2")).toBeVisible();
  await expect(page.getByText("직접 입력 2 → 예: 입력값 2")).toBeVisible();
  await page.getByText("뿌리오 심사", { exact: true }).click();
  await expect(page.getByText("[*1*] / [*2*]", { exact: true })).toBeVisible();
  await expect(page.getByText(/대체 안내|직접 입력 3/)).toHaveCount(0);
});
