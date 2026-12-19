import type { KioskNotice } from "../../entities/dashboard/api/dashboard-repository";
import { LogOut } from "lucide-react";
import { useState } from "react";
import type {
  KioskCandidate,
  KioskGuardianMatch,
} from "../../entities/attendance/api/attendance-repository";
import { KioskCheckinFlow } from "../../features/attendance/KioskCheckinFlow";
import styles from "./KioskPage.module.css";
import { brand } from "../../shared/config/brand";
import { BrandMark } from "../../shared/ui/BrandMark";

type KioskPageProps = {
  notices: KioskNotice[];
  isPending: boolean;
  onRecord: (candidate: KioskCandidate) => Promise<unknown>;
  onExit: () => Promise<void>;
  onLookup: (phoneLastFour: string) => Promise<KioskGuardianMatch[]>;
  onResolveGuardian: (token: string) => Promise<KioskCandidate[]>;
};

export function KioskPage({
  notices,
  isPending,
  onRecord,
  onExit,
  onLookup,
  onResolveGuardian,
}: KioskPageProps) {
  const [isExiting, setIsExiting] = useState(false);
  return (
    <main className={styles.page}>
      <header className={styles.header}>
        <div className={styles.brand}><BrandMark className={styles.logo} /><div><strong>{brand.shortName}</strong><span>로비 출석</span></div></div>
        <button disabled={isExiting || isPending} onClick={async () => { if (!window.confirm("태블릿 모드를 종료하고 로그아웃할까요?")) return; setIsExiting(true); await onExit(); }} type="button"><LogOut size={17} /> {isExiting ? "종료 중" : "태블릿 모드 종료"}</button>
      </header>
      <section className={styles.stage}>
        <KioskCheckinFlow
          notices={notices}
          isPending={isPending}
          onRecord={onRecord}
          onLookup={onLookup}
          onResolveGuardian={onResolveGuardian}
        />
      </section>
    </main>
  );
}
