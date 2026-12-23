import type {
  ReportAchievementKind,
  ReportBlockConfig,
  ReportBlockType,
  ReportMetric,
  ReportPhase,
  ReportTemplateRevisionStatus,
  ReportTemplateSection,
} from "./models";

export const reportPhaseLabels: Record<ReportPhase, string> = {
  BEGINNING: "학기 초",
  MIDDLE: "중간",
  ENDING: "마무리",
};

export const reportRevisionStatusLabels: Record<ReportTemplateRevisionStatus, string> = {
  DRAFT: "초안",
  PUBLISHED: "게시 중",
  RETIRED: "이전 게시본",
};

/** Block type names. They are also the starting label of a new block until the operator writes the wording. */
export const reportBlockTypeInfo: Record<ReportBlockType, { label: string; description: string; keyBase: string }> = {
  TEXT: { label: "글 입력", description: "선생님이 자유롭게 쓰는 글이에요.", keyBase: "text" },
  CLASS_INTRO: { label: "수업 소개", description: "수업 학습 목표에 적은 소개를 불러와 고쳐 쓸 수 있어요.", keyBase: "classIntro" },
  GOAL_LIST: { label: "학습 목표", description: "이번 학기에 배울 목표 목록이에요.", keyBase: "goals" },
  GOAL_SCORES: { label: "목표 평가", description: "학습 목표마다 어디까지 도달했는지 평가해요.", keyBase: "goalScores" },
  METRICS: { label: "학습 지표", description: "출결, 교안 진도, 정답률처럼 자동으로 모은 값을 보여 줘요.", keyBase: "metrics" },
  STRENGTHS: { label: "잘한 점", description: "잘한 점을 항목으로 적어요.", keyBase: "strengths" },
  IMPROVEMENTS: { label: "보완할 점", description: "보완할 점과 지도 방법을 함께 적어요.", keyBase: "improvements" },
  ACHIEVEMENTS: { label: "성과", description: "작품, 자격증, 대회 기록을 골라 보여 줘요.", keyBase: "achievements" },
  ATTENDANCE: { label: "출결", description: "리포트 기간의 출결을 요약해요.", keyBase: "attendance" },
  INTERNAL_NOTE: { label: "내부 메모", description: "검토하는 사람에게만 전하는 메모예요. 보호자에게 보이지 않아요.", keyBase: "internalNote" },
};

export const reportMetricLabels: Record<ReportMetric, string> = {
  ATTENDANCE: "출석률",
  LESSON_PROGRESS: "교안 진도",
  LESSON_ACCURACY: "문제 정답률",
  ASSESSMENT_SCORE: "진단 점수",
  WORK_COUNT: "작품 수",
};

export const reportAchievementKindLabels: Record<ReportAchievementKind, string> = {
  WORK: "작품",
  CERTIFICATION: "자격증",
  CONTEST: "대회",
  EXTRA: "기타 활동",
};

/** Options each type accepts on the server; anything else is rejected with 400. */
export const reportBlockConfigKeys: Record<ReportBlockType, (keyof ReportBlockConfig)[]> = {
  TEXT: ["maxLength", "placeholder"],
  CLASS_INTRO: [],
  GOAL_LIST: ["allowStudentNote"],
  GOAL_SCORES: ["scale", "passLevel", "showAuto"],
  METRICS: ["metrics"],
  STRENGTHS: ["min", "max"],
  IMPROVEMENTS: ["min", "max"],
  ACHIEVEMENTS: ["allowedKinds"],
  ATTENDANCE: [],
  INTERNAL_NOTE: [],
};

export const reportLimits = { label: 100, help: 1000, textMaxLength: 3000, name: 100, passLevel: 5 } as const;

const defaultConfig = (type: ReportBlockType): ReportBlockConfig => {
  switch (type) {
    case "TEXT": return { maxLength: 1000 };
    case "GOAL_SCORES": return { scale: "RUBRIC", passLevel: 3, showAuto: true };
    case "METRICS": return { metrics: ["ATTENDANCE", "LESSON_PROGRESS"] };
    case "ACHIEVEMENTS": return { allowedKinds: ["WORK", "CERTIFICATION", "CONTEST"] };
    default: return {};
  }
};

/** Keys are stable identifiers inside a template (`[a-z][a-zA-Z0-9]{0,39}`) and never shown to the operator. */
export function nextReportBlockKey(type: ReportBlockType, taken: Iterable<string>) {
  const used = new Set(taken);
  const base = reportBlockTypeInfo[type].keyBase;
  if (!used.has(base)) return base;
  let index = 2;
  while (used.has(`${base}${index}`)) index += 1;
  return `${base}${index}`;
}

export function createReportBlock(type: ReportBlockType, taken: Iterable<string>, required = false): ReportTemplateSection {
  return {
    key: nextReportBlockKey(type, taken),
    type,
    label: reportBlockTypeInfo[type].label,
    help: "",
    required,
    parentVisible: type !== "INTERNAL_NOTE",
    config: defaultConfig(type),
  };
}

/**
 * A starting structure per phase. Labels are only block type names; the operator replaces them with the
 * wording the academy settles on. Required flags follow the block's role, not fixed copy.
 */
const exampleStructures: Record<ReportPhase, [ReportBlockType, boolean][]> = {
  BEGINNING: [["CLASS_INTRO", true], ["GOAL_LIST", true], ["TEXT", false], ["INTERNAL_NOTE", false]],
  MIDDLE: [["ATTENDANCE", false], ["METRICS", false], ["GOAL_SCORES", true], ["STRENGTHS", true], ["IMPROVEMENTS", true], ["INTERNAL_NOTE", false]],
  ENDING: [["ATTENDANCE", false], ["METRICS", false], ["GOAL_SCORES", true], ["STRENGTHS", true], ["ACHIEVEMENTS", false], ["TEXT", true], ["INTERNAL_NOTE", false]],
};

export function exampleReportSections(phase: ReportPhase): ReportTemplateSection[] {
  const sections: ReportTemplateSection[] = [];
  for (const [type, required] of exampleStructures[phase]) sections.push(createReportBlock(type, sections.map((section) => section.key), required));
  return sections;
}

export const exampleReportBlockTypes = (phase: ReportPhase) => exampleStructures[phase].map(([type]) => type);

// 숫자를 한자어로 읽은 끝소리(영·일·이·삼…, 십·백·천)에 맞춰 목적격 조사를 붙인다: v2를, v3을, v10을.
const vowelEndingDigits = new Set(["2", "4", "5", "9"]);
export const revisionWithObjectParticle = (revision: number) =>
  `v${revision}${vowelEndingDigits.has(String(revision).slice(-1)) ? "를" : "을"}`;
