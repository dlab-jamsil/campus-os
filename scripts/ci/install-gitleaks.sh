#!/usr/bin/env bash
# privacy-guard CI용 gitleaks를 고정 버전으로 내려받고 SHA-256을 확인한다.
# 지원: Linux x64(GitHub 호스티드), Linux arm64(셀프호스티드 ARM64). 그 밖의 OS·아키텍처는 실패한다.
# 버전을 올릴 때는 릴리스의 gitleaks_<버전>_checksums.txt에서 linux_x64·linux_arm64 값을 그대로 옮긴다.
set -euo pipefail
version="8.30.1"

os="$(uname -s)"
machine="$(uname -m)"
if [ "$os" != "Linux" ]; then
  echo "install-gitleaks: 지원하지 않는 OS입니다: $os (Linux x64·arm64만 지원)" >&2
  exit 1
fi
case "$machine" in
  x86_64 | amd64)
    arch="x64"
    sha256="551f6fc83ea457d62a0d98237cbad105af8d557003051f41f3e7ca7b3f2470eb"
    ;;
  aarch64 | arm64)
    arch="arm64"
    sha256="e4a487ee7ccd7d3a7f7ec08657610aa3606637dab924210b3aee62570fb4b080"
    ;;
  *)
    echo "install-gitleaks: 지원하지 않는 아키텍처입니다: $machine (Linux x64·arm64만 지원)" >&2
    exit 1
    ;;
esac

archive="gitleaks_${version}_linux_${arch}.tar.gz"
dest="${1:-${RUNNER_TEMP:?RUNNER_TEMP 또는 설치 경로 인자가 필요합니다}/gitleaks}"

mkdir -p "$dest"
rm -f "$dest/$archive" "$dest/gitleaks"
curl --fail --silent --show-error --location --retry 3 --output "$dest/$archive" \
  "https://github.com/gitleaks/gitleaks/releases/download/v${version}/${archive}"
echo "${sha256}  $dest/$archive" | sha256sum --check --strict
tar -xzf "$dest/$archive" -C "$dest" gitleaks
"$dest/gitleaks" version
if [ -n "${GITHUB_PATH:-}" ]; then echo "$dest" >> "$GITHUB_PATH"; fi
