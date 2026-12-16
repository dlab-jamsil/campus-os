import type { Page } from "@playwright/test";
import { expect, loginAs, test } from "./support/core-flow-fixture";

// BE #423 교안 목록 요약 계약을 운영 규모(과정 34 · 교안 60)로 흉내 냅니다.
const tracks = [
  { id: 801, name: "블록 코딩", courses: ["스크래치 입문 S1", "스크래치 게임 만들기 S2", "엔트리 기초 E1", "마이크로비트 메이커 M1", "로봇 코딩 R1", "엔트리 피지컬 컴퓨팅 E2", "스크래치 애니메이션 S3"] },
  { id: 802, name: "파이썬 기초", courses: ["Python C1", "Python C2 · 조건과 반복", "Python C3 · 리스트와 함수", "Python C4 · 파일과 예외", "Python 터틀 그래픽", "Python 데이터 기초", "Python 겨울 특강"] },
  { id: 803, name: "파이썬 심화·알고리즘", courses: ["Python 객체지향 A1", "자료구조 A2", "알고리즘 A3", "알고리즘 A4", "백준 실버반", "백준 골드반", "pandas 데이터 분석"] },
  { id: 804, name: "웹·앱 프로젝트", courses: ["HTML·CSS 웹 페이지", "JavaScript 인터랙티브 웹", "React 나만의 앱", "앱 인벤터", "Pygame 게임 개발", "AI 이미지 분류기"] },
  { id: 805, name: "자격증·대회 대비", courses: ["COS 3급 대비반", "COS Pro 2급 대비반", "KOI 1차 대비", "NYPC 대비 특강", "SW 사고력 경시", "CT 인증 대비", "COS Pro 1급 심화"] },
];
const courses = tracks.flatMap(track => track.courses.map(name => ({ track, name }))).map(({ track, name }, index) => ({ id: name === "Python C1" ? 71 : 700 + index, code: `C-${index + 1}`, name, category: "PYTHON", target: "초등 고학년", description: `${track.name} 과정`, durationMinutes: 120, status: "ACTIVE", version: 1, trackId: track.id }));
const programs = [{ id: 61, name: "예시 정규 로드맵", description: "", order: 0, version: 1, tracks: tracks.map((track, order) => ({ id: track.id, name: track.name, description: "", order, style: "BLUE", version: 1, nextTracks: [],
  stages: courses.filter(course => course.trackId === track.id).map((course, i) => ({ id: track.id * 10 + i, courseId: course.id, courseName: course.name, description: course.name, sequence: i + 1, version: 0 })) })) }];

type Item = Record<string, unknown> & { collectionId: number; title: string; published: boolean; chapterCount: number; updatedAt: string | null; courseLinks: { count: number; first: { courseId: number; courseName: string } | null }; visibility: { contradiction: boolean } };
const items: Item[] = Array.from({ length: 60 }, (_, i) => {
  const empty = i % 6 === 5; const published = i === 0 || i % 4 !== 3; const contradiction = i === 3 || i === 15;
  const course = courses[(i * 7) % courses.length];
  return { collectionId: 601 + i, title: i === 0 ? "파이썬 기초 학습 순서" : `교안 ${String(i + 1).padStart(2, "0")} ${course.name}`, published: contradiction ? false : published, chapterCount: i === 0 ? 24 : empty ? 0 : 3 + (i % 9), unitCount: i === 0 ? 216 : empty ? 0 : 12 + i,
    // 교안 02는 서버가 수정 시각을 보내지 않은 경우입니다.
    updatedAt: i === 1 ? null : new Date(Date.UTC(2026, 11, 6, 0) - i * 36e5 * 20).toISOString(),
    courseLinks: i % 5 === 4 ? { count: 0, first: null } : { count: 1 + (i % 3), first: { courseId: course.id, courseName: course.name } },
    visibility: { studentDefaultLinkCount: i % 2 === 0 || contradiction ? 1 : 0, openedClassCount: i % 2 ? 2 : 0, contradiction },
    progressTargetStudentCount: 100, inProgressStudentCount: 75, completedStudentCount: 23, learningStudentCount: i === 0 ? 98 : published && !empty ? (i * 13) % 40 : 0, pendingReviewCount: i === 0 ? 64 : i === 2 ? 8 : 0 };
});
const attention = { pendingReviewCount: 72, pendingReviewCollectionCount: 2, pendingReviewStudentCount: 13, contradictionLinkCount: 2, emptyCollectionCount: items.filter(item => item.chapterCount === 0).length };

async function installLibrary(page: Page, options: { mineEmpty?: boolean; noCollections?: boolean } = {}) {
  const requests: URLSearchParams[] = [];
  await page.route(/\/api\/v1\/academic\/courses(\?.*)?$/, route => route.request().method() === "GET" ? route.fulfill({ json: courses.map(({ trackId: _track, ...course }) => course) }) : route.fallback());
  await page.route(/\/api\/v1\/learning-paths\/programs$/, route => route.request().method() === "GET" ? route.fulfill({ json: programs }) : route.fallback());
  await page.route(/\/api\/v1\/lesson-review-queue\?/, route => route.fulfill({ json: { content: [{ answerId: 9001, collectionId: 601, collectionTitle: "파이썬 기초 학습 순서", lessonId: 201, unitId: 401, chapterTitle: "함수", unitTitle: "실습 2", answerType: "essay", studentId: 10001, studentName: "김서연", className: "화 16:00반", submittedAt: "2026-12-03T07:00:00Z", version: 1 }], page: 0, size: 1, totalElements: 72, totalPages: 72 } }));
  await page.route(/\/api\/v1\/lesson-collections\/summary\?/, route => {
    const search = new URL(route.request().url()).searchParams; requests.push(search);
    const size = Number(search.get("size")); const page = Number(search.get("page")); const status = search.get("status"); const query = search.get("query") ?? ""; const courseId = search.get("courseId");
    let rows = options.noCollections || (options.mineEmpty && search.get("scope") === "MINE") ? [] : items.filter(item => (!query || item.title.includes(query))
      && (!courseId || item.courseLinks.first?.courseId === Number(courseId))
      && (status === "ALL" || (status === "PUBLISHED" && item.published) || (status === "DRAFT" && !item.published) || (status === "ATTENTION" && (item.visibility.contradiction || item.chapterCount === 0))));
    if (search.get("sort") === "TITLE") rows = [...rows].sort((a, b) => a.title.localeCompare(b.title, "ko"));
    const zero = { pendingReviewCount: 0, pendingReviewCollectionCount: 0, pendingReviewStudentCount: 0, contradictionLinkCount: 0, emptyCollectionCount: 0 };
    return route.fulfill({ json: { content: rows.slice(page * size, page * size + size), page, size, totalElements: rows.length, totalPages: Math.ceil(rows.length / size), attention: options.noCollections ? zero : attention } });
  });
  return requests;
}

const viewport = (width: number) => ({ width, height: width === 390 ? 844 : 900 });

test("관리자는 처리할 것과 교안 20개 단위 목록을 첫 화면에서 보고 필터·페이지를 오간다", async ({ page }) => {
  await page.setViewportSize(viewport(1440));
  const requests = await installLibrary(page);
  await page.goto("/lessons"); await loginAs(page, "관리자");
  const table = page.getByRole("table", { name: "교안 목록", exact: true });
  await expect(table.locator("tbody tr")).toHaveCount(20);
  expect(requests[0].get("scope")).toBe("ALL");
  expect(requests[0].get("size")).toBe("20");

  const attentionArea = page.getByRole("region", { name: "처리할 것" });
  await expect(attentionArea).toContainText("72검토 대기 답안교안 2개 · 학생 13명");
  await expect(attentionArea).toContainText("공개 설정 확인");
  await expect(attentionArea).toContainText("챕터 없는 교안");
  // 챕터 행은 목록에 없고, 의미 없는 메타(단계 · 강, 수정 —)도 없습니다.
  await expect(table).not.toContainText("단계 ·");
  const first = table.locator("tbody tr").first();
  await expect(first).toContainText("24챕터 · 216쪽");
  await expect(first).toContainText("진행 중 75명");
  await expect(first).toContainText("완료 23명");
  await expect(first).toContainText("검토 대기 64");
  await expect(first).toContainText("12월 6일");
  await expect(first.locator("td time")).toHaveAttribute("datetime", /2026-12-06/);
  const missingUpdated = table.locator("tbody tr", { hasText: "교안 02" }).locator("td").last();
  await expect(missingUpdated).toHaveText("기록 없음");
  await expect(missingUpdated).not.toHaveText("—");
  await expect(first.locator(".status-badge")).toHaveCount(0);
  const contradiction = table.locator("tbody tr", { hasText: "교안 04" });
  await expect(contradiction.getByText("게시 전").filter({ visible: true })).toHaveCount(1);
  await expect(contradiction).toContainText("과정 수강생 공개 켜짐");

  // 1440 첫 화면에 처리할 것과 교안 10개 이상이 보입니다.
  const fold = 900;
  expect((await attentionArea.boundingBox())!.y).toBeLessThan(fold);
  const visibleRows = await table.locator("tbody tr").evaluateAll((rows, limit) => rows.filter(row => row.getBoundingClientRect().bottom <= limit).length, fold);
  expect(visibleRows).toBeGreaterThanOrEqual(10);
  // 같은 행의 칸은 세로 가운데가 맞습니다.
  const centers = await first.locator("th, td").evaluateAll(cells => cells.map(cell => { const box = cell.getBoundingClientRect(); return Math.round(box.top + box.height / 2); }));
  expect(Math.max(...centers) - Math.min(...centers)).toBeLessThanOrEqual(1);
  expect(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth)).toBe(true);

  await page.getByRole("navigation", { name: "교안 페이지" }).getByRole("button", { name: "다음 페이지" }).click();
  await expect(page).toHaveURL(/p=2/);
  await expect(page.getByText("21–40 / 60개")).toBeVisible();
  await expect.poll(() => requests.at(-1)?.get("page")).toBe("1");

  await attentionArea.getByRole("button", { name: "보기", exact: true }).click();
  await expect(page).toHaveURL(/status=attention/);
  await expect(page).not.toHaveURL(/p=2/);
  await expect(page.getByRole("group", { name: "교안 상태" }).getByRole("button", { name: "확인 필요" })).toHaveAttribute("aria-pressed", "true");
  await expect.poll(() => requests.at(-1)?.get("status")).toBe("ATTENTION");
  await expect(table.locator("tbody tr")).toHaveCount(12);

  const course = page.getByRole("combobox", { name: "과정 선택" });
  await course.click();
  await expect(page.getByRole("listbox", { name: "과정 선택" })).toContainText("파이썬 심화·알고리즘");
  await course.fill("심화·알고리즘");
  await expect(page.getByRole("option", { name: "자료구조 A2" })).toBeVisible();
  await expect(page.getByRole("option", { name: "Python C1", exact: true })).toHaveCount(0);
  await course.fill("Python C1");
  await page.getByRole("option", { name: "Python C1", exact: true }).click();
  await expect(page).toHaveURL(/course=71/);
  await expect.poll(() => requests.at(-1)?.get("courseId")).toBe("71");

  await page.getByRole("searchbox", { name: "교안 검색" }).fill("없는 교안");
  await expect(page.getByText("조건에 맞는 교안이 없습니다.")).toBeVisible();
  await page.getByRole("button", { name: "검색·필터 지우기" }).click();
  await expect(table.locator("tbody tr")).toHaveCount(20);
  await expect(course).toHaveValue("과정 전체");

  await page.getByRole("combobox", { name: "정렬" }).selectOption({ label: "이름순" });
  await expect.poll(() => requests.at(-1)?.get("sort")).toBe("TITLE");

  const tabs = page.getByRole("navigation", { name: "교안 목록 구분" });
  await tabs.getByRole("button", { name: /^외부 자료/ }).click();
  await expect(page).toHaveURL(/list=external/);
  await expect(table).toHaveCount(0);
  await tabs.getByRole("button", { name: /^교안/ }).click();
  await expect(table).toBeVisible();

  await attentionArea.getByRole("button", { name: "답안 확인" }).click();
  await expect(page).toHaveURL(/collection=601/);
  await expect(page).toHaveURL(/(view|tab)=learning/);
  await page.goBack();
  await expect(table).toBeVisible();
  // 교안에서 돌아오면 정렬·필터가 그대로입니다.
  await expect(page.getByRole("combobox", { name: "정렬" })).toHaveValue("TITLE");
  const firstByTitle = table.locator("tbody tr").first();
  const id = await firstByTitle.getAttribute("data-collection-id");
  await firstByTitle.getByRole("button").click();
  await expect(page).toHaveURL(new RegExp(`collection=${id}`));
});

test("담당 교안이 없는 강사도 전체 교안부터 보고 내 반 과정만 선택할 수 있다", async ({ page }) => {
  await page.setViewportSize(viewport(1440));
  const requests = await installLibrary(page, { mineEmpty: true });
  await page.goto("/lessons"); await loginAs(page, "Young 강사");
  const course = page.getByRole("combobox", { name: "과정 선택" });
  await expect(course).toHaveValue("과정 전체");
  await expect(page.getByRole("table", { name: "교안 목록", exact: true }).locator("tbody tr")).toHaveCount(20);
  expect(requests[0].get("scope")).toBe("ALL");
  await course.click();
  await page.getByRole("option", { name: /내 반 과정/ }).click();
  await expect(page).toHaveURL(/course=mine/);
  await expect(page.getByText("내 반 과정에 연결된 교안이 없습니다.")).toBeVisible();
  expect(requests.at(-1)?.get("scope")).toBe("MINE");
  await expect(course).toHaveValue("내 반 과정");
  await page.getByRole("button", { name: "과정 전체 보기" }).click();
  await expect(page).not.toHaveURL(/course=/);
  await expect.poll(() => requests.at(-1)?.get("scope")).toBe("ALL");
  await expect(page.getByRole("table", { name: "교안 목록", exact: true }).locator("tbody tr")).toHaveCount(20);
  await expect(course).toHaveValue("과정 전체");
  await page.reload();
  await expect(course).toHaveValue("과정 전체");
  await expect.poll(() => requests.at(-1)?.get("scope")).toBe("ALL");
});

test("교안이 하나도 없으면 처리할 것 없이 첫 교안 안내를 보여 준다", async ({ page }) => {
  await page.setViewportSize(viewport(1440));
  await installLibrary(page, { noCollections: true });
  await page.goto("/lessons"); await loginAs(page, "관리자");
  await expect(page.getByText("등록된 교안이 없습니다.")).toBeVisible();
  await expect(page.getByRole("region", { name: "처리할 것" })).toHaveCount(0);
  await expect(page.getByRole("table", { name: "교안 목록", exact: true })).toHaveCount(0);
});

test("390px에서는 처리할 것 1개와 두 줄 카드로 교안을 보여 준다", async ({ page }) => {
  await page.setViewportSize(viewport(390));
  await installLibrary(page);
  await page.goto("/lessons"); await loginAs(page, "관리자");
  const table = page.getByRole("table", { name: "교안 목록", exact: true });
  await expect(table.locator("tbody tr")).toHaveCount(20);
  const attentionArea = page.getByRole("region", { name: "처리할 것" });
  await expect(attentionArea.getByRole("button", { name: "답안 확인" })).toBeVisible();
  await expect(attentionArea.getByRole("button", { name: "공개 설정 보기" })).toBeHidden();
  await expect(attentionArea).toContainText("처리할 것 3개 중 1");
  await expect(table.locator("thead")).toBeHidden();
  const first = table.locator("tbody tr").first();
  // 1줄 교안 이름, 2줄 과정 · 구성 · 학습입니다.
  const lines = await first.locator("th, td").evaluateAll(cells => new Set(cells.filter(cell => getComputedStyle(cell).display !== "none").flatMap(cell => [...cell.getClientRects()].map(rect => Math.round(rect.top)))).size);
  expect(lines).toBe(2);
  // 각 카드의 보조 정보는 한 줄이고, 진행·완료·검토 수가 잘리지 않습니다.
  for (const row of await table.locator("tbody tr").all()) {
    const learning = row.locator("td").nth(3);
    const counts = await learning.locator(":scope > span").evaluateAll(spans => spans.map(span => ({
      top: Math.round(span.getBoundingClientRect().top),
      fits: span.scrollWidth <= span.clientWidth,
    })));
    expect(new Set(counts.map(count => count.top)).size).toBe(1);
    expect(counts.every(count => count.fits)).toBe(true);
    await expect(learning).toContainText("75");
    await expect(learning).toContainText("23");
  }

  const text = (await first.innerText()).replace(/\s+/g, " ");
  expect(text).toContain("24챕터");
  expect(text).not.toContain("216쪽");
  expect(text).toContain("검토 64");
  const firstBox = (await first.boundingBox())!;
  expect(firstBox.y + firstBox.height).toBeLessThan(844);
  expect(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth)).toBe(true);
  if (process.env.CAPTURE_REVIEW) {
    for (const width of [1280, 768, 390]) {
      await page.setViewportSize({ width, height: width === 1280 ? 720 : width === 768 ? 1024 : 844 });
      await page.screenshot({ path: `docs/reviews/599-learning/library-${width}.png` });
    }
  }

});

test("연결 없는 교안은 학생 공개 칸을 비우고 공개 설정 확인은 과정 연결의 확인 필요로 보낸다", async ({ page }) => {
  await page.setViewportSize(viewport(1440));
  await installLibrary(page);
  await page.goto("/lessons"); await loginAs(page, "관리자");
  const table = page.getByRole("table", { name: "교안 목록", exact: true });
  const unlinked = table.locator("tbody tr", { hasText: "교안 05" });
  await expect(unlinked).toContainText("연결 없음");
  await expect(unlinked.locator("td").nth(1)).toHaveText("—");
  await expect(table).not.toContainText("공개한 반 없음");
  await page.getByRole("region", { name: "처리할 것" }).getByRole("button", { name: "공개 설정 보기" }).click();
  await expect(page).toHaveURL(/view=links&links=attention/);
  await expect(page.getByRole("region", { name: "교안 연결 관리", exact: true })).toBeVisible();
});
