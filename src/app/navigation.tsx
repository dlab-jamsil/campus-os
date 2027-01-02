import {
  Award,
  BookOpenText,
  CalendarCheck2,
  ClipboardList,
  Clock3,
  CreditCard,
  KeyRound,
  Keyboard,
  LayoutDashboard,
  MessageSquareText,
  Route,
  Target,
  UserRoundCog,
  UsersRound,
  Trophy,
} from "lucide-react";
import type { ElementType } from "react";
import type { PageId, TeacherPermissions, UserRole } from "../entities/models";

export const navItems = [
  { id: "portfolio", label: "포트폴리오", icon: BookOpenText },
  { id: "dashboard", label: "대시보드", icon: LayoutDashboard },
  { id: "schedule", label: "시간표", icon: Clock3 },
  { id: "attendance", label: "출결", icon: CalendarCheck2 },
  { id: "operations", label: "운영기록", icon: ClipboardList },
  { id: "students", label: "학생 관리", icon: UsersRound },
  { id: "payments", label: "결제 관리", icon: CreditCard },
  { id: "feedback", label: "학기 피드백", icon: MessageSquareText },
  { id: "counseling", label: "상담 관리", icon: ClipboardList },
  { id: "lessons", label: "교안/자료", icon: BookOpenText },
  { id: "curriculum", label: "커리큘럼", icon: Route },
  { id: "progress", label: "커리큘럼", icon: Route },
  { id: "certifications", label: "자격증·대회", icon: Award },
  { id: "testing", label: "진단 테스트", icon: Target },
  { id: "typing", label: "타자 연습", icon: Keyboard },
  { id: "contests", label: "대회 참가", icon: Trophy },
  { id: "messages", label: "문자 발송", icon: MessageSquareText },
  { id: "instructors", label: "강사 관리", icon: UserRoundCog },
  { id: "accounts", label: "계정 관리", icon: KeyRound },
] satisfies { id: PageId; label: string; icon: ElementType }[];

export const navGroups: { label: string; pages: PageId[] }[] = [
  { label: "오늘", pages: ["dashboard", "schedule", "attendance", "operations", "messages"] },
  { label: "학생·상담", pages: ["students", "payments", "counseling", "feedback"] },
  { label: "학습 관리", pages: ["lessons", "curriculum", "progress", "certifications", "testing"] },
  { label: "학습 활동", pages: ["portfolio", "typing"] },
  { label: "설정", pages: ["instructors", "accounts"] },
];

export const roleConfig: Record<UserRole, { label: string; defaultPage: PageId; pages: PageId[] }> = {
  admin: {
    label: "관리자",
    defaultPage: "dashboard",
    pages: ["dashboard", "schedule", "attendance", "operations", "students", "payments", "counseling", "feedback", "lessons", "curriculum", "certifications", "testing", "typing", "contests", "messages", "instructors", "accounts"],
  },
  teacher: {
    label: "강사",
    defaultPage: "dashboard",
    pages: ["dashboard", "schedule", "attendance", "operations", "students", "lessons", "curriculum", "certifications", "contests", "testing", "feedback"],
  },
  staff: {
    label: "직원",
    defaultPage: "dashboard",
    pages: ["dashboard", "schedule", "attendance", "operations", "students", "lessons", "curriculum", "certifications", "contests", "testing", "messages"],
  },
  student: {
    label: "학생",
    defaultPage: "dashboard",
    pages: ["portfolio", "dashboard", "lessons", "testing", "progress", "certifications", "typing", "contests"],
  },
};

export function getAvailablePages(role: UserRole, permissions: TeacherPermissions): PageId[] {
  if (role === "admin" || role === "student") return roleConfig[role].pages;

  return roleConfig[role].pages.filter((page) => {
    if (page === "certifications" || page === "contests") return role === "staff" || permissions.studentRecords;
    if (page === "feedback") return role === "teacher" && permissions.feedbackWrite;
    if (page === "attendance") return permissions.attendanceManage;
    if (page === "operations") return role === "staff" || permissions.studentRecords;
    if (page === "messages") return role === "staff";
    if (page === "students") return permissions.studentRecords;
    if (role === "teacher" && page === "curriculum") return permissions.studentRecords;
    if (role === "staff" && (page === "schedule" || page === "curriculum")) return permissions.scheduleEdit;
    // 교안 조회는 강사의 기본 업무다. 수정 권한(materialsEdit)은 편집·관리 동작과 진단 테스트에만 적용한다.
    if (page === "lessons") return true;
    if (page === "testing") return permissions.materialsEdit;
    return page === "dashboard" || role === "teacher";
  });
}

export const pageTitles: Record<PageId, string> = {
  portfolio: "나의 포트폴리오",
  dashboard: "대시보드",
  schedule: "학기별 시간표",
  attendance: "출결 및 보강",
  operations: "운영기록",
  students: "학생 관리",
  payments: "결제 관리",
  counseling: "상담 관리",
  feedback: "학기 피드백",
  lessons: "교안/자료",
  curriculum: "커리큘럼",
  progress: "커리큘럼",
  certifications: "자격증·대회",
  testing: "진단 테스트",
  typing: "타자 연습",
  contests: "자격증·대회",
  messages: "문자 발송",
  instructors: "강사 관리",
  accounts: "계정 관리",
  settings: "설정",
};

export const pagePaths: Record<PageId, string> = {
  portfolio: "/portfolio",
  dashboard: "/dashboard",
  schedule: "/schedule",
  attendance: "/attendance",
  operations: "/operations",
  students: "/students",
  payments: "/payments",
  counseling: "/counseling",
  feedback: "/feedback",
  lessons: "/lessons",
  curriculum: "/curriculum",
  progress: "/progress",
  certifications: "/certifications",
  testing: "/testing",
  typing: "/typing",
  contests: "/contests",
  messages: "/messages",
  instructors: "/instructors",
  accounts: "/accounts",
  settings: "/settings",
};

export const learningStudent = (pathname: string) => /^\/students\/([1-9]\d*)\/learning$/.exec(pathname)?.[1];

export function getPageFromPath(pathname: string): PageId | null {
  if (learningStudent(pathname)) return "lessons";
  if (pathname === "/") return "dashboard";
  if (pathname.startsWith("/testing/exam/") || pathname.startsWith("/testing/results/")) return "testing";
  return (Object.entries(pagePaths).find(([, path]) => path === pathname)?.[0] as PageId | undefined) ?? null;
}

export function getAttendanceRoute(search: string) {
  const params = new URLSearchParams(search);
  const status = params.get("status");
  return {
    date: params.get("date") ?? undefined,
    status: ["전체", "미도착·지각", "출석", "지각", "미도착", "결석"].includes(status ?? "") ? status ?? "전체" : "전체",
    view: params.get("view") === "makeup" ? "makeup" as const : "attendance" as const,
  };
}
