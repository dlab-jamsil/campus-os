import { chromium } from "@playwright/test";

const frontendUrl = process.env.FRONTEND_URL ?? "http://127.0.0.1:5173";
const screenshotPath = process.env.STUDENT_DETAIL_SCREENSHOT;
// 시드 보호자 번호를 저장소에 두지 않는다. 값이 있으면 정확히 비교하고, 없으면 휴대폰 번호 형식만 확인한다.
const expectedGuardianPhone = process.env.STUDENT_DETAIL_GUARDIAN_PHONE?.trim();
const guardianPhoneMatches = (text) => expectedGuardianPhone ? text.includes(expectedGuardianPhone) : /01[016789]-\d{3,4}-\d{4}/.test(text);
const browser = await chromium.launch();

try {
  const page = await browser.newPage({ viewport: { width: 1440, height: 1000 } });
  const failedApiResponses = [];
  page.on("response", (response) => {
    if (response.url().includes("/api/") && response.status() >= 400) {
      failedApiResponses.push(`${response.status()} ${response.request().method()} ${response.url()}`);
    }
  });

  await page.goto(`${frontendUrl}/students`);
  await page.getByLabel("아이디", { exact: true }).fill("admin");
  await page.getByLabel("비밀번호", { exact: true }).fill("demo");
  await page.getByRole("button", { name: "로그인", exact: true }).click();
  await page.getByRole("row", { name: /강라준/ }).click();

  const primaryGuardian = page.getByLabel("대표 보호자 정보");
  await primaryGuardian.waitFor();
  const guardianText = await primaryGuardian.innerText();
  if (!guardianText.includes("강라준 보호자") || !guardianPhoneMatches(guardianText)) {
    throw new Error(`Representative guardian is incomplete: ${guardianText}`);
  }

  const recipientPicker = page.getByLabel("문자 수신 보호자");
  await recipientPicker.getByRole("button", { name: /강라준 보호자/ }).waitFor();
  await page.getByLabel("학생 피드백 학기").waitFor();
  await page.getByRole("textbox", { name: "피드백 문자 내용" }).waitFor();
  await page.getByRole("button", { name: "문자로 전송" }).waitFor();

  if (failedApiResponses.length > 0) {
    throw new Error(`Student detail API failed:\n${failedApiResponses.join("\n")}`);
  }
  if (screenshotPath) await page.screenshot({ path: screenshotPath, fullPage: true });

  await page.setViewportSize({ width: 1024, height: 768 });
  const horizontalOverflow = await page.evaluate(() => document.documentElement.scrollWidth - window.innerWidth);
  if (horizontalOverflow > 1) throw new Error(`Student detail overflows tablet viewport by ${horizontalOverflow}px.`);
} finally {
  await browser.close();
}

console.log("Live student detail UI smoke passed with guardian and feedback messaging controls.");
