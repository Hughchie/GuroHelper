import React, { useEffect, useRef, useState } from 'react';
import { Link, NavLink, useLocation } from 'react-router-dom';
import { useLiveQuery } from 'dexie-react-hooks';
import {
  Camera,
  ChevronLeft,
  ChevronRight,
  ClipboardList,
  Download,
  FileCheck2,
  Home,
  LineChart,
  Menu,
  Moon,
  Settings,
  Sun,
  Users,
  WifiOff,
  X,
} from 'lucide-react';
import { db } from '../db/database';
import { updateSettings } from '../db/repositories';
import { NON_AFFILIATION_DISCLAIMER } from '../content/legal';
import type { Quarter } from '../types/models';

interface NavItem {
  to: string;
  label: string;
  icon: React.ComponentType<{ className?: string }>;
}

interface NavGroup {
  header: string;
  items: NavItem[];
}

const NAV_GROUPS: NavGroup[] = [
  {
    header: 'OVERVIEW',
    items: [
      { to: '/', label: 'Home', icon: Home },
      { to: '/classes', label: 'My Classes', icon: Users },
    ],
  },
  {
    header: 'TEACHING & SCAN',
    items: [
      { to: '/answer-keys', label: 'Answer Keys', icon: FileCheck2 },
      { to: '/smart-scan', label: 'Smart Scan', icon: Camera },
      // Hidden from navigation for the teacher demo; route & code remain intact at /curriculum
    ],
  },
  {
    header: 'RECORDS',
    items: [
      { to: '/class-record', label: 'Class Record', icon: ClipboardList },
      { to: '/insights', label: 'Student Insights', icon: LineChart },
    ],
  },
  {
    header: 'CONFIGURE',
    items: [{ to: '/settings', label: 'Grading & Settings', icon: Settings }],
  },
];

const ROUTE_TITLES: Record<string, string> = {
  '/': 'Home Overview',
  '/classes': 'My Classes',
  '/answer-keys': 'Answer Keys',
  '/smart-scan': 'Smart Scan',
  '/curriculum': 'Curriculum & Lessons',
  '/class-record': 'Class Record',
  '/insights': 'Student Insights',
  '/settings': 'Grading & Settings',
};

const QUARTERS: Quarter[] = [1, 2, 3];

function BrandLogo({
  sizeClass = 'h-9 w-9',
  textSizeClass = 'text-sm',
  logoFailed,
  onLogoError,
}: {
  sizeClass?: string;
  textSizeClass?: string;
  logoFailed: boolean;
  onLogoError: () => void;
}) {
  if (logoFailed) {
    return (
      <span
        className={`flex ${sizeClass} shrink-0 items-center justify-center rounded-xl bg-[#F59E0B] ${textSizeClass} font-extrabold text-[#0F2B5B] shadow-xs`}
      >
        GH
      </span>
    );
  }

  return (
    <img
      src="/pwa-192x192.png"
      alt="GuroHelper Logo"
      onError={onLogoError}
      className={`${sizeClass} shrink-0 rounded-xl object-cover shadow-sm ring-1 ring-white/20`}
    />
  );
}

interface BeforeInstallPromptEvent extends Event {
  prompt: () => Promise<void>;
  userChoice: Promise<{ outcome: 'accepted' | 'dismissed'; platform: string }>;
}

export function Layout({ children }: { children: React.ReactNode }) {
  const [collapsed, setCollapsed] = useState(false);
  const [mobileOpen, setMobileOpen] = useState(false);
  const [logoFailed, setLogoFailed] = useState(false);
  const [clickedPath, setClickedPath] = useState<string | null>(null);
  const [isOnline, setIsOnline] = useState(() =>
    typeof navigator !== 'undefined' ? navigator.onLine : true
  );
  const [deferredInstallPrompt, setDeferredInstallPrompt] =
    useState<BeforeInstallPromptEvent | null>(null);
  const location = useLocation();
  const touchStartRef = useRef<{ x: number; y: number } | null>(null);
  const clickTimerRef = useRef<number | null>(null);

  const settings = useLiveQuery(() => db.appSettings.get('singleton'), []);
  const classes = useLiveQuery(
    () => db.classes.filter((c) => c.deletedAt === null).toArray(),
    []
  );

  const isDark = (settings?.theme ?? 'dark') === 'dark';
  const activeQuarter: Quarter = settings?.activeQuarter ?? 1;
  const activeClassId = settings?.activeClassId ?? '';
  const sortedClasses = [...(classes ?? [])].sort((a, b) =>
    a.name.localeCompare(b.name)
  );
  const activeClass = sortedClasses.find((c) => c.id === activeClassId) ?? null;
  const currentPageTitle = ROUTE_TITLES[location.pathname] ?? 'GuroHelper';

  // Close mobile drawer on route change
  useEffect(() => {
    setMobileOpen(false);
  }, [location.pathname]);

  // Clear nav click pulse timer on unmount
  useEffect(() => {
    return () => {
      if (clickTimerRef.current !== null) {
        window.clearTimeout(clickTimerRef.current);
      }
    };
  }, []);

  // Close mobile drawer on Escape key
  useEffect(() => {
    if (!mobileOpen) return;
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') setMobileOpen(false);
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [mobileOpen]);

  // Track online/offline status & PWA beforeinstallprompt
  useEffect(() => {
    const handleOnline = () => setIsOnline(true);
    const handleOffline = () => setIsOnline(false);
    const handleBeforeInstallPrompt = (e: Event) => {
      e.preventDefault();
      setDeferredInstallPrompt(e as BeforeInstallPromptEvent);
    };
    const handleAppInstalled = () => {
      setDeferredInstallPrompt(null);
    };

    window.addEventListener('online', handleOnline);
    window.addEventListener('offline', handleOffline);
    window.addEventListener('beforeinstallprompt', handleBeforeInstallPrompt);
    window.addEventListener('appinstalled', handleAppInstalled);
    return () => {
      window.removeEventListener('online', handleOnline);
      window.removeEventListener('offline', handleOffline);
      window.removeEventListener('beforeinstallprompt', handleBeforeInstallPrompt);
      window.removeEventListener('appinstalled', handleAppInstalled);
    };
  }, []);

  const handleInstallApp = async () => {
    if (!deferredInstallPrompt) return;
    await deferredInstallPrompt.prompt();
    const { outcome } = await deferredInstallPrompt.userChoice;
    if (outcome === 'accepted') {
      setDeferredInstallPrompt(null);
    }
  };

  // Touch swipe-right from left edge (< 28px) on mobile to open drawer
  useEffect(() => {
    const handleTouchStart = (e: TouchEvent) => {
      if (window.innerWidth >= 768) return;
      const touch = e.touches[0];
      if (!touch) return;
      if (!mobileOpen && touch.clientX < 28) {
        touchStartRef.current = { x: touch.clientX, y: touch.clientY };
      } else if (mobileOpen) {
        touchStartRef.current = { x: touch.clientX, y: touch.clientY };
      } else {
        touchStartRef.current = null;
      }
    };

    const handleTouchEnd = (e: TouchEvent) => {
      const start = touchStartRef.current;
      touchStartRef.current = null;
      if (!start || window.innerWidth >= 768) return;
      const touch = e.changedTouches[0];
      if (!touch) return;
      const dx = touch.clientX - start.x;
      const dy = touch.clientY - start.y;
      if (Math.abs(dx) < 50 || Math.abs(dx) <= Math.abs(dy)) return;
      if (!mobileOpen && start.x < 28 && dx > 50) {
        setMobileOpen(true);
      } else if (mobileOpen && dx < -50) {
        setMobileOpen(false);
      }
    };

    window.addEventListener('touchstart', handleTouchStart, { passive: true });
    window.addEventListener('touchend', handleTouchEnd, { passive: true });
    return () => {
      window.removeEventListener('touchstart', handleTouchStart);
      window.removeEventListener('touchend', handleTouchEnd);
    };
  }, [mobileOpen]);

  const handleClassChange = async (nextClassId: string) => {
    await updateSettings({ activeClassId: nextClassId || null });
  };

  const handleQuarterChange = async (quarter: Quarter) => {
    await updateSettings({ activeQuarter: quarter });
  };

  const handleThemeToggle = async () => {
    await updateSettings({ theme: isDark ? 'light' : 'dark' });
  };

  const handleNavClick = (path: string) => {
    setClickedPath(path);
    if (clickTimerRef.current !== null) {
      window.clearTimeout(clickTimerRef.current);
    }
    clickTimerRef.current = window.setTimeout(() => {
      setClickedPath(null);
    }, 260);
  };

  const renderSidebarContent = (isCollapsed: boolean, isMobileDrawer: boolean) => (
    <div className="flex h-full flex-col bg-[#0F2B5B] text-white transition-colors duration-200 dark:border-r dark:border-white/[0.06] dark:bg-gradient-to-b dark:from-[#0E0E12] dark:to-[#09090B] dark:shadow-[1px_0_18px_rgba(0,0,0,0.45)]">
      {/* Brand Header */}
      <div
        className={`flex items-center border-b border-white/10 px-4 py-4 dark:border-white/[0.06] ${
          isCollapsed ? 'justify-center' : 'justify-between'
        }`}
      >
        <Link
          to="/"
          className="flex items-center gap-2.5 overflow-hidden focus:outline-none"
          title="GuroHelper Home"
        >
          <BrandLogo
            sizeClass="h-9 w-9"
            logoFailed={logoFailed}
            onLogoError={() => setLogoFailed(true)}
          />
          {!isCollapsed && (
            <div className="min-w-0">
              <div className="truncate text-base font-bold tracking-tight text-white">
                GuroHelper
              </div>
              <div className="truncate text-[11px] font-medium text-blue-200 dark:text-[#A1A1AA]">
                Teacher Companion
              </div>
            </div>
          )}
        </Link>

        {isMobileDrawer ? (
          <button
            type="button"
            onClick={() => setMobileOpen(false)}
            aria-label="Close navigation menu"
            className="inline-flex h-11 w-11 items-center justify-center rounded-xl text-blue-100 transition-colors hover:bg-white/10 hover:text-white active:scale-95"
          >
            <X className="h-5 w-5" aria-hidden="true" />
          </button>
        ) : (
          !isCollapsed && (
            <button
              type="button"
              onClick={() => setCollapsed(true)}
              aria-label="Collapse sidebar"
              title="Collapse sidebar"
              className="hidden h-9 w-9 items-center justify-center rounded-lg text-blue-200 transition-colors hover:bg-white/10 hover:text-white active:scale-95 md:inline-flex"
            >
              <ChevronLeft className="h-4 w-4" aria-hidden="true" />
            </button>
          )
        )}
      </div>

      {/* Expand button when collapsed on desktop */}
      {isCollapsed && !isMobileDrawer && (
        <div className="flex justify-center border-b border-white/10 py-2">
          <button
            type="button"
            onClick={() => setCollapsed(false)}
            aria-label="Expand sidebar"
            title="Expand sidebar"
            className="inline-flex h-10 w-10 items-center justify-center rounded-lg text-blue-200 transition-colors hover:bg-white/10 hover:text-white active:scale-95"
          >
            <ChevronRight className="h-4 w-4" aria-hidden="true" />
          </button>
        </div>
      )}

      {/* Pinned Active Class & Quarter Switcher */}
      <div className="border-b border-white/10 px-3 py-3 dark:border-white/[0.06]">
        {isCollapsed && !isMobileDrawer ? (
          <button
            type="button"
            onClick={() => setCollapsed(false)}
            title={
              activeClass
                ? `${activeClass.name} — T${activeQuarter}`
                : `Active Term: T${activeQuarter}`
            }
            className="mx-auto flex h-11 w-11 flex-col items-center justify-center rounded-xl bg-white/10 text-xs font-bold text-[#F59E0B] transition-colors hover:bg-white/15 active:scale-95"
          >
            <span>T{activeQuarter}</span>
          </button>
        ) : (
          <div className="space-y-2.5 rounded-xl bg-white/8 p-3 dark:border dark:border-white/[0.06] dark:bg-white/[0.03]">
            <div>
              <label
                htmlFor={
                  isMobileDrawer
                    ? 'mobile-active-class-select'
                    : 'desktop-active-class-select'
                }
                className="block text-[10px] font-semibold tracking-wider text-blue-200 uppercase dark:text-[#A1A1AA]"
              >
                Active Class
              </label>
              <select
                id={
                  isMobileDrawer
                    ? 'mobile-active-class-select'
                    : 'desktop-active-class-select'
                }
                value={activeClass ? activeClass.id : ''}
                onChange={(e) => handleClassChange(e.target.value)}
                className="sidebar-select mt-1 min-h-[38px] w-full rounded-lg border border-white/15 bg-[#0A1F44] px-2.5 py-1.5 text-xs font-medium text-white focus:border-[#F59E0B] focus:outline-none dark:border-white/[0.09] dark:bg-[#111114] dark:text-[#F4F4F5] dark:focus:border-[#38BDF8]/60"
              >
                {sortedClasses.length === 0 ? (
                  <option value="">No classes yet</option>
                ) : (
                  <>
                    {!activeClass && <option value="">Select a class...</option>}
                    {sortedClasses.map((cls) => (
                      <option key={cls.id} value={cls.id}>
                        G{cls.gradeLevel} {cls.section} — {cls.subject}
                      </option>
                    ))}
                  </>
                )}
              </select>
            </div>

            <div>
              <span className="block text-[10px] font-semibold tracking-wider text-blue-200 uppercase dark:text-[#A1A1AA]">
                Term
              </span>
              <div className="mt-1 grid grid-cols-3 gap-1">
                {QUARTERS.map((q) => {
                  const isActive = activeQuarter === q;
                  return (
                    <button
                      key={q}
                      type="button"
                      onClick={() => handleQuarterChange(q)}
                      aria-pressed={isActive}
                      className={`min-h-[34px] rounded-lg text-xs font-bold transition-all active:scale-95 ${
                        isActive
                          ? 'bg-[#F59E0B] text-[#0F2B5B] shadow-xs'
                          : 'bg-white/10 text-blue-100 hover:bg-white/20 hover:text-white dark:bg-white/[0.05] dark:text-zinc-300 dark:hover:bg-white/[0.1]'
                      }`}
                    >
                      T{q}
                    </button>
                  );
                })}
              </div>
            </div>
          </div>
        )}
      </div>

      {/* Navigation Groups */}
      <nav
        aria-label="Primary Navigation"
        className="sidebar-scroll flex-1 space-y-5 overflow-y-auto px-2 py-4"
      >
        {NAV_GROUPS.map((group) => (
          <div key={group.header}>
            {!isCollapsed && (
              <div className="mb-1.5 px-3 text-[10px] font-semibold tracking-wider text-blue-200/70 uppercase dark:text-zinc-500">
                {group.header}
              </div>
            )}
            <ul className="space-y-1">
              {group.items.map((item) => {
                const Icon = item.icon;
                const isJustClicked = clickedPath === item.to;
                return (
                  <li key={item.to}>
                    <NavLink
                      to={item.to}
                      end={item.to === '/'}
                      onClick={() => handleNavClick(item.to)}
                      title={isCollapsed ? item.label : undefined}
                      className={({ isActive }) =>
                        `relative flex min-h-[44px] items-center gap-3 rounded-xl px-3 py-2 text-sm font-medium transition-all duration-150 active:scale-[0.97] ${
                          isCollapsed
                            ? 'justify-center px-0'
                            : 'hover:translate-x-0.5'
                        } ${
                          isJustClicked
                            ? 'animate-nav-pop bg-white/20 text-white'
                            : isActive
                              ? 'bg-white/12 font-semibold text-white dark:bg-white/[0.08]'
                              : 'text-blue-100 hover:bg-white/8 hover:text-white dark:text-zinc-300 dark:hover:bg-white/[0.05]'
                        }`
                      }
                    >
                      {({ isActive }) => (
                        <>
                          {isActive && (
                            <span
                              aria-hidden="true"
                              className="animate-active-bar absolute top-1.5 bottom-1.5 left-0 w-1 rounded-r-full bg-[#F59E0B]"
                            />
                          )}
                          <Icon
                            className={`h-5 w-5 shrink-0 transition-transform duration-150 ${
                              isActive
                                ? 'text-[#F59E0B]'
                                : 'text-blue-200 dark:text-[#A1A1AA]'
                            } ${isJustClicked ? 'scale-110' : ''}`}
                          />
                          {!isCollapsed && (
                            <span className="truncate">{item.label}</span>
                          )}
                        </>
                      )}
                    </NavLink>
                  </li>
                );
              })}
            </ul>
          </div>
        ))}
      </nav>

      {/* Mobile Drawer Install App Action */}
      {isMobileDrawer && deferredInstallPrompt && (
        <div className="border-t border-white/10 px-3 py-2.5 dark:border-white/[0.06]">
          <button
            type="button"
            onClick={handleInstallApp}
            className="flex min-h-[42px] w-full items-center justify-center gap-2 rounded-xl bg-[#F59E0B] px-3 py-2 text-xs font-bold text-[#0F2B5B] shadow-xs transition-transform hover:bg-amber-400 active:scale-[0.98]"
          >
            <Download className="h-4 w-4" aria-hidden="true" />
            <span>Install App</span>
          </button>
        </div>
      )}

      {/* Bottom Non-Affiliation Disclaimer */}
      {!isCollapsed && (
        <div className="border-t border-white/10 px-4 py-3 text-[11px] leading-relaxed text-blue-200/85 dark:border-white/[0.06] dark:text-[#A1A1AA]">
          {NON_AFFILIATION_DISCLAIMER}
        </div>
      )}
    </div>
  );

  return (
    <div className="flex min-h-dvh overflow-x-clip bg-[#F8FAFC] text-slate-900 transition-colors duration-200 dark:bg-[#09090B] dark:text-[#F4F4F5]">
      {/* Desktop / Tablet Persistent Sidebar */}
      <aside
        className={`hidden shrink-0 transition-[width] duration-300 ease-[cubic-bezier(0.22,1,0.36,1)] md:sticky md:top-0 md:block md:h-screen ${
          collapsed ? 'w-[72px]' : 'w-64'
        }`}
      >
        {renderSidebarContent(collapsed, false)}
      </aside>

      {/* Mobile Slide-Out Drawer (mounted for smooth transition) */}
      <div
        aria-hidden={!mobileOpen}
        className={`fixed inset-0 z-40 flex md:hidden ${
          mobileOpen ? 'pointer-events-auto' : 'pointer-events-none'
        }`}
      >
        <div
          onClick={() => setMobileOpen(false)}
          aria-hidden="true"
          className={`fixed inset-0 bg-slate-900/55 backdrop-blur-xs transition-opacity duration-300 dark:bg-black/75 ${
            mobileOpen ? 'opacity-100' : 'opacity-0'
          }`}
        />
        <aside
          className={`relative z-10 h-dvh w-72 max-w-[85vw] overscroll-y-contain shadow-2xl transition-transform duration-300 ease-[cubic-bezier(0.22,1,0.36,1)] ${
            mobileOpen ? 'translate-x-0' : '-translate-x-full'
          }`}
        >
          {renderSidebarContent(false, true)}
        </aside>
      </div>

      {/* Main Content Area */}
      <div className="flex min-w-0 flex-1 flex-col">
        {/* Desktop iBU Portal-Style Top Utility Bar */}
        <header className="sticky top-0 z-20 hidden items-center justify-between border-b border-slate-200/70 bg-white/85 px-6 py-3 backdrop-blur-xl transition-colors duration-200 md:flex lg:px-8 dark:border-white/[0.06] dark:bg-[#09090B]/80">
          <div className="flex min-w-0 items-center gap-3">
            <span className="truncate text-sm font-semibold text-[#0F2B5B] dark:text-[#F4F4F5]">
              {currentPageTitle}
            </span>
            <span className="text-slate-300 dark:text-zinc-700" aria-hidden="true">
              /
            </span>
            {activeClass ? (
              <span className="inline-flex max-w-xs items-center truncate rounded-full bg-[#EFF6FF] px-3 py-1 text-xs font-semibold text-[#0038A8] ring-1 ring-blue-200 dark:bg-[#38BDF8]/10 dark:text-[#38BDF8] dark:ring-[#38BDF8]/25">
                G{activeClass.gradeLevel} {activeClass.section} — {activeClass.subject}
              </span>
            ) : (
              <span className="inline-flex items-center rounded-full bg-slate-100 px-3 py-1 text-xs font-medium text-slate-600 dark:bg-white/[0.06] dark:text-[#A1A1AA]">
                No active class
              </span>
            )}
            <span className="inline-flex items-center rounded-full bg-[#F59E0B] px-2.5 py-0.5 text-xs font-bold text-[#0F2B5B] tabular-nums">
              T{activeQuarter}
            </span>
          </div>

          <div className="flex items-center gap-2">
            {!isOnline && (
              <span
                title="Offline Mode — All local grading & scanning features still work"
                className="inline-flex items-center gap-1.5 rounded-full border border-amber-300/70 bg-amber-50 px-2.5 py-1 text-xs font-semibold text-amber-800 dark:border-amber-500/35 dark:bg-amber-500/15 dark:text-amber-300"
              >
                <WifiOff className="h-3.5 w-3.5" aria-hidden="true" />
                <span>Offline</span>
              </span>
            )}
            {deferredInstallPrompt && (
              <button
                type="button"
                onClick={handleInstallApp}
                title="Install GuroHelper App"
                className="inline-flex min-h-[38px] items-center gap-1.5 rounded-xl bg-[#0038A8] px-3 py-1.5 text-xs font-semibold text-white shadow-xs transition-colors hover:bg-[#0F2B5B] active:scale-95 dark:bg-[#F59E0B] dark:text-[#0F2B5B] dark:hover:bg-amber-400"
              >
                <Download className="h-3.5 w-3.5" aria-hidden="true" />
                <span>Install App</span>
              </button>
            )}
            <button
              type="button"
              onClick={handleThemeToggle}
              aria-label={isDark ? 'Switch to Light Mode' : 'Switch to Dark Mode'}
              title={isDark ? 'Switch to Light Mode' : 'Switch to Dark Mode'}
              className="inline-flex min-h-[38px] items-center gap-2 rounded-xl border border-slate-200/75 bg-[#F8FAFC] px-3 py-1.5 text-xs font-semibold text-slate-700 transition-colors hover:border-blue-300 hover:bg-[#EFF6FF] hover:text-[#0038A8] active:scale-95 dark:border-white/[0.08] dark:bg-[#18181B]/95 dark:text-zinc-200 dark:hover:border-[#F59E0B]/50 dark:hover:bg-white/[0.06] dark:hover:text-[#F59E0B]"
            >
              {isDark ? (
                <>
                  <Sun className="h-4 w-4 text-[#F59E0B]" aria-hidden="true" />
                  <span>Light Mode</span>
                </>
              ) : (
                <>
                  <Moon className="h-4 w-4 text-[#0038A8]" aria-hidden="true" />
                  <span>Dark Mode</span>
                </>
              )}
            </button>
          </div>
        </header>

        {/* Mobile Top Bar */}
        <header className="sticky top-0 z-30 flex w-full min-w-0 items-center justify-between gap-1.5 border-b border-white/10 bg-[#0F2B5B] px-2.5 pt-[calc(0.5rem+env(safe-area-inset-top))] pb-2 text-white shadow-xs min-[360px]:px-3 md:hidden dark:border-white/[0.06] dark:bg-[#0E0E12]/95 dark:backdrop-blur-xl">
          <div className="flex min-w-0 shrink-0 items-center gap-1.5 min-[390px]:gap-2">
            <button
              type="button"
              onClick={() => setMobileOpen(true)}
              aria-label="Open navigation menu"
              className="inline-flex h-11 w-11 shrink-0 items-center justify-center rounded-xl text-white transition-colors hover:bg-white/10 focus:outline-none focus:ring-2 focus:ring-[#F59E0B] active:scale-95"
            >
              <Menu className="h-6 w-6" aria-hidden="true" />
            </button>
            <Link to="/" className="flex shrink-0 items-center gap-1.5 min-[390px]:gap-2">
              <BrandLogo
                sizeClass="h-8 w-8"
                textSizeClass="text-xs"
                logoFailed={logoFailed}
                onLogoError={() => setLogoFailed(true)}
              />
              <span className="text-sm font-bold tracking-tight whitespace-nowrap min-[390px]:text-base">
                GuroHelper
              </span>
            </Link>
          </div>

          <div className="flex min-w-0 items-center justify-end gap-1.5">
            {!isOnline && (
              <span
                title="Offline Mode — All local grading & scanning features still work"
                className="inline-flex shrink-0 items-center gap-1 rounded-lg bg-amber-400/20 px-2 py-1 text-[11px] font-semibold text-amber-200 ring-1 ring-amber-300/35"
              >
                <WifiOff className="h-3 w-3" aria-hidden="true" />
                <span>Offline</span>
              </span>
            )}
            {activeClass && (
              <span className="hidden min-w-0 max-w-[74px] truncate rounded-lg bg-white/10 px-2 py-1 text-xs font-medium text-blue-100 min-[360px]:inline-block min-[400px]:max-w-[120px]">
                G{activeClass.gradeLevel} {activeClass.section}
              </span>
            )}
            <span className="rounded-lg bg-[#F59E0B] px-2 py-1 text-xs font-bold text-[#0F2B5B] tabular-nums">
              T{activeQuarter}
            </span>
            <button
              type="button"
              onClick={handleThemeToggle}
              aria-label={isDark ? 'Switch to Light Mode' : 'Switch to Dark Mode'}
              title={isDark ? 'Switch to Light Mode' : 'Switch to Dark Mode'}
              className="inline-flex h-11 w-11 items-center justify-center rounded-xl bg-white/10 text-blue-100 transition-colors hover:bg-white/20 hover:text-white active:scale-95"
            >
              {isDark ? (
                <Sun className="h-4 w-4 text-[#F59E0B]" aria-hidden="true" />
              ) : (
                <Moon className="h-4 w-4" aria-hidden="true" />
              )}
            </button>
          </div>
        </header>

        {/* Page Main (animated route transitions) */}
        <main
          key={location.pathname}
          className="animate-page-fade-slide mx-auto w-full min-w-0 max-w-7xl flex-1 px-3 py-4 pb-24 sm:px-6 sm:py-6 md:pb-8 lg:px-8"
        >
          {children}
        </main>

        {/* Institutional Footer */}
        <footer className="border-t border-slate-200/60 bg-white px-4 pt-4 pb-[calc(1rem+env(safe-area-inset-bottom))] text-center text-xs text-slate-500 transition-colors duration-200 sm:px-6 dark:border-white/[0.06] dark:bg-[#09090B] dark:text-[#A1A1AA]">
          <p className="mx-auto max-w-4xl">{NON_AFFILIATION_DISCLAIMER}</p>
        </footer>
      </div>

      {/* Mobile Floating "Scan Paper" Action Button (hidden on Smart Scan route) */}
      {location.pathname !== '/smart-scan' && (
        <Link
          to="/smart-scan"
          aria-label="Scan Paper"
          className="fixed right-4 bottom-[calc(1.25rem+env(safe-area-inset-bottom))] z-30 inline-flex min-h-[52px] items-center gap-2 rounded-full bg-[#0038A8] px-4 py-3 text-sm font-semibold text-white shadow-lg ring-2 ring-white transition-transform hover:bg-[#0F2B5B] active:scale-95 md:hidden dark:bg-[#009BDE] dark:ring-[#09090B] dark:hover:bg-[#0284C7]"
        >
          <Camera className="h-5 w-5" aria-hidden="true" />
          <span>Scan Paper</span>
        </Link>
      )}
    </div>
  );
}

export default Layout;
