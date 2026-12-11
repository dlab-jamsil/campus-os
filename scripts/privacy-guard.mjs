#!/usr/bin/env node
// 공개 저장소 개인정보 보호 검사(privacy-guard).
//   node scripts/privacy-guard.mjs                     추적 텍스트 전체 + 금칙어(있으면)
//   node scripts/privacy-guard.mjs --staged            pre-commit: 스테이징된 파일만
//   node scripts/privacy-guard.mjs --changed=A...B     위 검사 + A...B에서 추가·변경된 이미지 경로
//   --denylist=auto|require|skip  금칙어 검사 방식(기본 auto: 목록이 있으면 검사, 없으면 건너뜀을 알림)
//   --skip-reason="..."           --denylist=skip일 때 로그에 남길 이유
// 위반 값·금칙어 원문은 출력하지 않는다. 파일:줄과 종류(또는 "금칙어 n번")만 출력한다.
import { execFileSync } from "node:child_process";
import { existsSync, readFileSync } from "node:fs";
import { homedir } from "node:os";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { createDenylistMatcher, DenylistFormatError, parseDenylist } from "./privacy/denylist.mjs";
import { isDenylistExcludedPath, maskDenylistExceptions } from "./privacy/denylist-exceptions.mjs";
import { findPersonalData, isAllowedImagePath, isImagePath, lineNumberAt } from "./privacy/rules.mjs";

const scriptRoot = fileURLToPath(new URL("..", import.meta.url));
const git = (args, options = {}) => execFileSync("git", args, { cwd: scriptRoot, maxBuffer: 256 * 1024 * 1024, ...options });
const repoRoot = git(["rev-parse", "--show-toplevel"], { encoding: "utf8" }).trim();

const options = { staged: false, changed: null, denylist: "auto", skipReason: "" };
for (const arg of process.argv.slice(2)) {
  if (arg === "--staged") options.staged = true;
  else if (arg.startsWith("--changed=")) options.changed = arg.slice("--changed=".length);
  else if (arg.startsWith("--denylist=")) options.denylist = arg.slice("--denylist=".length);
  else if (arg.startsWith("--skip-reason=")) options.skipReason = arg.slice("--skip-reason=".length);
  else {
    console.error(`알 수 없는 옵션입니다: ${arg}`);
    process.exit(2);
  }
}
if (!["auto", "require", "skip"].includes(options.denylist)) {
  console.error("--denylist는 auto, require, skip 중 하나입니다.");
  process.exit(2);
}

// 생성 파일과 금칙어 목록 파일은 검사 대상에서 뺀다.
const excludedFiles = new Set(["package-lock.json"]);
const rasterImage = /\.(?:png|jpe?g|webp|gif|avif|ico|mov|mp4|webm|woff2?|ttf|otf|pdf|zip)$/i;
const denylistFileName = ".privacy-denylist";

const violations = [];
const inActions = process.env.GITHUB_ACTIONS === "true";
function report(file, line, message) {
  violations.push({ file, line, message });
  const location = line ? `${file}:${line}` : file;
  console.log(`${location} ${message}`);
  if (inActions) console.log(`::error file=${file}${line ? `,line=${line}` : ""},title=privacy-guard::${message}`);
}

function splitZ(output) {
  return output.split("\0").filter(Boolean);
}

function candidateFiles() {
  if (options.staged) return splitZ(git(["diff", "--cached", "--name-only", "-z", "--diff-filter=ACMR"], { encoding: "utf8" }));
  return splitZ(git(["ls-files", "-z"], { encoding: "utf8" }));
}

function readCandidate(file) {
  try {
    return options.staged ? git(["show", `:${file}`]) : readFileSync(path.join(repoRoot, file));
  } catch (error) {
    if (error?.code === "ENOENT" || error?.code === "EISDIR") return null;
    throw error;
  }
}

function isBinary(buffer) {
  return buffer.subarray(0, 8000).includes(0);
}

function loadDenylist() {
  const fromEnv = process.env.PRIVACY_DENYLIST;
  if (fromEnv && fromEnv.trim()) return { source: "환경 변수 PRIVACY_DENYLIST", text: fromEnv };
  const candidates = [];
  if (process.env.PRIVACY_DENYLIST_FILE) candidates.push(process.env.PRIVACY_DENYLIST_FILE);
  candidates.push(path.join(repoRoot, denylistFileName));
  // worktree에서는 기본 checkout 루트의 목록도 찾는다.
  const commonDir = path.resolve(repoRoot, git(["rev-parse", "--git-common-dir"], { encoding: "utf8" }).trim());
  candidates.push(path.join(path.dirname(commonDir), denylistFileName));
  candidates.push(path.join(homedir(), ".config", "campus-privacy", "denylist"));
  for (const file of candidates) {
    if (!existsSync(file)) continue;
    const source = file === process.env.PRIVACY_DENYLIST_FILE ? "PRIVACY_DENYLIST_FILE" : file.startsWith(repoRoot) ? path.relative(repoRoot, file) : file.replace(homedir(), "~");
    return { source, text: readFileSync(file, "utf8") };
  }
  return null;
}

let matcher = null;
if (options.denylist === "skip") {
  const message = `금칙어 검사: 건너뜀${options.skipReason ? ` (${options.skipReason})` : ""}`;
  console.log(message);
  if (inActions) console.log(`::warning title=privacy-guard::${message}`);
} else {
  const loaded = loadDenylist();
  if (!loaded) {
    if (options.denylist === "require") {
      console.error("금칙어 검사: 목록이 없습니다. 저장소 Actions secret(과 Dependabot secret) PRIVACY_DENYLIST를 설정해야 합니다. CONTRIBUTING의 \"개인정보 보호 검사\"를 확인하세요.");
      if (inActions) console.log("::error title=privacy-guard::PRIVACY_DENYLIST secret이 없어 금칙어 검사를 할 수 없습니다.");
      process.exit(1);
    }
    console.log("금칙어 검사: 건너뜀 (PRIVACY_DENYLIST·.privacy-denylist 없음)");
  } else {
    try {
      const entries = parseDenylist(loaded.text);
      if (!entries.length && options.denylist === "require") {
        console.error("금칙어 검사: 목록에 항목이 없습니다.");
        process.exit(1);
      }
      matcher = createDenylistMatcher(entries);
      console.log(`금칙어 검사: ${entries.length}개 항목 (${loaded.source})`);
    } catch (error) {
      if (error instanceof DenylistFormatError) {
        console.error(`금칙어 검사: ${error.message}`);
        process.exit(1);
      }
      throw error;
    }
  }
}

const files = candidateFiles();
if (git(["ls-files", "--", denylistFileName], { encoding: "utf8" }).trim() || files.includes(denylistFileName)) {
  report(denylistFileName, 0, "금칙어 목록 파일은 커밋하면 안 됩니다.");
}

let scanned = 0;
for (const file of files) {
  if (excludedFiles.has(file) || file === denylistFileName || rasterImage.test(file)) continue;
  const buffer = readCandidate(file);
  if (!buffer || isBinary(buffer)) continue;
  scanned += 1;
  const text = buffer.toString("utf8");
  for (const finding of findPersonalData(text)) report(file, lineNumberAt(text, finding.index), finding.kind);
  if (matcher && !isDenylistExcludedPath(file)) {
    for (const { line, numbers } of matcher.matchText(maskDenylistExceptions(file, text))) report(file, line, numbers.map((number) => `금칙어 ${number}번`).join(", "));
  }
}

let imageScope = "건너뜀 (비교 범위 없음)";
if (options.staged || options.changed) {
  const changed = options.staged
    ? files
    : splitZ(git(["diff", "--name-only", "-z", "--diff-filter=ACMR", options.changed, "--"], { encoding: "utf8" }));
  const images = changed.filter(isImagePath);
  for (const image of images) {
    if (!isAllowedImagePath(image)) report(image, 0, "허용되지 않은 경로에 이미지가 추가·변경되었습니다.");
  }
  imageScope = `${images.length}개 확인`;
}

console.log(`텍스트 ${scanned}개 파일, 이미지 경로 ${imageScope}.`);
if (violations.length) {
  console.error(`privacy-guard: 위반 ${violations.length}건. 값은 로그에 출력하지 않습니다. CONTRIBUTING의 "개인정보 보호 검사"를 확인하세요.`);
  process.exit(1);
}
console.log("privacy-guard 통과.");
