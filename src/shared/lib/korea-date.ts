export function getKoreaDateTimeParts() {
  const parts = new Intl.DateTimeFormat("en-CA", {
    timeZone: "Asia/Seoul",
    year: "numeric",
    month: "2-digit",
    day: "2-digit",
    hour: "2-digit",
    minute: "2-digit",
    hour12: false,
  }).formatToParts(new Date());
  const value = (type: string) => parts.find((part) => part.type === type)?.value ?? "";

  return {
    date: `${value("year")}-${value("month")}-${value("day")}`,
    time: `${value("hour")}:${value("minute")}`,
  };
}

const koreaDateTimeFormatter = new Intl.DateTimeFormat("ko-KR", {
  timeZone: "Asia/Seoul",
  year: "numeric",
  month: "numeric",
  day: "numeric",
  weekday: "short",
  hour: "numeric",
  minute: "2-digit",
  hour12: true,
});

export function formatKoreaDateTime(value: string, fallback = "시각 확인 필요") {
  const date = new Date(value);
  if (Number.isNaN(date.getTime())) return fallback;
  const parts = koreaDateTimeFormatter.formatToParts(date);
  const part = (type: Intl.DateTimeFormatPartTypes) => parts.find((item) => item.type === type)?.value ?? "";
  return `${part("year")}년 ${part("month")}월 ${part("day")}일(${part("weekday")}) ${part("dayPeriod")} ${part("hour")}:${part("minute")}`;
}

const koreaDayFormatter = new Intl.DateTimeFormat("ko-KR", { timeZone: "Asia/Seoul", month: "long", day: "numeric" });
const koreaYearFormatter = new Intl.DateTimeFormat("ko-KR", { timeZone: "Asia/Seoul", year: "numeric" });

/** 목록용 짧은 날짜입니다. 올해는 `12월 4일`, 다른 해는 연도를 붙입니다. 값이 없거나 잘못되면 null입니다. */
export function formatKoreaShortDate(value: string | null | undefined, now = new Date()) {
  if (!value) return null;
  const date = new Date(value);
  if (Number.isNaN(date.getTime())) return null;
  const day = koreaDayFormatter.format(date);
  return koreaYearFormatter.format(date) === koreaYearFormatter.format(now) ? day : `${koreaYearFormatter.format(date)} ${day}`;
}

const koreaTimeFormatter = new Intl.DateTimeFormat("ko-KR", { timeZone: "Asia/Seoul", hour: "numeric", minute: "2-digit", hour12: true });

/** 목록용 짧은 날짜와 시각입니다. 올해는 `12월 4일 오전 10:00`, 다른 해는 연도를 붙입니다. 값이 없거나 잘못되면 null입니다. */
export function formatKoreaShortDateTime(value: string | null | undefined, now = new Date()) {
  const day = formatKoreaShortDate(value, now);
  return day && value ? `${day} ${koreaTimeFormatter.format(new Date(value))}` : null;
}
