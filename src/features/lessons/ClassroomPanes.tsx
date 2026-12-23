import {
  createContext,
  useContext,
  useRef,
  useState,
  type CSSProperties,
  type ReactNode,
} from "react";
import styles from "./ClassroomPanes.module.css";

export const InitialExercise = createContext<string | undefined>(undefined);
const PaneWidth = createContext({ width: 52, resize: (_width: number) => {} });

export function ClassroomPaneProvider({ children }: { children: ReactNode }) {
  const [width, setWidth] = useState(52);
  return (
    <PaneWidth.Provider
      value={{
        width,
        resize: (value) => setWidth(Math.max(34, Math.min(68, value))),
      }}
    >
      {children}
    </PaneWidth.Provider>
  );
}

export function ClassroomPanes({
  children,
  split,
  activityOnly = false,
  className = "",
}: {
  children: ReactNode;
  split: boolean;
  activityOnly?: boolean;
  className?: string;
}) {
  const { width, resize } = useContext(PaneWidth);
  const root = useRef<HTMLDivElement>(null);
  return (
    <div
      ref={root}
      className={styles.panes + " " + className}
      data-classroom-panes
      data-split={split}
      data-activity-only={activityOnly}
      style={{ "--paper-width": width + "%" } as CSSProperties}
    >
      {children}
      {split && (
        <button
          role="separator"
          aria-orientation="vertical"
          aria-label="교안과 문제 영역 너비 조절"
          aria-valuemin={34}
          aria-valuemax={68}
          aria-valuenow={Math.round(width)}
          type="button"
          className={styles.divider}
          onKeyDown={(e) => {
            if (e.key !== "ArrowLeft" && e.key !== "ArrowRight") return;
            e.preventDefault();
            resize(width + (e.key === "ArrowLeft" ? -3 : 3));
          }}
          onPointerDown={(e) => e.currentTarget.setPointerCapture(e.pointerId)}
          onPointerMove={(e) => {
            const bounds = root.current?.getBoundingClientRect();
            if (bounds && e.currentTarget.hasPointerCapture(e.pointerId))
              resize(((e.clientX - bounds.left) * 100) / bounds.width);
          }}
          onPointerUp={(e) =>
            e.currentTarget.releasePointerCapture(e.pointerId)
          }
        />
      )}
    </div>
  );
}
