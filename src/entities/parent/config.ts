import { brand, brandFullName } from "../../shared/config/brand";

/** Public academy contact from deployment brand settings; empty values hide their action. */
export const parentCampusContact = { name: brandFullName, phone: brand.phone, phoneHref: brand.phoneHref, kakaoHref: brand.kakaoUrl, address: brand.address } as const;
export const parentReportPhaseLabels = { BEGINNING: "초기", MIDDLE: "중간", ENDING: "마무리" } as const;
export const parentTabs = [
  { path: "/parent/home", label: "홈" }, { path: "/parent/reports", label: "리포트" },
  { path: "/parent/curriculum", label: "커리큘럼" }, { path: "/parent/works", label: "포트폴리오" }, { path: "/parent/schedule", label: "일정" },
] as const;
export function parentDate(value: string) { return new Intl.DateTimeFormat("ko-KR", { year: "numeric", month: "numeric", day: "numeric", weekday: "short", timeZone: "UTC" }).format(new Date(`${value}T12:00:00Z`)); }
export function parentInstant(value: string, timezone: string, hourCycle?: "h23") { return new Intl.DateTimeFormat("ko-KR", { year: "numeric", month: "numeric", day: "numeric", weekday: "short", hourCycle, hour: "2-digit", minute: "2-digit", timeZone: timezone }).format(new Date(value)); }
