#!/usr/bin/env bash
# PR verify 실행 범위를 고른다.
# 이전 성공 head와 현재 head의 PR 고유 변경(CHANGELOG.md 제외) patch-id가 같으면 fast,
# 다르거나 비교할 수 없으면 full을 출력한다. 판정 실패는 모두 full(fail-safe)이다.
#
# 사용: select-verify-scope.sh <base-ref> <current-sha> [previous-sha]
# 출력(stdout): scope=<fast|full>, reason=<...>, previous=<sha> 줄
set -uo pipefail

base_ref="${1:-}"
current_sha="${2:-}"
previous_sha="${3:-}"

emit() {
  echo "scope=$1"
  echo "reason=$2"
  echo "previous=${previous_sha}"
  exit 0
}

if [ -z "$base_ref" ] || [ -z "$current_sha" ]; then
  emit full "missing-arguments"
fi
if [ -z "$previous_sha" ]; then
  emit full "no-previous-success"
fi
if ! git cat-file -e "${previous_sha}^{commit}" 2>/dev/null; then
  emit full "previous-commit-unavailable"
fi
if ! git cat-file -e "${current_sha}^{commit}" 2>/dev/null; then
  emit full "current-commit-unavailable"
fi

# PR 고유 변경의 patch-id. diff가 비어 있으면 "empty"로 표시한다.
own_patch_id() {
  local head="$1" merge_base diff
  merge_base="$(git merge-base "$base_ref" "$head")" || return 1
  diff="$(git diff "$merge_base" "$head" -- . ':(exclude)CHANGELOG.md')" || return 1
  if [ -z "$diff" ]; then
    echo "empty"
    return 0
  fi
  printf '%s\n' "$diff" | git patch-id --stable | awk '{print $1}'
}

if ! previous_id="$(own_patch_id "$previous_sha")" || [ -z "$previous_id" ]; then
  emit full "previous-patch-id-failed"
fi
if ! current_id="$(own_patch_id "$current_sha")" || [ -z "$current_id" ]; then
  emit full "current-patch-id-failed"
fi

if [ "$previous_id" = "$current_id" ]; then
  emit fast "same-patch-id"
fi
emit full "patch-id-changed"
