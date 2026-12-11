import assert from "node:assert/strict";
import { readdir, readFile } from "node:fs/promises";
import path from "node:path";
import { fileURLToPath } from "node:url";

const root = fileURLToPath(new URL("../src", import.meta.url));

async function sourceFiles(directory) {
  const entries = await readdir(directory, { withFileTypes: true });
  const files = await Promise.all(entries.map(async (entry) => {
    const target = path.join(directory, entry.name);
    if (entry.isDirectory()) return sourceFiles(target);
    return /\.(?:ts|tsx)$/.test(entry.name) ? [target] : [];
  }));
  return files.flat();
}

for (const file of await sourceFiles(root)) {
  const source = await readFile(file, "utf8");
  const relative = path.relative(root, file);

  assert.doesNotMatch(
    source,
    /010-(?!000\d|\*{4})\d{4}-\d{4}/,
    `${relative} contains a non-sample phone number literal.`,
  );

  for (const match of source.matchAll(/student:\s*"([^"]+)"/g)) {
    assert.match(
      match[1],
      /^(?:샘플학생|상담샘플)/,
      `${relative} contains a student fixture that is not explicitly marked as sample data.`,
    );
  }
}

const accounts = await readFile(path.join(root, "entities/session/accounts.ts"), "utf8");
assert.match(accounts, /loginId: "sample-student"/, "The demo student account must use a non-identifying login ID.");

// 저장소 전체의 전화번호·이메일·주민등록번호·금칙어·이미지 경로는 scripts/privacy-guard.mjs가 검사한다.

console.log("Privacy guardrails passed.");
