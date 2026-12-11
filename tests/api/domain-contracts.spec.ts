import { expect, test } from "@playwright/test";
import { readFileSync } from "node:fs";
import { parseAccountResponseDto, parseTokenResponseDto } from "../../src/entities/session/api/auth-dto";
import { mapAuthenticatedAccount, mapTokenResponse } from "../../src/entities/session/api/auth-mapper";
import { parseSchedulePageDto } from "../../src/entities/schedule/api/schedule-dto";
import { mapSchedulePage } from "../../src/entities/schedule/api/schedule-mapper";
import { createScheduleBoardReadModel, parseScheduleBoardSlot } from "../../src/entities/schedule/schedule-board-model";
import { createCourseAccentMap } from "../../src/entities/schedule/schedule-course-accent";
import { parseTodayAttendancePageDto } from "../../src/entities/attendance/api/today-attendance-dto";
import { mapTodayAttendancePage } from "../../src/entities/attendance/api/today-attendance-mapper";
import { parseApiErrorDto, WireContractError } from "../../src/shared/api/wire-contract";

const readFixture = (name: string) => JSON.parse(
  readFileSync(new URL(`./fixtures/${name}`, import.meta.url), "utf8"),
) as Record<string, unknown>;

const accountFixture = readFixture("account-me.json");
const errorFixture = readFixture("api-error.json");
const scheduleFixture = readFixture("schedule-page.json") as Record<string, unknown> & {
  items: Record<string, unknown>[];
};
const tokenFixture = readFixture("auth-token.json");
const attendanceFixture = readFixture("today-attendance-page.json") as Record<string, unknown> & {
  items: Record<string, unknown>[];
};

test.describe("백엔드 DTO 계약과 도메인 mapper", () => {
  test("인증 응답의 numeric ID와 wire enum을 세션 도메인으로 변환한다", () => {
    const tokens = mapTokenResponse(parseTokenResponseDto(tokenFixture));
    const account = mapAuthenticatedAccount(parseAccountResponseDto(accountFixture));

    expect(tokens).toMatchObject({ tokenType: "Bearer", expiresInSeconds: 900 });
    expect(account).toMatchObject({
      id: "46002",
      campusId: "46000",
      role: "teacher",
      roleLabel: "강사",
      status: "active",
      statusLabel: "사용 중",
      capabilities: ["attendance-manage", "student-records", "feedback-write"],
    });
    expect(typeof account.id).toBe("string");
  });

  test("시간표는 session ID를 식별자로 유지하고 ISO 시간과 표시 라벨을 매핑한다", () => {
    const dto = parseSchedulePageDto(scheduleFixture);
    const result = mapSchedulePage(dto);

    expect(result.items[0]).toMatchObject({
      id: "46009",
      classId: "46007",
      courseId: "46001",
      instructor: { id: "46002", name: "Young" },
      date: "2026-08-08",
      startsAt: "10:00:00",
      type: "regular",
      typeLabel: "정규 수업",
      status: "scheduled",
      statusLabel: "예정",
      roster: [{ id: "46004", name: "샘플학생01", grade: "초5" }],
    });
    expect(result.pagination).toEqual({ page: 0, size: 20, totalElements: 1, totalPages: 1 });
  });

  test("같은 반과 시간의 정규 회차는 학기 반 카드 하나로 집계하고 보강은 별도로 보존한다", () => {
    const first = mapSchedulePage(parseSchedulePageDto(scheduleFixture)).items[0];
    const second = { ...first, id: "46010", date: "2026-08-15" as const };
    const makeup = { ...first, id: "46011", date: "2026-08-22" as const, type: "makeup" as const, typeLabel: "보강" };
    const board = createScheduleBoardReadModel([first, second, makeup], { id: "46002", name: "Young" });

    expect(board.saturdayRows).toHaveLength(4);
    const tenOClock = board.saturdayRows.find((row) => row.time === "10:00 ~ 12:00");
    expect(tenOClock?.sessionsByColumn["46002"].map((session) => ({ id: session.id, type: session.type }))).toEqual([
      { id: "46009", type: "regular" },
      { id: "46011", type: "makeup" },
    ]);
  });

  test("강의실별 열은 학기 반 기본 강의실로 묶고 강의실 미정을 마지막에 둔다", () => {
    const first = mapSchedulePage(parseSchedulePageDto(scheduleFixture)).items[0];
    const withRoom = (id: string, classId: string, room: string) => ({ ...first, id, classId, room: "오늘만 바뀐 강의실",
      classSlot: { dayOfWeek: "SATURDAY" as const, startsAt: "10:00:00", endsAt: "12:00:00", room, version: 0 } });
    const board = createScheduleBoardReadModel([withRoom("1", "c1", "10강의실"), withRoom("2", "c2", "2강의실"), withRoom("3", "c3", " ")], null, [{ id: "2", name: "Young" }], "room");

    expect(board.columns.map((column) => [column.name, column.room])).toEqual([["2강의실", "2강의실"], ["10강의실", "10강의실"], ["강의실 미정", ""]]);
    const tenOClock = board.saturdayRows.find((row) => row.time === "10:00 ~ 12:00");
    expect(tenOClock?.sessionsByColumn["room:2강의실"].map((session) => session.id)).toEqual(["2"]);
    expect(createScheduleBoardReadModel([], null, [], "room").columns).toEqual([{ id: "room:", name: "강의실 미정", isCurrent: false, room: "" }]);
  });

  test("수업이 없어도 평일과 토요일 운영 시간표 틀을 유지한다", () => {
    const board = createScheduleBoardReadModel([], null, [{ id: "2", name: "Young" }]);

    expect(board.columns).toEqual([{ id: "2", name: "Young", isCurrent: false }]);
    expect(board.weekdayRows).toHaveLength(15);
    expect([...new Set(board.weekdayRows.map((row) => row.time))]).toEqual([
      "15:00 ~ 17:00", "17:00 ~ 19:00", "19:00 ~ 21:00",
    ]);
    expect(board.saturdayRows.map((row) => row.time)).toEqual([
      "10:00 ~ 12:00", "13:00 ~ 15:00", "15:00 ~ 17:00", "17:00 ~ 19:00",
    ]);
    expect(board.hasWeekdaySessions).toBe(false);
    expect(board.hasSaturdaySessions).toBe(false);
  });

  test("시간표 셀의 요일과 시간을 수업 생성 초기값으로 변환한다", () => {
    expect(parseScheduleBoardSlot("월", "15:00 ~ 17:00")).toEqual({ dayOfWeek: "MONDAY", startTime: "15:00" });
    expect(parseScheduleBoardSlot("토", "10:00 ~ 12:00")).toEqual({ dayOfWeek: "SATURDAY", startTime: "10:00" });
    expect(parseScheduleBoardSlot("월", "시간 미정")).toBeNull();
    expect(parseScheduleBoardSlot("휴일", "10:00 ~ 12:00")).toBeNull();
  });

  test("과정에 연결된 첫 로드맵 트랙 색상을 시간표 포인트로 사용한다", () => {
    const accents = createCourseAccentMap([
      { id: "82", label: "심화", description: "", tone: "violet", order: 1, version: 1, nextGroupIds: [], items: [{ id: "92", courseId: "71", courseName: "Python C1", code: "C1-2", detail: "", sequence: 1, version: 1 }] },
      { id: "81", label: "기초", description: "", tone: "blue", order: 0, version: 1, nextGroupIds: [], items: [{ id: "91", courseId: "71", courseName: "Python C1", code: "C1-1", detail: "", sequence: 1, version: 1 }] },
      { id: "83", label: "사용자 값", description: "", tone: "custom", order: 2, version: 1, nextGroupIds: [], items: [{ id: "93", courseId: "72", courseName: "Python C2", code: "C2-1", detail: "", sequence: 1, version: 1 }] },
    ]);

    expect(accents).toEqual({ "71": { tone: "blue", trackLabel: "기초" } });
  });

  test("강의실 미지정 회차의 nullable room을 빈 표시값으로 매핑한다", () => {
    const fixture = structuredClone(scheduleFixture);
    fixture.items[0].room = null;

    const result = mapSchedulePage(parseSchedulePageDto(fixture));

    expect(result.items[0].room).toBe("");
  });

  test("오늘 출결 변경 키는 학생명 대신 enrollment/session ID를 사용한다", () => {
    const result = mapTodayAttendancePage(parseTodayAttendancePageDto(attendanceFixture));

    expect(result.items[0]).toMatchObject({
      id: "46010",
      mutationKey: { enrollmentId: "46008", sessionId: "46009" },
      student: { id: "46004", name: "샘플학생01" },
      status: "present",
      statusLabel: "출석",
      smsStatus: "sent",
      smsStatusLabel: "발송 완료",
      guardian: { relationship: "mother", relationshipLabel: "모" },
    });
    expect(result.items[1]).toMatchObject({
      id: null,
      mutationKey: { enrollmentId: "46018", sessionId: "46019" },
      instructor: null,
      checkedAt: null,
      statusLabel: "미도착",
      guardian: { relationship: null, relationshipLabel: null, name: null, maskedPhone: null },
    });
  });

  test("오류 envelope를 검증된 데이터로 분리한다", () => {
    expect(parseApiErrorDto(errorFixture)).toEqual(errorFixture);
  });

  test("서버 enum이나 ISO 형식이 바뀌면 계약 테스트가 즉시 실패한다", () => {
    expect(() => parseSchedulePageDto({
      ...scheduleFixture,
      items: [{ ...scheduleFixture.items[0], status: "POSTPONED" }],
    })).toThrow(WireContractError);

    expect(() => parseTodayAttendancePageDto({
      ...attendanceFixture,
      items: [{ ...attendanceFixture.items[0], scheduledAt: "10:00" }],
    })).toThrow(expect.objectContaining({ path: expect.stringContaining("scheduledAt") }));

    expect(() => parseAccountResponseDto({ ...accountFixture, id: "Young" })).toThrow(expect.objectContaining({ path: "response.id" }));
  });
});
