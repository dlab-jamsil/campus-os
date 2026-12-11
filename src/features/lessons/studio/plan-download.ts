import { strToU8, zipSync } from "fflate";
import type { WorkPlan } from "../../../entities/lesson/classroom-studio";

export const planFields = {
  desc: "프로젝트 설명",
  similar: "비슷한 작품",
  unique: "나만의 기능",
  reason: "만들게 된 이유",
  target: "사용 대상",
  needs: "필요한 데이터",
} as const;
export function downloadPlan(plan: WorkPlan, format: "ai" | "doc" | "png" | "code", lessons: string[]) {
  const name = plan.title.replace(/[<>:"/\\|?*\p{Cc}]/gu, "_").slice(0, 80) || "기획서";
  const image = plan.sketch
    ? Uint8Array.from(atob(plan.sketch.split(",")[1]), (character) => character.charCodeAt(0))
    : undefined;
  const text = [
    "# " + plan.title,
    ...Object.entries(planFields).map(
      ([key, label]) => "## " + label + "\n" + (plan[key as keyof typeof planFields] || ""),
    ),
    "## 기능\n" +
      plan.features
        .map((f, i) => "- [" + (f.done ? "x" : " ") + "] " + (i + 1) + ". " + f.text)
        .join("\n"),
    "## 연결된 강의\n" + lessons.join("\n"),
  ].join("\n\n");
  let file: Blob, suffix: string;
  if (format === "png" && image) {
    file = new Blob([image], { type: "image/png" });
    suffix = ".png";
  } else if (format === "code") {
    file = new Blob([plan.code], { type: "text/plain;charset=utf-8" });
    suffix = ".py";
  } else if (format === "ai") {
    const files: Record<string, Uint8Array> = {
      "plan.md": strToU8(text + "\n\n이 기획을 바탕으로 단계별 구현을 도와주세요."),
      "main.py": strToU8(plan.code),
    };
    if (image) files["sketch.png"] = image;
    file = new Blob([Uint8Array.from(zipSync(files))], { type: "application/zip" });
    suffix = "_AI.zip";
  } else {
    file = new Blob([text + (plan.sketch ? "\n\n![화면 스케치](" + plan.sketch + ")" : "")], {
      type: "text/markdown;charset=utf-8",
    });
    suffix = "_기획서.md";
  }
  const url = URL.createObjectURL(file);
  const link = document.createElement("a");
  link.href = url;
  link.download = name + suffix;
  link.click();
  setTimeout(() => URL.revokeObjectURL(url), 1000);
}
