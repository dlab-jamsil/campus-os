import { studentSelectLines } from "./student-select-check.mjs";
import { readFileSync, readdirSync } from "node:fs";
import { resolve } from "node:path";
import { fileURLToPath } from "node:url";

const sourceDir = new URL("../src/", import.meta.url);
const sourcePath = fileURLToPath(sourceDir);
const listCssFiles = (directory) => readdirSync(directory, { withFileTypes: true }).flatMap((entry) => {
  const path = resolve(directory, entry.name);
  return entry.isDirectory() ? listCssFiles(path) : entry.name.endsWith(".css") ? [path] : [];
});
const listTsxFiles = (directory) => readdirSync(directory, { withFileTypes: true }).flatMap((entry) => {
  const path = resolve(directory, entry.name);
  return entry.isDirectory() ? listTsxFiles(path) : entry.name.endsWith(".tsx") ? [path] : [];
});
const cssFiles = listCssFiles(sourcePath);
const tokenPath = fileURLToPath(new URL("../src/styles/tokens.css", import.meta.url));
const css = cssFiles.filter((file) => file !== tokenPath).map((file) => readFileSync(file, "utf8")).join("\n");
const tokens = readFileSync(new URL("../src/styles/tokens.css", import.meta.url), "utf8");
const allCss = cssFiles.map((file) => readFileSync(file, "utf8")).join("\n").replace(/\/\*[\s\S]*?\*\//g, "");
const studentSelects = [];
const tsx = listTsxFiles(sourcePath).map((file) => {
  const text = readFileSync(file, "utf8");
  for (const line of studentSelectLines(file, text)) studentSelects.push(file.slice(sourcePath.length) + ":" + line);
  return text;
}).join("\n");

const count = (pattern, text = css) => [...text.matchAll(pattern)].length;
const shadowCount = [...css.matchAll(/box-shadow\s*:\s*([^;}\n]+)/g)]
  .filter((match) => match[1].trim() !== "none")
  .length;
const budgets = [
  { label: "gradients", value: count(/linear-gradient\s*\(/g), max: 8 },
  { label: "pill radii", value: count(/border-radius:\s*999px/g), max: 27 },
  { label: "heavy font weights", value: count(/font-weight:\s*(?:800|900)\b/g), max: 139 },
  { label: "shadow declarations", value: shadowCount, max: 42 },
];

const violations = budgets.filter((item) => item.value > item.max);
const unlabeledIconButtons = [...tsx.matchAll(/<button(?=[^>]*className="icon-button)(?![^>]*aria-label=)[^>]*>/g)].length;
const emojiButtons = [...tsx.matchAll(/<button[^>]*>[\s\S]{0,120}?[📋📊🔎✏️🗑️➕⚙️🔄][\s\S]{0,120}?<\/button>/g)].length;
const transitionAll = count(/transition\s*:\s*all\b/g, allCss);
if (unlabeledIconButtons > 0) violations.push({ label: "unlabeled icon buttons", value: unlabeledIconButtons, max: 0 });
if (emojiButtons > 0) violations.push({ label: "emoji button icons", value: emojiButtons, max: 0 });
if (transitionAll > 0) violations.push({ label: "transition: all declarations", value: transitionAll, max: 0 });
const coreTokens = [
  "brand", "canvas", "panel", "ink", "muted", "line", "line-strong", "control-border", "surface", "soft",
  "warning", "error-soft", "error", "radius-control", "radius-panel", "focus-ring",
];

for (const token of coreTokens) {
  const tokenPattern = new RegExp(`--${token}\\s*:`, "g");
  const definitionCount = count(tokenPattern, tokens);
  const legacyDefinitionCount = count(tokenPattern, css);
  if (definitionCount !== 1) violations.push({ label: `--${token} token definitions`, value: definitionCount, max: 1 });
  if (legacyDefinitionCount > 0) violations.push({ label: `legacy --${token} definitions`, value: legacyDefinitionCount, max: 0 });
}

const definedVariables = new Set([...allCss.matchAll(/--([a-zA-Z0-9-]+)\s*:/g)].map((match) => match[1]));
const missingVariables = new Set(
  [...allCss.matchAll(/var\(--([a-zA-Z0-9-]+)\s*\)/g)]
    .map((match) => match[1])
    .filter((token) => !definedVariables.has(token)),
);
for (const token of missingVariables) {
  violations.push({ label: `undefined --${token} usage`, value: 1, max: 0 });
}

for (const file of studentSelects) violations.push({ label: file + " 학생은 StudentSearchSelect 또는 검색 가능한 명단으로 선택하세요", value: 1, max: 0 });
if (violations.length > 0) {
  console.error("UI guardrail check failed:\n");
  for (const item of violations) {
    console.error(`- ${item.label}: ${item.value} (allowed ${item.max})`);
  }
  console.error("\nReduce an existing pattern before adding another, or document a deliberate exception in this script.");
  process.exit(1);
}

console.log("UI guardrails passed.");
for (const item of budgets) {
  console.log(`- ${item.label}: ${item.value}/${item.max}`);
}
