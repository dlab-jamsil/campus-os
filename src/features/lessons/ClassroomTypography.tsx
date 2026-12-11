import { useEffect, useRef, useState } from "react";
import { Type } from "lucide-react";
import { Modal } from "../../shared/ui/Modal";
import type { ClassroomFonts, StudioApi } from "../../entities/lesson/classroom-studio";
import styles from "./ClassroomTypography.module.css";

export function ClassroomTypography({ api, editable, request }: { api: StudioApi; editable: boolean; request?: number }) {
  const [settings, setSettings] = useState<ClassroomFonts>(),
    [open, setOpen] = useState(false),
    [error, setError] = useState(""),
    [busy, setBusy] = useState(false);
  const anchor = useRef<HTMLSpanElement>(null);
  useEffect(() => {
    let active = true;
    setSettings(undefined);
    api
      .fonts()
      .then((s) => {
        if (active) setSettings(s);
      })
      .catch(() => {});
    return () => {
      active = false;
    };
  }, [api]);
  useEffect(() => {
    let active = true;
    let loaded: FontFace | undefined;
    const surface = anchor.current?.closest("[data-classroom-frame]") as HTMLElement | null;
    if (settings?.active && surface) {
      const id = settings.active;
      void api
        .fontFile(id)
        .then(async (blob) => {
          const face = new FontFace("classroom-" + id, await blob.arrayBuffer());
          await face.load();
          if (!active) return;
          document.fonts.add(face);
          loaded = face;
          surface.style.setProperty("--font-lesson", '"' + face.family + '", sans-serif');
        })
        .catch(() => {
          if (active) setError("등록한 글꼴을 읽지 못했습니다.");
        });
    }
    return () => {
      active = false;
      surface?.style.removeProperty("--font-lesson");
      if (loaded) document.fonts.delete(loaded);
    };
  }, [api, settings?.active]);
  const write = async (run: () => Promise<ClassroomFonts>) => {
    setBusy(true);
    setError("");
    try {
      setSettings(await run());
    } catch (e) {
      setError(e instanceof Error ? e.message : "글꼴을 저장하지 못했습니다.");
    } finally {
      setBusy(false);
    }
  };
  const upload = async (file: File) => {
    if (!settings) return;
    if (file.size > 2 * 1024 * 1024) {
      setError("2MiB 이하의 글꼴 파일을 선택해 주세요.");
      return;
    }
    await write(async () => {
      const bytes = await file.arrayBuffer();
      await new FontFace("classroom-upload-check", bytes).load();
      const data = await new Promise<string>((resolve, reject) => {
        const reader = new FileReader();
        reader.onload = () => resolve(String(reader.result).split(",")[1]);
        reader.onerror = reject;
        reader.readAsDataURL(file);
      });
      return api.uploadFont(settings.version, file.name.replace(/\.[^.]+$/, ""), data);
    });
  };
  const previousRequest = useRef(request);
  useEffect(() => {
    if (request === previousRequest.current) return;
    previousRequest.current = request;
    if (editable) { setOpen(true); void write(api.fonts); }
  }, [request, editable, api]);
  return (
    <>
      <span ref={anchor} hidden />
      {editable && (
        <button
          type="button"
          onClick={() => {
            setOpen(true);
            void write(api.fonts);
          }}
        >
          <Type size={18} />
          <span>글꼴</span>
        </button>
      )}
      {open && (
        <Modal title="교안 글꼴" onClose={() => setOpen(false)}>
          <div className={styles.controls}>
            {error && <p role="alert">{error}</p>}
            {settings && (
              <>
                <label>
                  본문 글꼴
                  <select
                    disabled={busy}
                    value={settings.active ?? ""}
                    onChange={(e) =>
                      void write(() => api.selectFont(settings.version, e.target.value || null))
                    }
                  >
                    <option value="">Campus 기본 글꼴</option>
                    {settings.fonts.map((f) => (
                      <option value={f.id} key={f.id}>
                        {f.name}
                      </option>
                    ))}
                  </select>
                </label>
                <label className={styles.upload}>
                  글꼴 파일 추가 (최대 2MiB)
                  <input
                    type="file"
                    accept=".ttf,.otf,.woff,.woff2"
                    disabled={busy || settings.fonts.length >= 8}
                    onChange={(e) => {
                      const f = e.target.files?.[0];
                      if (f) void upload(f);
                      e.target.value = "";
                    }}
                  />
                </label>
                {settings.fonts.map((f) => (
                  <button
                    className="ghost-button"
                    disabled={busy}
                    type="button"
                    key={f.id}
                    onClick={() => void write(() => api.removeFont(settings.version, f.id))}
                  >
                    {f.name} 삭제
                  </button>
                ))}
              </>
            )}
          </div>
        </Modal>
      )}
    </>
  );
}
