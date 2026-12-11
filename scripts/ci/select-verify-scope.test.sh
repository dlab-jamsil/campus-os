#!/usr/bin/env bash
# select-verify-scope.sh를 임시 git 저장소 fixture로 확인한다.
# 사용: bash scripts/ci/select-verify-scope.test.sh
set -euo pipefail

script="$(cd "$(dirname "$0")" && pwd)/select-verify-scope.sh"
work="$(mktemp -d)"
trap 'rm -rf "$work"' EXIT
cd "$work"
git init -q -b main
git config user.email ci@example.invalid
git config user.name ci
git config commit.gpgsign false

printf 'line\n' > app.ts
printf '# 변경 이력\n\n## 미출시\n' > CHANGELOG.md
git add . && git commit -qm base

# PR 브랜치: 코드와 CHANGELOG를 바꾼다.
git checkout -qb pr
printf 'line\npr change\n' > app.ts
printf '# 변경 이력\n\n## 미출시\n\n- pr\n' > CHANGELOG.md
git commit -qam pr
previous="$(git rev-parse HEAD)"

# main이 앞서 나가며 CHANGELOG와 다른 파일을 바꾼다.
git checkout -q main
printf 'other\n' > other.ts
printf '# 변경 이력\n\n## 미출시\n\n- main\n' > CHANGELOG.md
git add . && git commit -qm main-advance

# 재병합: CHANGELOG만 충돌을 해결한다.
git checkout -q pr
git merge -q main -m merge-main >/dev/null 2>&1 || true
printf '# 변경 이력\n\n## 미출시\n\n- pr\n- main\n' > CHANGELOG.md
git add CHANGELOG.md && git commit -qm merge-main --no-edit
remerged="$(git rev-parse HEAD)"

# 코드가 달라진 head.
printf 'line\npr change\nmore\n' > app.ts
git commit -qam code-change
changed="$(git rev-parse HEAD)"

failures=0
check() {
  local label="$1" expected="$2" output
  shift 2
  output="$("$script" "$@")"
  if grep -qx "scope=$expected" <<<"$output"; then
    echo "ok   $label -> $expected"
  else
    echo "FAIL $label: expected $expected" >&2
    echo "$output" >&2
    failures=$((failures + 1))
  fi
}

check "same patch (CHANGELOG-only remerge)" fast main "$remerged" "$previous"
check "different patch (code change)" full main "$changed" "$previous"
check "no previous success" full main "$remerged" ""
check "previous commit unavailable" full main "$remerged" 0123456789abcdef0123456789abcdef01234567

exit "$failures"
