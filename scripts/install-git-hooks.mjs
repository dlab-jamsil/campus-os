#!/usr/bin/env node
// scripts/hooks의 git 훅을 현재 저장소(worktree 공용) 훅 디렉터리에 연결한다. 의존성 없이 동작한다.
//   npm run hooks:install
// core.hooksPath를 따로 쓰고 있으면 그 경로에 설치한다. 기존 훅이 다르면 덮어쓰지 않고 멈춘다.
import { execFileSync } from "node:child_process";
import { chmodSync, existsSync, mkdirSync, readFileSync, writeFileSync } from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";

const repoRoot = fileURLToPath(new URL("..", import.meta.url));
const git = (...args) => execFileSync("git", args, { cwd: repoRoot, encoding: "utf8" }).trim();
const hooksDir = path.resolve(repoRoot, git("rev-parse", "--git-path", "hooks"));
const marker = "# privacy-guard managed hook";
// worktree마다 경로가 다르므로 실행 시점의 저장소 루트에서 훅 본문을 찾는다.
// 훅 본문이 없는 예전 브랜치에서는 커밋을 막지 않고 알리기만 한다.
const shim = `#!/bin/sh
${marker}
hook="$(git rev-parse --show-toplevel)/scripts/hooks/pre-commit"
if [ ! -f "$hook" ]; then
  echo "pre-commit: 이 브랜치에는 scripts/hooks/pre-commit이 없어 privacy-guard를 건너뜁니다." >&2
  exit 0
fi
exec sh "$hook" "$@"
`;

mkdirSync(hooksDir, { recursive: true });
const target = path.join(hooksDir, "pre-commit");
if (existsSync(target)) {
  const current = readFileSync(target, "utf8");
  if (!current.includes(marker) && !process.argv.includes("--force")) {
    console.error(`${target}에 다른 pre-commit 훅이 있습니다. 내용을 확인한 뒤 --force로 다시 실행하거나 기존 훅에서 scripts/hooks/pre-commit을 호출하세요.`);
    process.exit(1);
  }
}
writeFileSync(target, shim);
chmodSync(target, 0o755);
console.log(`pre-commit 훅을 설치했습니다: ${path.relative(repoRoot, target) || target}`);
