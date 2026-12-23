import { sameLessonUnit, type SaveLessonDraft } from "../../entities/lesson/api/lesson-draft-repository";
import { ApiError } from "../../shared/api/api-error";
import { useEffect, useRef, useState, type SetStateAction } from "react";
import type { Lesson, LessonUnit } from "../../entities/models";
import type { LessonDraft, LessonDraftStore } from "../../entities/lesson/drafts";
import { isLessonExercise, lessonBodyMarkdown } from "../../entities/lesson/exercises";
import { getLessonUnits, legacyMarkdownToBlocks } from "../../entities/lesson/lesson-content";

const same = (a: unknown, b: unknown) => JSON.stringify(a) === JSON.stringify(b);
const metadata = (lesson: Lesson) => ({ title: lesson.title, summary: lesson.summary, tags: lesson.tags });
const isDirty = (draft: LessonDraft, baseUnits = getLessonUnits(draft.base)) =>
  !same(draft.units, baseUnits) || !same(draft.lessonDraft, metadata(draft.base));
const mergeIdentity = (draft: LessonUnit, saved: LessonUnit): LessonUnit => ({
  ...draft, id: saved.id,
  resources: draft.resources.map(resource => {
    const attached = saved.resources.find(item => item.id === resource.id || (resource.uploadId && item.uploadId === resource.uploadId));
    return attached ? { ...resource, id: attached.id, sequence: attached.sequence } : resource;
  }),
});

type Options = {
  lesson: Lesson; store: LessonDraftStore;
  onLoadSavedLesson: (lessonId: string) => Promise<Lesson>;
  onSaveDraft: (input: SaveLessonDraft) => Promise<Lesson>;
};
export function useLessonDraft({ lesson, store, onSaveDraft, onLoadSavedLesson }: Options) {
  const [initial] = useState(() => {
    try { return { draft: store.read(lesson.id), error: null as string | null }; }
    catch (cause) { return { draft: null, error: cause instanceof Error ? cause.message : "복구 사본을 읽지 못했습니다." }; }
  });
  const [recoveryBlocked, setRecoveryBlocked] = useState(Boolean(initial.error));
  const [restoring, setRestoring] = useState(false);
  const [loadingSaved, setLoadingSaved] = useState(false);
  const [resetCount, setResetCount] = useState(0);
  const [draft, setDraft] = useState<LessonDraft>(() => {
    const base = initial.draft?.base ?? lesson;
    const units = initial.draft?.units ?? getLessonUnits(lesson);
    const markdownDrafts = initial.draft?.markdownDrafts.map((text, index) =>
      units[index] && legacyMarkdownToBlocks(text, "recovered").some(isLessonExercise) ? lessonBodyMarkdown(units[index]) : text
    ) ?? units.map(lessonBodyMarkdown);
    return { base, units, markdownDrafts, lessonDraft: { ...metadata(base), ...initial.draft?.lessonDraft } };
  });
  const { base, units, markdownDrafts, lessonDraft } = draft;
  const [recoveryError, setRecoveryError] = useState(initial.error);
  const [saveError, setSaveError] = useState<Error | null>(null);
  const [saving, setSaving] = useState(false);
  const inFlight = useRef<Promise<boolean | undefined> | "restore" | null>(null);
  const failed = useRef(new Map<string, string>());
  const alive = useRef(true);
  useEffect(() => { alive.current = true; return () => { alive.current = false; }; }, []);
  const current = useRef(draft);
  // Upload completion and an autosave response can arrive before React renders either edit.
  const replaceDraft = (next: LessonDraft) => {
    current.current = next;
    if (alive.current) setDraft(next);
  };
  const updateField = <K extends "units" | "markdownDrafts" | "lessonDraft">(key: K, update: SetStateAction<LessonDraft[K]>) => {
    const latest = current.current;
    const value = typeof update === "function" ? update(latest[key]) : update;
    replaceDraft({ ...latest, [key]: value });
  };
  const setUnits = (update: SetStateAction<LessonUnit[]>) => updateField("units", update);
  const setMarkdownDrafts = (update: SetStateAction<string[]>) => updateField("markdownDrafts", update);
  const setLessonDraft = (update: SetStateAction<LessonDraft["lessonDraft"]>) => updateField("lessonDraft", update);
  const baseUnits = getLessonUnits(base);
  const dirty = isDirty(draft, baseUnits);
  const snapshot = JSON.stringify({ units, lessonDraft });
  const writeRecovery = (next: LessonDraft) => {
    try {
      store.write(lesson.id, isDirty(next) ? next : null);
      if (alive.current) setRecoveryError(null);
    } catch { if (alive.current) setRecoveryError("브라우저 복구 사본을 저장하지 못했습니다. 서버 저장을 완료할 때까지 이 창을 열어 두세요."); }
  };
  useEffect(() => { if (!recoveryBlocked) writeRecovery(draft); }, [snapshot, markdownDrafts, base, recoveryBlocked]);
  useEffect(() => { setSaveError(null); }, [snapshot]);
  const saveOnce = async (preferredUnitId: string | undefined, automatic: boolean, allPages: boolean) => {
    const submitted = current.current;
    const previousUnits = getLessonUnits(submitted.base);
    if (allPages && !isDirty(submitted, previousUnits)) return true;
    const structureChanged = !same(submitted.units.map(unit => [unit.id, unit.sequence]), previousUnits.map(unit => [unit.id, unit.sequence]));
    const needsChapter = allPages || structureChanged || !same(submitted.lessonDraft, metadata(submitted.base)) || submitted.base.version === undefined;
    const wholeChapter = needsChapter && (!automatic || failed.current.get("chapter") !== JSON.stringify(submitted));
    if (needsChapter && !wholeChapter) return false;
    const eligible = (unit: LessonUnit) => /^\d+$/.test(unit.id ?? "") && (!automatic || failed.current.get(unit.id!) !== JSON.stringify(unit));
    const target = submitted.units.find(unit => eligible(unit) && unit.id === preferredUnitId && !same(unit, previousUnits.find(item => item.id === unit.id)))
      ?? submitted.units.find(unit => eligible(unit) && !same(unit, previousUnits.find(item => item.id === unit.id)));
    if (!wholeChapter && !target) return !automatic;
    setSaving(true); if (!automatic) setSaveError(null);
    try {
      const pendingLesson = { ...submitted.base, ...submitted.lessonDraft, units: submitted.units };
      const saved = await onSaveDraft({ base: submitted.base, lesson: pendingLesson, unitId: wholeChapter ? undefined : target!.id! });
      failed.current.delete(wholeChapter ? "chapter" : target!.id!);
      const savedUnits = getLessonUnits(saved);
      const latest = current.current;
      // Edits made while a conflict is being reconciled still need their original baseline.
      // Leave that baseline intact if the response also changed the same unsent page.
      const metadataConflict = same(submitted.lessonDraft, metadata(submitted.base))
        && !same(latest.lessonDraft, submitted.lessonDraft) && !same(metadata(saved), submitted.lessonDraft) && !same(latest.lessonDraft, metadata(saved));
      if (metadataConflict || latest.units.some(unit => {
        const before = previousUnits.find(item => item.id === unit.id);
        const sent = submitted.units.find(item => item.id === unit.id);
        const after = savedUnits.find(item => item.id === unit.id);
        return before && after && sameLessonUnit(sent, before) && !sameLessonUnit(unit, before) && !sameLessonUnit(after, before) && !sameLessonUnit(unit, after);
      })) throw new ApiError({ kind: "http", status: 409, details: { code: "LESSON_VERSION_CONFLICT" }, message: "저장하는 동안 같은 페이지가 다른 곳에서도 수정되었습니다. 작성 내용을 유지했으니 최신 내용과 비교해 주세요." });
      const merged = latest.units.map(unit => {
        const index = submitted.units.findIndex(item => item.id === unit.id);
        if (index < 0) return unit;
        if (!wholeChapter && unit.id !== target?.id) {
          return same(unit, previousUnits.find(item => item.id === unit.id)) ? savedUnits.find(item => item.id === unit.id) ?? unit : unit;
        }
        const savedUnit = wholeChapter ? savedUnits[index] : savedUnits.find(item => item.id === unit.id);
        if (!savedUnit) return unit;
        return same(unit, submitted.units[index]) ? savedUnit : mergeIdentity(unit, savedUnit);
      });
      const next = { ...latest, base: saved, units: merged,
        lessonDraft: same(latest.lessonDraft, wholeChapter ? submitted.lessonDraft : metadata(submitted.base)) ? metadata(saved) : latest.lessonDraft,
        markdownDrafts: merged.map((unit, index) => same(unit.blocks, latest.units[index]?.blocks) ? latest.markdownDrafts[index] : lessonBodyMarkdown(unit)),
      };
      replaceDraft(next);
      writeRecovery(next);
      return !isDirty(next, savedUnits);
    } catch (cause) {
      failed.current.set(wholeChapter ? "chapter" : target!.id!, JSON.stringify(wholeChapter ? submitted : target));
      if (alive.current) setSaveError(cause instanceof Error ? cause : new Error("연결을 확인한 뒤 다시 저장해 주세요."));
    } finally { if (alive.current) setSaving(false); }
  };
  const save = async (preferredUnitId?: string, automatic = false, allPages = false) => {
    while (inFlight.current) {
      if (automatic || inFlight.current === "restore") return;
      await inFlight.current;
      if (!alive.current) return;
    }
    // Re-read the merged draft after autosave so unchanged pages need no second PUT.
    const pending = saveOnce(preferredUnitId, automatic, allPages);
    inFlight.current = pending;
    try {
      return await pending;
    } finally {
      inFlight.current = null;
    }
  };
  const restorePage = async (unitId: string, confirmDiscard: () => Promise<boolean>) => {
    const saved = getLessonUnits(current.current.base).find(unit => unit.id === unitId);
    if (!saved || inFlight.current) return false;
    inFlight.current = "restore"; setRestoring(true);
    try {
      if (!await confirmDiscard() || !alive.current) return false;
      const before = current.current;
      const restored = structuredClone(saved);
      const next = {...before, units:before.units.map(unit=>unit.id===unitId?restored:unit),
        markdownDrafts:before.units.map((unit,index)=>unit.id===unitId?lessonBodyMarkdown(restored):before.markdownDrafts[index])};
      replaceDraft(next);
      writeRecovery(next);
      setResetCount(value => value + 1);
      return true;
    } finally { inFlight.current=null;if(alive.current)setRestoring(false); }
  };
  const restoreSaved = async (confirmDiscard: () => Promise<boolean>) => {
    if (inFlight.current) return;
    // Reserve the operation before confirmation so an auto-save cannot win the race.
    inFlight.current = "restore"; setRestoring(true);
    try {
      if (!await confirmDiscard() || !alive.current) return;
      setLoadingSaved(true);
      const saved = await onLoadSavedLesson(lesson.id);
      if (!alive.current) return;
      const restoredUnits = getLessonUnits(saved);
      const next: LessonDraft = { base: saved, units: restoredUnits,
        markdownDrafts: restoredUnits.map(lessonBodyMarkdown), lessonDraft: metadata(saved) };
      // Fetch and decode first. If removal fails, keep both the editor and its recovery copy.
      try { store.write(lesson.id, null); }
      catch { throw new Error("브라우저의 미저장 내용을 지우지 못했습니다. 저장 공간 설정을 확인한 뒤 다시 시도해 주세요."); }
      replaceDraft(next);
      failed.current.clear();
      setSaveError(null); setRecoveryError(null); setRecoveryBlocked(false); setResetCount(count => count + 1);
      return saved;
    } catch (cause) {
      if (alive.current) setSaveError(cause instanceof Error ? cause : new Error("저장된 내용을 불러오지 못했습니다. 다시 시도해 주세요."));
    } finally { inFlight.current = null; if (alive.current) { setRestoring(false); setLoadingSaved(false); } }
  };
  const prepareNavigation = async () => {
    if (!await save(undefined, false, true)) return;
    return current.current.base;
  };
  return { restorePage, prepareNavigation, units, setUnits, markdownDrafts, setMarkdownDrafts, lessonDraft, setLessonDraft, base, dirty, snapshot,
    recoveryBlocked, saving, save, saveError, recoveryError, restoring, loadingSaved, restoreSaved, resetCount, recovered: Boolean(initial.draft),
    pageDirty: (unit: LessonUnit) => !same(unit, baseUnits.find(item => item.id === unit.id)) };
}

export function useLessonAutosave(draft: ReturnType<typeof useLessonDraft>, guideBusy: boolean) {
  const { dirty, snapshot, base, saving, saveError, restoring, recoveryBlocked } = draft;
  useEffect(() => {
    if (!dirty || saving || guideBusy || restoring || recoveryBlocked) return;
    const timer = window.setTimeout(() => { void draft.save(undefined, true); }, 1600);
    return () => window.clearTimeout(timer);
  }, [dirty, snapshot, base, saving, guideBusy, saveError, restoring, recoveryBlocked]);
}
