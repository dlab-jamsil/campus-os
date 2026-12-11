import { expect, test } from "@playwright/test";
import { readFileSync } from "node:fs";
import { buildPositionLine } from "../../src/entities/curriculum/position-line";
import { parseDraft } from "../../src/entities/curriculum/api/curriculum-parser";

const board = parseDraft(JSON.parse(readFileSync(new URL("./fixtures/curriculum-v12.json", import.meta.url), "utf8")));
const line = (placement: Parameters<typeof buildPositionLine>[1]) => buildPositionLine(board, placement)?.stations.map(station => `${station.label}:${station.state}`);

test("학습 위치는 완료·현재·다음과 단일 연결의 이후 과정을 갈래 전까지 잇는다", () => {
  expect(line({ currentNodeId: "pas1", currentStageIndex: null, nextNodeId: null, completedNodeIds: ["intro"] }))
    .toEqual(["공통 입문:done", "Python AI Studio 1:current", "Python AI Studio 2:next", "Python AI Studio 3:later"]);
  expect(buildPositionLine(board, { currentNodeId: "pas2", currentStageIndex: null, nextNodeId: "pas3", completedNodeIds: [] })?.branches).toBe(true);
});

test("단계가 있는 현재 과정은 단계별로 나누고, 갈래 앞에서는 다음 과정을 추측하지 않는다", () => {
  expect(line({ currentNodeId: "intro", currentStageIndex: 2, nextNodeId: null, completedNodeIds: [] }))
    .toEqual(["공통 입문 기본과정:done", "공통 입문 중급과정:done", "공통 입문 심화과정:current"]);
  expect(buildPositionLine(board, { currentNodeId: "intro", currentStageIndex: 2, nextNodeId: null, completedNodeIds: [] })).toMatchObject({ next: null, branches: true, stageName: "심화과정" });
  expect(buildPositionLine(board, { currentNodeId: null, currentStageIndex: null, nextNodeId: null, completedNodeIds: [] })).toBeNull();
});
