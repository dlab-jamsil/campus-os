#!/usr/bin/env node
// 금칙어를 privacy-guard 해시 목록 형식으로 바꾼다. 원문은 저장소·명령 인자·출력에 남기지 않는다.
//
//   node scripts/privacy-denylist-hash.mjs < 금칙어.txt > .privacy-denylist
//   node scripts/privacy-denylist-hash.mjs --append .privacy-denylist   # 한 줄씩 입력, Ctrl-D로 종료
//
// 금칙어 원문 파일은 저장소 밖(예: 암호화된 메모)에 두고, 변환 뒤 필요 없으면 지운다.
// 출력 형식과 정규화 규칙은 scripts/privacy/denylist.mjs 상단 주석을 따른다.
import { appendFileSync, existsSync, readFileSync } from "node:fs";
import { formatDenylistEntry, hashDenylistTerm, parseDenylist } from "./privacy/denylist.mjs";

const args = process.argv.slice(2);
let appendTo = null;
for (let index = 0; index < args.length; index += 1) {
  if (args[index] === "--append" && args[index + 1]) {
    appendTo = args[index + 1];
    index += 1;
  } else {
    console.error("사용법: node scripts/privacy-denylist-hash.mjs [--append <파일>] < 금칙어 목록(한 줄에 하나)");
    console.error("금칙어는 명령 인자가 아니라 표준 입력으로 넣습니다(셸 기록에 남지 않게).");
    process.exit(2);
  }
}

if (process.stdin.isTTY) console.error("금칙어를 한 줄에 하나씩 입력하고 Ctrl-D로 끝냅니다. 입력한 원문은 출력하지 않습니다.");
const input = readFileSync(0, "utf8");

const existing = appendTo && existsSync(appendTo) ? parseDenylist(readFileSync(appendTo, "utf8")) : [];
const seen = new Set(existing.map((entry) => entry.hash));
const lines = [];
let skipped = 0;
input.split(/\r?\n/).forEach((raw, index) => {
  if (!raw.trim() || raw.trim().startsWith("#")) return;
  let entry;
  try {
    entry = hashDenylistTerm(raw);
  } catch (error) {
    console.error(`${index + 1}번째 입력: ${error.message}`);
    process.exitCode = 1;
    return;
  }
  if (seen.has(entry.hash)) {
    skipped += 1;
    return;
  }
  seen.add(entry.hash);
  lines.push(formatDenylistEntry(entry));
});

if (appendTo) {
  if (lines.length) appendFileSync(appendTo, `${lines.join("\n")}\n`, { mode: 0o600 });
  const first = existing.length + 1;
  console.error(`${lines.length}개 항목을 추가했습니다${lines.length ? ` (금칙어 ${first}~${first + lines.length - 1}번)` : ""}. 중복 ${skipped}개는 건너뜀.`);
} else {
  if (lines.length) process.stdout.write(`${lines.join("\n")}\n`);
  console.error(`${lines.length}개 항목을 출력했습니다. 중복 ${skipped}개는 건너뜀.`);
}
