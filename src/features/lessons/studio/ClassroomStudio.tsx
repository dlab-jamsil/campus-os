import { useEffect, useMemo, useState } from "react";
import { ProjectBadge } from "./ProjectBadge";
import { Medal } from "lucide-react";
import type { Lesson } from "../../../entities/models";
import {
  type StudioApi,
  type StudioData,
  type StudioMethod,
  type StudioTab,
  type StudioTemplate,
  type StudioWork as Work,
  type WorkCard,
  studioMethods,
  studioStatus,
} from "../../../entities/lesson/classroom-studio";
import { StudioWork } from "./StudioWork";
import { TemplateDetail } from "./TemplateDetail";
import { ProjectCatalogue } from "./ProjectCatalogue";
import { TemplateEditor } from "./TemplateEditor";
import styles from "./Studio.module.css";

type Destination = { view: StudioTab; work?: string; template?: string; edit?: string };
type Props = {
  api: StudioApi;
  tab: StudioTab;
  workId: string | null;
  templateKey: string | null;
  edit: boolean;
  staff: boolean;
  chapters: Lesson[];
  go: (d: Destination) => void;
  onUnit: (id: string) => void;
};
const headings = {
  projects: "프로젝트",
  mine: "내 작업",
  gallery: "작품 갤러리",
  badges: "배지와 코인",
};
const titleFor = (count: number) =>
  count >= 12
    ? "전설의 코더"
    : count >= 8
      ? "마스터 코더"
      : count >= 5
        ? "프로그래머"
        : count >= 3
          ? "견습 개발자"
          : count >= 1
            ? "꼬마 코더"
            : "새싹 코더";
export default function ClassroomStudio({
  api,
  tab,
  workId,
  templateKey,
  edit,
  staff,
  chapters,
  go,
  onUnit,
}: Props) {
  const [data, setData] = useState<StudioData>();
  const [work, setWork] = useState<Work>();
  const [error, setError] = useState("");
  const [busy, setBusy] = useState(false);
  const [retry, setRetry] = useState(0);
  const [category, setCategory] = useState<StudioMethod | "">("");
  const [review, setReview] = useState(false);
  const units = useMemo(
    () =>
      new Map(
        chapters.flatMap((c) => [
          [c.id, c.title] as const,
          ...(c.units ?? []).flatMap((u) => (u.id ? [[u.id, c.title + " · " + u.title] as const] : [])),
        ]),
      ),
    [chapters],
  );
  useEffect(() => {
    let active = true;
    setData(undefined);
    setError("");
    api
      .load()
      .then((v) => {
        if (active) setData(v);
      })
      .catch((e) => {
        if (active) setError(e.message);
      });
    return () => {
      active = false;
    };
  }, [api, retry]);
  useEffect(() => {
    let active = true;
    setWork(undefined);
    setError("");
    if (workId)
      api
        .work(workId)
        .then((v) => {
          if (active) setWork(v);
        })
        .catch((e) => {
          if (active) setError(e.message);
        });
    return () => {
      active = false;
    };
  }, [api, workId, retry]);
  const refresh = async () => {
    setData(await api.load());
  };
  const act = async (fn: () => Promise<void>) => {
    if (busy) return;
    setBusy(true);
    setError("");
    try {
      await fn();
    } catch (e) {
      setError(e instanceof Error ? e.message : "요청을 처리하지 못했습니다.");
    } finally {
      setBusy(false);
    }
  };
  const panel = (content: React.ReactNode) => (
    <div className={styles.studio}>
      {error && (
        <p role="alert">
          {error} <button onClick={() => setRetry((v) => v + 1)}>다시 불러오기</button>
        </p>
      )}
      {content}
    </div>
  );
  if (!data) return panel(!error && <p role="status">강의실을 불러오는 중…</p>);
  const sorted = [...data.templates].sort(
    (a, b) =>
      (a.definition.order ?? 999) - (b.definition.order ?? 999) ||
      a.definition.title.localeCompare(b.definition.title, "ko"),
  );
  const selected = sorted.find((t) => t.key === templateKey);
  const byKey = (k: string) => data.templates.find((t) => t.key === k);
  const owned = (t: StudioTemplate) =>
    staff ||
    data.unlocked.includes(t.key) ||
    Object.prototype.hasOwnProperty.call(data.purchases, t.key) ||
    t.definition.price === 0;
  const list = (cards: WorkCard[], dest: StudioTab) => (
    <ul className={styles.list}>
      {cards.map((c) => (
        <li key={c.id}>
          <button type="button" onClick={() => go({ view: dest, work: c.id })}>
            {c.id === data.profile.pinned ? "★ " : ""}
            {c.title}
          </button>
          <small>
            {c.author} · {studioMethods[c.method]} ·{" "}
            {dest === "gallery" ? "공개" : studioStatus[c.status]}
          </small>
        </li>
      ))}
    </ul>
  );
  if (workId) {
    if (!work || work.id !== workId) return panel(!error && <p>작품을 불러오는 중…</p>);
    return panel(
      <StudioWork
        key={work.id + tab}
        api={api}
        initial={work}
        template={byKey(work.template)}
        units={units}
        onUnit={onUnit}
        owner={data.mine.some((c) => c.id === work.id)}
        staff={staff}
        gallery={tab === "gallery"}
        pinned={work.id === data.profile.pinned}
        onRefresh={refresh}
        onBack={() => go({ view: tab })}
        onPin={async () => {
          await api.profile({
            ...data.profile,
            pinned: work.id === data.profile.pinned ? null : work.id,
          });
          await refresh();
        }}
        onExample={async (w, copy) => {
          const t = byKey(w.template);
          if (!t || !w.publication) throw new Error("공개된 작품을 확인해 주세요.");
          if (copy)
            await api.template(crypto.randomUUID(), -1, {
              title: w.publication.title ?? w.plan.title,
              price: 0,
              summary: w.publication.desc,
              features: w.publication.features?.map((f) => f.text),
              cats: { [w.method]: {...t.definition.cats[w.method],demo:w.publication.code} },
              badge:t.definition.badge,base:t.definition.base,
              examples: [w.id],
            });
          else {
            if (t.key === "p-free") throw new Error("자유 작품은 새 프로젝트 교재로 만들 수 있습니다.");
            const examples = t.definition.examples ?? [];
            await api.template(t.key, t.version, {
              ...t.definition,
              examples: examples.includes(w.id)
                ? examples.filter((id) => id !== w.id)
                : [...examples, w.id],
            });
          }
          await refresh();
        }}
      />,
    );
  }
  if (edit && staff)
    return panel(
      <TemplateEditor
        key={templateKey ?? "new"}
        initial={selected}
        units={units}
        chapters={new Set(chapters.map((c) => c.id))}
        cancel={() => go({ view: "projects", template: selected?.key })}
        save={async (definition) => {
          const key = selected?.key ?? crypto.randomUUID();
          await api.template(key, selected?.version ?? -1, definition);
          await refresh();
          go({ view: "projects", template: key });
        }}
      />,
    );
  if (templateKey && !selected)
    return panel(
      <>
        <p>프로젝트를 찾을 수 없습니다.</p>
        <button onClick={() => go({ view: "projects" })}>프로젝트 목록</button>
      </>,
    );
  if (selected)
    return panel(
      <TemplateDetail
        key={selected.key}
        selected={selected}
        category={category}
        staff={staff}
        go={go}
        busy={busy}
        owned={owned(selected)}
        balance={data.balance}
        units={units}
        onUnit={onUnit}
        list={list}
        gallery={data.gallery}
        mine={data.mine}
        start={(m) =>
          void act(async () => {
            const next = await api.start(crypto.randomUUID(), selected.key, m);
            await refresh();
            go({ view: "mine", work: next.id });
          })
        }
        purchase={() => void act(async () => setData(await api.purchase(selected.key)))}
      />,
    );
  if (tab === "badges") {
    const done = sorted.filter(
      (t) => t.key !== "p-free" && data.mine.some((w) => w.template === t.key && w.status === "done"),
    );
    return panel(
      <>
        <Medal aria-hidden="true" />
        <h1>{headings.badges}</h1>
        <h2>{titleFor(done.length)}</h2>
        <p>
          획득 {data.earned}코인 · 사용 {data.earned - data.balance}코인 · 잔액 {data.balance}코인
        </p>
        <p>페이지 완료 10코인 · 챕터 완주 30코인</p>
        <h2>프로젝트 배지 {done.length}개</h2>
        <div className={styles.catalogue}>{sorted.filter(t=>t.key!=="p-free").map(t=>{
          const earned=done.some(item=>item.key===t.key);
          const active=data.mine.some(w=>w.template===t.key);
          return <button key={t.key} className={styles.badgeCard} data-earned={earned} aria-pressed={data.profile.avatar===t.key} disabled={busy} onClick={()=>{
            if (!earned) {go({view:"projects",template:t.key});return;}
            void act(async()=>{await api.profile({...data.profile,avatar:data.profile.avatar===t.key?null:t.key});await refresh();});
          }}><ProjectBadge badge={t.definition.badge} size={48}/><strong>{t.definition.title}</strong><span>{earned ? data.profile.avatar===t.key?"대표 배지":"획득 · 대표로 선택":active?"도전 중":owned(t)?"도전 가능":t.definition.price+"코인"}</span></button>;
        })}</div>
        {!done.length && <p>프로젝트를 완성하면 해당 프로젝트의 배지를 받을 수 있어요.</p>}
        {data.completedChapters.length > 0 && (
          <>
            <h2>완주한 챕터</h2>
            <ul>
              {data.completedChapters.map((id) => (
                <li key={id}>{units.get(String(id))}</li>
              ))}
            </ul>
          </>
        )}
      </>,
    );
  }
  if (tab !== "projects") {
    const cards = tab === "gallery" ? data.gallery : staff && review ? data.students : data.mine;
    return panel(
      <>
        <div className={styles.row}>
          <h1>{headings[tab]}</h1>
          {tab === "mine" && staff && (
            <button aria-pressed={review} onClick={() => setReview(!review)}>
              {review ? "내 작업 보기" : "학생 작업 검토"}
            </button>
          )}
        </div>
        {cards.length ? (
          list(cards, tab)
        ) : (
          <p>
            {tab === "gallery"
              ? "아직 공개된 작품이 없습니다."
              : review
                ? "검토할 학생 작품이 없습니다."
                : "아직 시작한 작품이 없습니다."}
          </p>
        )}
        {tab === "mine" && <button onClick={() => go({ view: "projects" })}>프로젝트 고르기</button>}
      </>,
    );
  }
  return panel(
    <ProjectCatalogue
      sorted={sorted}
      staff={staff}
      category={category}
      setCategory={setCategory}
      go={go}
      balance={data.balance}
    />,
  );
}
