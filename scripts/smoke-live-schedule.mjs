const apiBaseUrl = (process.env.API_BASE_URL ?? "http://127.0.0.1:18080/api").replace(/\/$/, "");
const loginId = process.env.SCHEDULE_LOGIN_ID ?? "young";
const password = process.env.SCHEDULE_PASSWORD ?? "demo";
const from = process.env.SCHEDULE_FROM ?? "2026-08-17";
const to = process.env.SCHEDULE_TO ?? "2026-11-17";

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

const loadSchedule = async (scope) => {
  const params = new URLSearchParams({ from, to, scope, page: "0", size: "100", sort: "date,asc" });
  return readJson(await fetch(`${apiBaseUrl}/v1/academic/schedule?${params}`, {
    headers: { authorization: `Bearer ${token.accessToken}`, "x-request-id": `live-schedule-${scope}` },
  }), `${scope} schedule`);
};

const mine = await loadSchedule("mine");
const campus = await loadSchedule("campus");
if (!Array.isArray(mine.items) || mine.items.length === 0) throw new Error("mine schedule has no demo session.");
if (!Array.isArray(campus.items) || campus.items.length < mine.items.length) throw new Error("campus schedule is incomplete.");
if (mine.items.some((item) => !Number.isSafeInteger(item.sessionId) || !Number.isSafeInteger(item.classId) || !Number.isSafeInteger(item.instructorId))) {
  throw new Error("mine schedule does not expose stable numeric IDs.");
}
if (campus.items.some((item) => !Array.isArray(item.roster) || item.roster.length > 0)) {
  throw new Error("instructor campus schedule exposed roster data.");
}

console.log(`Live schedule smoke passed: mine=${mine.items.length}, campus=${campus.items.length}.`);
