// 해시 금칙어 비교. 금칙어 원문은 저장소·로그 어디에도 남기지 않는다.
//
// 목록 형식(한 줄에 한 항목, 빈 줄과 # 주석 무시):
//   <정규화한 금칙어의 sha256 hex 64자리> <정규화한 금칙어의 글자 수(코드 포인트)>
// 정규화는 normalizeForDenylist와 같다: NFKC → 소문자 → 공백·하이픈류 제거.
// "금칙어 n번"은 주석·빈 줄을 뺀 n번째 항목이다.
import { hash } from "node:crypto";

const removable = /[\s\-‐-―−­​-‍﻿]/gu;

export function normalizeForDenylist(text) {
  return text.normalize("NFKC").toLowerCase().replace(removable, "");
}

export function sha256Hex(text) {
  return hash("sha256", text, "hex");
}

export function hashDenylistTerm(term) {
  const normalized = normalizeForDenylist(term);
  const length = [...normalized].length;
  if (length < 2) throw new Error("금칙어는 정규화 후 2글자 이상이어야 합니다.");
  return { hash: sha256Hex(normalized), length };
}

export function formatDenylistEntry({ hash, length }) {
  return `${hash} ${length}`;
}

export class DenylistFormatError extends Error {}

export function parseDenylist(source) {
  const entries = [];
  source.split(/\r?\n/).forEach((raw, lineIndex) => {
    const line = raw.trim();
    if (!line || line.startsWith("#")) return;
    const match = /^([0-9a-fA-F]{64})[\s:,]+(\d{1,3})$/.exec(line);
    // 형식 오류 줄의 내용은 원문일 수 있으므로 출력하지 않는다.
    if (!match) throw new DenylistFormatError(`금칙어 목록 ${lineIndex + 1}번째 줄이 "<sha256 hex> <글자 수>" 형식이 아닙니다.`);
    const length = Number(match[2]);
    if (length < 2) throw new DenylistFormatError(`금칙어 목록 ${lineIndex + 1}번째 줄의 글자 수는 2 이상이어야 합니다.`);
    entries.push({ number: entries.length + 1, hash: match[1].toLowerCase(), length });
  });
  return entries;
}

// 길이별 해시 → 금칙어 번호 목록. 부분 문자열 메모는 해시보다 느려서 두지 않는다.
export function createDenylistMatcher(entries) {
  const byLength = new Map();
  for (const entry of entries) {
    if (!byLength.has(entry.length)) byLength.set(entry.length, new Map());
    const hashes = byLength.get(entry.length);
    if (!hashes.has(entry.hash)) hashes.set(entry.hash, []);
    hashes.get(entry.hash).push(entry.number);
  }
  const lengths = [...byLength.keys()].sort((a, b) => a - b);
  const astral = /[\ud800-\udfff]/;

  // 한 줄 안에서 일치하는 금칙어 번호 집합을 돌려준다. 일치 위치나 원문은 돌려주지 않는다.
  function matchLine(line) {
    const found = new Set();
    if (!lengths.length) return found;
    const normalized = normalizeForDenylist(line);
    // 글자 수는 코드 포인트 기준이다. 서로게이트 쌍이 없는 줄은 문자열 인덱스를 그대로 쓴다.
    const characters = astral.test(normalized) ? [...normalized] : null;
    const total = characters ? characters.length : normalized.length;
    for (const length of lengths) {
      for (let start = 0; start + length <= total; start += 1) {
        const slice = characters ? characters.slice(start, start + length).join("") : normalized.slice(start, start + length);
        const numbers = byLength.get(length).get(sha256Hex(slice));
        if (numbers) numbers.forEach((number) => found.add(number));
      }
    }
    return found;
  }

  // 텍스트 전체에서 { line, numbers } 목록을 돌려준다.
  function matchText(text) {
    const results = [];
    text.split("\n").forEach((line, index) => {
      const numbers = matchLine(line);
      if (numbers.size) results.push({ line: index + 1, numbers: [...numbers].sort((a, b) => a - b) });
    });
    return results;
  }

  return { matchLine, matchText, size: entries.length };
}
