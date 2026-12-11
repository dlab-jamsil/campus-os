const apiBaseUrl = (process.env.API_BASE_URL ?? "http://127.0.0.1:18080/api").replace(/\/$/, "");
const loginId = process.env.ATTENDANCE_LOGIN_ID ?? "young";
const password = process.env.ATTENDANCE_PASSWORD ?? "demo";
const date = process.env.ATTENDANCE_DATE ?? new Intl.DateTimeFormat("en-CA", {
  timeZone: "Asia/Seoul", year: "numeric", month: "2-digit", day: "2-digit",
}).format(new Date());

const readJson = async (response, label) => {
  const body = await response.json().catch(() => null);
  if (!response.ok) throw new Error(`${label} failed (${response.status}): ${JSON.stringify(body)}`);
  return body;
};

const token = await readJson(await fetch(`${apiBaseUrl}/v1/auth/login`, {
  method: "POST",
  headers: { "content-type": "application/json" },
  body: JSON.stringify({ loginId, password }),
}), "login");

const params = new URLSearchParams({ date, page: "0", size: "100", sort: "scheduledAt,asc" });
const attendance = await readJson(await fetch(`${apiBaseUrl}/v1/attendance/today?${params}`, {
  headers: { authorization: `Bearer ${token.accessToken}`, "x-request-id": "live-attendance" },
}), "today attendance");

if (attendance.date !== date || !Array.isArray(attendance.items)) {
  throw new Error("today attendance response does not match the page contract.");
}
const summaryKeys = ["totalCount", "checkedCount", "lateCount", "notArrivedCount", "absentCount", "smsAttentionCount"];
if (!attendance.summary || summaryKeys.some((key) => !Number.isSafeInteger(attendance.summary[key]))) {
  throw new Error("today attendance summary does not match the numeric contract.");
}
if (attendance.items.some((item) => !Number.isSafeInteger(item.enrollmentId) || !Number.isSafeInteger(item.sessionId))) {
  throw new Error("today attendance does not expose stable enrollment and session IDs.");
}
if (attendance.summary.totalCount !== attendance.totalElements) {
  throw new Error("today attendance summary and pagination totals disagree.");
}

console.log(`Live attendance smoke passed: date=${date}, rows=${attendance.items.length}, total=${attendance.totalElements}.`);
