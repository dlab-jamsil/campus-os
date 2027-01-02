import { useEffect, useState } from "react";
import type { PythonPracticeRequester } from "../../entities/integration/api/python-practice-repository";
import { asRecord, asString, asNonNegativeInteger } from "../../shared/api/wire-contract";
import styles from "./PythonPracticeConnectPage.module.css";

const path = "/v1/integrations/ai-studio/learners";
type Learner = { id: number; name: string; updated: string };

function roster(data: unknown): Learner[] {
  if (!Array.isArray(data)) throw new Error();
  return data.map(item => {
    const row = asRecord(item);
    return {
      id: asNonNegativeInteger(row.studentId, "studentId"),
      name: asString(row.name, "name"),
      updated: new Date(asString(row.updatedAt, "updatedAt")).toLocaleString("ko-KR"),
    };
  });
}

function work(data: unknown) {
  const snapshot = asRecord(asRecord(data).snapshot);
  const missions = Object.entries(asRecord(snapshot.missions)).map(([id, value]) => {
    const mission = asRecord(value);
    const code = asRecord(mission.code);
    const drafts = [code.assemble, code.tweak, ...Object.values(asRecord(code.grow))];
    return {
      id, step: asNonNegativeInteger(mission.step, "step"), done: mission.done === true,
      error: asRecord(mission.stuck).lastError,
      drafts: drafts.filter((text): text is string => typeof text === "string" && !!text),
    };
  });
  const bridge = asRecord(snapshot.bridge ?? {});
  const completed = Array.isArray(bridge.done) ? bridge.done.filter(id => Number(id) > 0).length : 0;
  // Studio의 저장 키는 화면 차시와 다르다. 2단계의 블록 작업공간 JSON은 표시하지 않는다.
  const lessonOrder = [1, 2, 4, 3, 5, 6, 7, 8, 9, 10, 12, 11, 13, 14, 15];
  const drafts = Object.entries(asRecord(bridge.drafts ?? {})).flatMap(([key, code]) => {
    const [id, step] = key.split("/");
    const lesson = lessonOrder.indexOf(Number(id)) + 1;
    if (!lesson || !["3", "4", "5"].includes(step) || typeof code !== "string" || !code.trim()) return [];
    return [{ key, lesson, step, code }];
  }).sort((a, b) => a.lesson - b.lesson || Number(a.step) - Number(b.step));
  const lab = typeof snapshot.labDraft === "string" ? snapshot.labDraft : "";
  return { completed, drafts, lab, current: asNonNegativeInteger(snapshot.currentMission, "currentMission"), missions };
}

export function StudioLearners({ requester }: { requester: PythonPracticeRequester }) {
  const [rows, setRows] = useState<Learner[]>();
  const [selected, select] = useState<number>();
  const [record, show] = useState<ReturnType<typeof work>>();
  const [failed, fail] = useState(false);
  const [attempt, retry] = useState(0);
  useEffect(() => {
    const controller = new AbortController();
    const { signal } = controller;
    void requester.request(selected === undefined ? path : path + "/" + selected, { signal, cache: "no-store" })
      .then(({ data }) => {
        if (signal.aborted) return;
        if (selected === undefined) setRows(roster(data));
        else show(work(data));
      }).catch(() => { if (!signal.aborted) fail(true); });
    return () => controller.abort();
  }, [requester, selected, attempt]);

  return <section className={styles.message}>
    <h2>학생 학습 기록</h2>
    {rows && <label>학생 선택
      <select className={styles.learner} value={selected ?? ""} onChange={event => {
        show(undefined);
        fail(false);
        select(event.target.value ? Number(event.target.value) : undefined);
      }}>
        <option value="">{rows.length ? "학생을 선택하세요" : "아직 저장된 기록이 없어요"}</option>
        {rows.map(row => <option key={row.id} value={row.id}>{row.name} · {row.updated}</option>)}
      </select>
    </label>}
    {failed ? <button className="ghost-button" type="button" onClick={() => { fail(false); retry(attempt + 1); }}>기록 다시 불러오기</button>
      : (!rows || (selected && !record)) && <p role="status">기록을 불러오고 있어요.</p>}
    {record && <>
      <p role="status">현재 미션 {record.current} · 완료 {record.missions.filter(item => item.done).length}개</p>
      <p>파이썬 첫걸음 · {record.completed}차시 완료</p>
      {record.drafts.map(({ key, lesson, step, code }) => <article key={key}>
        <strong>{lesson}차시 · {step}단계{step === "3" ? " 입력값" : ""}</strong>
        <pre className={styles.draft}>{code}</pre>
      </article>)}
      {record.lab && <article><strong>연습장</strong><pre className={styles.draft}>{record.lab}</pre></article>}
      {record.missions.map(item => <article key={item.id}>
        <strong>미션 {item.id} · {item.done ? "완료" : item.step + "단계"}</strong>
        {typeof item.error === "string" && <p>최근 오류 · {item.error}</p>}
        {item.drafts.map((code, index) => <pre className={styles.draft} key={index}>{code}</pre>)}
      </article>)}
    </>}
  </section>;
}
