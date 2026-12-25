import { OpsAssistant } from "../features/assistant/OpsAssistant";
import type { OpsAssistantAccess } from "../entities/assistant/models";
import type { MessageStatusSummary } from "../entities/messages/notification-models";
import { MessageStatusBadges } from "../features/message-status/MessageStatusBadges";
import { useEffect, useRef, useState, type MouseEvent } from "react";
import { Link, useLocation } from "react-router-dom";
import { KeyRound, LogOut, Menu, Settings, X } from "lucide-react";
import type { PageId, UserRole } from "../entities/models";
import type { AuthenticatedAccount } from "../entities/session/api/auth-mapper";
import { navGroups, navItems, pagePaths, roleConfig } from "./navigation";
import styles from "./CampusNavigation.module.css";
import { brand } from "../shared/config/brand";
import { BrandMark } from "../shared/ui/BrandMark";

type Props = {
  assistant: OpsAssistantAccess | null;
  messageSummary?: MessageStatusSummary | null;
  activePage: PageId;
  availablePages: PageId[];
  role: UserRole;
  session: AuthenticatedAccount;
  onChangeRole?: (role: UserRole) => void;
  onLogout: () => void;
};

export function CampusNavigation({ assistant, messageSummary, activePage, availablePages, role, session, onChangeRole, onLogout }: Props) {
  const { pathname } = useLocation();
  const menuToggle = useRef<HTMLButtonElement>(null);
  const profileToggle = useRef<HTMLButtonElement>(null);
  const [navigationOpen, setNavigationOpen] = useState(false);
  const [profileOpen, setProfileOpen] = useState(false);
  useEffect(() => {
    setNavigationOpen(false);
    setProfileOpen(false);
  }, [pathname]);
  const visibleNavItems = navItems.filter((item) => availablePages.includes(item.id)
    && item.id !== "payments"
    && (role !== "admin" || item.id !== "progress"));
  const onMenuLinkClick = (event: MouseEvent<HTMLAnchorElement>) => {
    if (!navigationOpen || event.metaKey || event.ctrlKey || event.shiftKey || event.altKey) return;
    if (event.currentTarget.pathname === pathname) {
      setNavigationOpen(false);
      menuToggle.current?.focus();
    }
  };

  return (
    <aside
      aria-label="주 메뉴"
      className={styles.sidebar}
      data-navigation-open={navigationOpen}
      onKeyDown={(event) => {
        if (event.key !== "Escape") return;
        if (profileOpen) {
          setProfileOpen(false);
          profileToggle.current?.focus();
        } else if (navigationOpen) {
          setNavigationOpen(false);
          menuToggle.current?.focus();
        }
      }}
    >
      <div className={styles.brand}>
        <BrandMark className={styles.brandLogo} />
        <div>
          <strong>{brand.shortName}</strong>
          {brand.campusName && <span>{brand.campusName}</span>}
        </div>
        <button
          ref={menuToggle}
          aria-label={navigationOpen ? "메뉴 닫기" : "메뉴 열기"}
          aria-expanded={navigationOpen}
          aria-controls="primary-navigation"
          className={styles.mobileMenu}
          onClick={() => setNavigationOpen(!navigationOpen)}
          type="button"
        >
          {navigationOpen ? <X size={21} /> : <Menu size={21} />}
        </button>
      </div>

      {onChangeRole && <div className={styles.roleSwitcher} aria-label="개발용 역할 미리보기">
        {(Object.keys(roleConfig) as UserRole[]).map((roleKey) => (
          <button className={role === roleKey ? styles.active : ""} key={roleKey} onClick={() => { setProfileOpen(false); onChangeRole(roleKey); }} type="button">
            {roleConfig[roleKey].label}
          </button>
        ))}
      </div>}

      <nav className={styles.navList} id="primary-navigation" aria-label="페이지 탐색">
        {assistant?.status.data?.enabled && <OpsAssistant access={assistant} />}
        {navGroups.map((group) => {
          const groupItems = visibleNavItems.filter((item) => group.pages.includes(item.id));
          if (groupItems.length === 0) return null;
          return (
            <div className={styles.navGroup} key={group.label}>
              <span className={styles.navGroupLabel}>{group.label}</span>
              {groupItems.map((item) => {
                const Icon = item.icon;
                const navLabel = role === "student" && item.id === "dashboard" ? "홈" : item.label;
                return (
                  <Link aria-current={(activePage === item.id || (activePage === "contests" && item.id === "certifications")) ? "page" : undefined} key={item.id} onClick={onMenuLinkClick} to={pagePaths[item.id]}>
                    <Icon aria-hidden="true" size={18} /> {navLabel}{item.id === "messages" && <MessageStatusBadges summary={messageSummary ?? null} compact />}
                  </Link>
                );
              })}
            </div>
          );
        })}
      </nav>

      {role === "admin" && (
        <Link aria-current={activePage === "settings" ? "page" : undefined} className={styles.settingsButton} onClick={onMenuLinkClick} to={pagePaths.settings}>
          <Settings aria-hidden="true" size={18} /> 설정
        </Link>
      )}
      <div className={styles.sidebarProfile}>
        <button ref={profileToggle} aria-expanded={profileOpen} className={styles.sidebarProfileButton} onClick={() => setProfileOpen((open) => !open)} type="button">
          <span className={styles.sidebarProfileAvatar}>{session.displayName.slice(0, 1)}</span>
          <span className={styles.sidebarProfileCopy}><strong>{session.displayName}</strong><em>{session.roleLabel}</em></span>
          <span aria-hidden="true" className={styles.sidebarProfileMore}>···</span>
        </button>
        {profileOpen && (
          <div className={styles.sidebarProfileMenu}>
            <div><strong>{session.displayName}</strong><span>{session.roleLabel} 계정</span></div>
            <Link to="/change-password"><KeyRound size={16} /> 비밀번호 변경</Link>
            <button onClick={onLogout} type="button"><LogOut size={16} /> 로그아웃</button>
          </div>
        )}
      </div>
    </aside>
  );
}
