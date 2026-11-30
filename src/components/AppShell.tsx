import React, { useState } from 'react';
import {
  Award,
  Bell,
  BookMarked,
  BookOpen,
  Bot,
  Calendar,
  CheckCircle2,
  ClipboardCheck,
  FileSpreadsheet,
  FileText,
  GraduationCap,
  Heart,
  HelpCircle,
  LayoutDashboard,
  Library,
  LogOut,
  Megaphone,
  Menu,
  MessageSquare,
  Moon,
  PenTool,
  Settings,
  StickyNote,
  Sun,
  User as UserIcon,
  Users,
  X,
} from 'lucide-react';
import { AuthUser, NotificationItem, SchoolSettings } from '../types/app';
import { PWAInstallButton } from './PWAInstallButton';

export interface NavItem {
  id: string;
  label: string;
  icon: React.ComponentType<{ className?: string }>;
}

export const ADMIN_NAV: NavItem[] = [
  { id: 'dashboard', label: 'Dashboard', icon: LayoutDashboard },
  { id: 'teachers', label: 'Data Guru', icon: Users },
  { id: 'students', label: 'Data Siswa', icon: GraduationCap },
  { id: 'classes', label: 'Data Kelas', icon: BookMarked },
  { id: 'subjects', label: 'Mata Pelajaran', icon: Library },
  { id: 'academic-years', label: 'Tahun Ajaran', icon: Calendar },
  { id: 'ebooks', label: 'E-Book', icon: BookOpen },
  { id: 'approvals', label: 'Persetujuan Materi', icon: CheckCircle2 },
  { id: 'question-bank', label: 'Bank Soal', icon: HelpCircle },
  { id: 'reports', label: 'Laporan', icon: FileSpreadsheet },
  { id: 'announcements', label: 'Pengumuman', icon: Megaphone },
  { id: 'settings', label: 'Pengaturan', icon: Settings },
];

export const TEACHER_NAV: NavItem[] = [
  { id: 'dashboard', label: 'Dashboard', icon: LayoutDashboard },
  { id: 'my-classes', label: 'Kelas Saya', icon: Users },
  { id: 'my-ebooks', label: 'E-Book Saya', icon: BookOpen },
  { id: 'create-ebook', label: 'Buat E-Book', icon: PenTool },
  { id: 'question-bank', label: 'Bank Soal', icon: HelpCircle },
  { id: 'quizzes', label: 'Kuis', icon: ClipboardCheck },
  { id: 'assignments', label: 'Tugas', icon: FileText },
  { id: 'student-grades', label: 'Nilai Siswa', icon: Award },
  { id: 'discussions', label: 'Diskusi', icon: MessageSquare },
  { id: 'profile', label: 'Profil', icon: UserIcon },
];

export const STUDENT_NAV: NavItem[] = [
  { id: 'dashboard', label: 'Dashboard', icon: LayoutDashboard },
  { id: 'library', label: 'Perpustakaan', icon: Library },
  { id: 'subjects', label: 'Mata Pelajaran', icon: BookMarked },
  { id: 'continue-reading', label: 'Lanjut Membaca', icon: BookOpen },
  { id: 'favorites', label: 'Buku Favorit', icon: Heart },
  { id: 'assignments', label: 'Tugas', icon: FileText },
  { id: 'quizzes', label: 'Kuis', icon: ClipboardCheck },
  { id: 'grades', label: 'Nilai Saya', icon: Award },
  { id: 'notes', label: 'Catatan', icon: StickyNote },
  { id: 'discussions', label: 'Diskusi', icon: MessageSquare },
  { id: 'profile', label: 'Profil', icon: UserIcon },
];

interface AppShellProps {
  user: AuthUser;
  settings: SchoolSettings;
  activeNav: string;
  onSelectNav: (navId: string) => void;
  onLogout: () => void;
  isDark: boolean;
  onToggleTheme: () => void;
  notifications: NotificationItem[];
  unreadCount: number;
  onMarkRead: (id: number) => void;
  onMarkAllRead: () => void;
  onOpenAi: () => void;
  children: React.ReactNode;
}

export const AppShell: React.FC<AppShellProps> = ({
  user,
  settings,
  activeNav,
  onSelectNav,
  onLogout,
  isDark,
  onToggleTheme,
  notifications,
  unreadCount,
  onMarkRead,
  onMarkAllRead,
  onOpenAi,
  children,
}) => {
  const [mobileMenuOpen, setMobileMenuOpen] = useState(false);
  const [notifOpen, setNotifOpen] = useState(false);

  const navItems =
    user.role === 'admin' ? ADMIN_NAV : user.role === 'guru' ? TEACHER_NAV : STUDENT_NAV;

  const activeLabel = navItems.find((n) => n.id === activeNav)?.label || 'Dashboard';

  const roleLabel =
    user.role === 'admin' ? 'Administrator' : user.role === 'guru' ? 'Guru Madrasah' : 'Siswa';

  const handleNavClick = (id: string) => {
    onSelectNav(id);
    setMobileMenuOpen(false);
  };

  return (
    <div className="min-h-screen flex bg-[#F8FAF9] dark:bg-[#0B1210] text-slate-900 dark:text-slate-100">
      {/* Desktop Sidebar */}
      <aside className="hidden lg:flex lg:w-64 lg:flex-col lg:fixed lg:inset-y-0 border-r border-slate-200 dark:border-slate-800 bg-white dark:bg-[#111B18] z-30">
        <div className="flex items-center gap-3 px-5 py-4 border-b border-slate-200 dark:border-slate-800">
          <img
            src={settings.logoUrl}
            alt={`Logo ${settings.schoolName}`}
            referrerPolicy="no-referrer"
            className="h-9 w-9 rounded-lg object-cover border border-slate-200 dark:border-slate-700 shrink-0"
          />
          <div className="min-w-0">
            <p className="text-sm font-bold tracking-tight text-slate-900 dark:text-white truncate">
              {settings.appName}
            </p>
            <p className="text-[11px] text-slate-500 dark:text-slate-400 truncate">
              Cipari, Cilacap
            </p>
          </div>
        </div>

        <nav aria-label="Navigasi Utama" className="flex-1 overflow-y-auto px-3 py-4 space-y-0.5">
          {navItems.map((item) => {
            const Icon = item.icon;
            const active = activeNav === item.id;
            return (
              <button
                key={item.id}
                type="button"
                onClick={() => handleNavClick(item.id)}
                className={`w-full flex items-center gap-3 rounded-lg px-3 py-2.5 text-sm font-medium transition-colors whitespace-nowrap ${
                  active
                    ? 'bg-emerald-700 text-white'
                    : 'text-slate-600 dark:text-slate-300 hover:bg-slate-100 dark:hover:bg-slate-800/70 hover:text-slate-900 dark:hover:text-white'
                }`}
              >
                <Icon className={`h-4 w-4 shrink-0 ${active ? 'text-amber-300' : 'text-slate-400'}`} />
                <span className="truncate">{item.label}</span>
              </button>
            );
          })}
        </nav>

        <div className="p-3 border-t border-slate-200 dark:border-slate-800 space-y-2">
          <div className="px-3 py-2 rounded-lg bg-slate-50 dark:bg-slate-900/60">
            <p className="text-xs font-semibold text-slate-900 dark:text-white truncate">
              {user.fullName}
            </p>
            <p className="text-[11px] text-slate-500 dark:text-slate-400 truncate">
              {roleLabel}
              {user.className ? ` · ${user.className}` : ''}
            </p>
          </div>
          <button
            type="button"
            onClick={onLogout}
            className="w-full flex items-center gap-2.5 rounded-lg px-3 py-2 text-sm font-medium text-red-600 dark:text-red-400 hover:bg-red-50 dark:hover:bg-red-950/40 transition-colors"
          >
            <LogOut className="h-4 w-4" />
            <span>Logout</span>
          </button>
        </div>
      </aside>

      {/* Mobile Drawer */}
      {mobileMenuOpen && (
        <div className="fixed inset-0 z-50 lg:hidden flex">
          <div
            className="fixed inset-0 bg-black/50"
            onClick={() => setMobileMenuOpen(false)}
            aria-hidden="true"
          />
          <aside className="relative w-72 max-w-[85vw] bg-white dark:bg-[#111B18] h-full flex flex-col shadow-xl">
            <div className="flex items-center justify-between px-4 py-4 border-b border-slate-200 dark:border-slate-800">
              <div className="flex items-center gap-2.5 min-w-0">
                <img
                  src={settings.logoUrl}
                  alt="Logo"
                  referrerPolicy="no-referrer"
                  className="h-8 w-8 rounded-lg object-cover"
                />
                <span className="text-sm font-bold truncate">{settings.appName}</span>
              </div>
              <button
                type="button"
                aria-label="Tutup menu navigasi"
                onClick={() => setMobileMenuOpen(false)}
                className="rounded-lg p-1.5 text-slate-500 hover:bg-slate-100 dark:hover:bg-slate-800"
              >
                <X className="h-5 w-5" />
              </button>
            </div>
            <nav className="flex-1 overflow-y-auto px-3 py-3 space-y-0.5">
              {navItems.map((item) => {
                const Icon = item.icon;
                const active = activeNav === item.id;
                return (
                  <button
                    key={item.id}
                    type="button"
                    onClick={() => handleNavClick(item.id)}
                    className={`w-full flex items-center gap-3 rounded-lg px-3 py-2.5 text-sm font-medium ${
                      active
                        ? 'bg-emerald-700 text-white'
                        : 'text-slate-700 dark:text-slate-200 hover:bg-slate-100 dark:hover:bg-slate-800'
                    }`}
                  >
                    <Icon className="h-4 w-4 shrink-0" />
                    <span>{item.label}</span>
                  </button>
                );
              })}
            </nav>
            <div className="p-3 border-t border-slate-200 dark:border-slate-800">
              <button
                type="button"
                onClick={onLogout}
                className="w-full flex items-center gap-2.5 rounded-lg px-3 py-2.5 text-sm font-medium text-red-600 dark:text-red-400 hover:bg-red-50 dark:hover:bg-red-950/40"
              >
                <LogOut className="h-4 w-4" />
                <span>Logout</span>
              </button>
            </div>
          </aside>
        </div>
      )}

      {/* Main Content Area */}
      <div className="flex-1 flex flex-col lg:pl-64 min-w-0">
        <header className="sticky top-0 z-20 h-14 border-b border-slate-200 dark:border-slate-800 bg-white/95 dark:bg-[#111B18]/95 backdrop-blur-sm px-4 lg:px-8 flex items-center justify-between gap-4">
          <div className="flex items-center gap-3 min-w-0">
            <button
              type="button"
              aria-label="Buka menu navigasi"
              onClick={() => setMobileMenuOpen(true)}
              className="lg:hidden rounded-lg p-2 text-slate-600 dark:text-slate-300 hover:bg-slate-100 dark:hover:bg-slate-800"
            >
              <Menu className="h-5 w-5" />
            </button>
            <div className="flex items-center gap-2 text-sm min-w-0">
              <span className="hidden sm:inline text-slate-400 dark:text-slate-500">{roleLabel}</span>
              <span className="hidden sm:inline text-slate-300 dark:text-slate-700">/</span>
              <h1 className="font-semibold text-slate-900 dark:text-white truncate">{activeLabel}</h1>
            </div>
          </div>

          <div className="flex items-center gap-2 shrink-0">
            {settings.aiAssistantEnabled && (
              <button
                type="button"
                onClick={onOpenAi}
                className="inline-flex items-center gap-1.5 rounded-lg border border-emerald-700/25 bg-emerald-50 dark:bg-emerald-950/60 px-3 py-1.5 text-xs font-semibold text-emerald-800 dark:text-emerald-200 hover:bg-emerald-100 dark:hover:bg-emerald-900/60 transition-colors whitespace-nowrap"
              >
                <Bot className="h-4 w-4" />
                <span className="hidden sm:inline">Asisten AI</span>
              </button>
            )}

            <PWAInstallButton compact />

            {/* Notification Bell */}
            <div className="relative">
              <button
                type="button"
                aria-label={`Notifikasi (${unreadCount} belum dibaca)`}
                onClick={() => setNotifOpen((v) => !v)}
                className="relative inline-flex h-9 w-9 items-center justify-center rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 text-slate-700 dark:text-slate-200 hover:bg-slate-50 dark:hover:bg-slate-800 transition-colors"
              >
                <Bell className="h-4 w-4" />
                {unreadCount > 0 && (
                  <span className="absolute -top-1 -right-1 flex h-4 min-w-4 items-center justify-center rounded-full bg-amber-600 px-1 text-[10px] font-bold text-white font-mono-num">
                    {unreadCount > 9 ? '9+' : unreadCount}
                  </span>
                )}
              </button>

              {notifOpen && (
                <div className="absolute right-0 mt-2 w-80 sm:w-96 rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-[#111B18] shadow-xl overflow-hidden z-40">
                  <div className="flex items-center justify-between px-4 py-3 border-b border-slate-200 dark:border-slate-800">
                    <span className="text-sm font-semibold">Notifikasi</span>
                    {unreadCount > 0 && (
                      <button
                        type="button"
                        onClick={onMarkAllRead}
                        className="text-xs font-medium text-emerald-700 dark:text-emerald-400 hover:underline"
                      >
                        Tandai semua dibaca
                      </button>
                    )}
                  </div>
                  <div className="max-h-80 overflow-y-auto divide-y divide-slate-100 dark:divide-slate-800">
                    {notifications.length === 0 ? (
                      <p className="p-6 text-center text-xs text-slate-500">Belum ada notifikasi baru.</p>
                    ) : (
                      notifications.map((n) => (
                        <button
                          key={n.id}
                          type="button"
                          onClick={() => {
                            if (!n.isRead) onMarkRead(n.id);
                            setNotifOpen(false);
                            if (n.linkTarget && navItems.some((item) => item.id === n.linkTarget)) {
                              onSelectNav(n.linkTarget);
                            }
                          }}
                          className={`w-full text-left px-4 py-3 hover:bg-slate-50 dark:hover:bg-slate-800/50 transition-colors ${
                            !n.isRead ? 'bg-emerald-50/50 dark:bg-emerald-950/30' : ''
                          }`}
                        >
                          <div className="flex items-center justify-between gap-2">
                            <p className="text-xs font-semibold text-slate-900 dark:text-white truncate">
                              {n.title}
                            </p>
                            {!n.isRead && (
                              <span className="text-[10px] font-semibold text-emerald-700 dark:text-emerald-400 shrink-0">
                                Baru
                              </span>
                            )}
                          </div>
                          <p className="mt-1 text-xs text-slate-600 dark:text-slate-300 line-clamp-2">
                            {n.message}
                          </p>
                        </button>
                      ))
                    )}
                  </div>
                </div>
              )}
            </div>

            <button
              type="button"
              onClick={onToggleTheme}
              aria-label={isDark ? 'Aktifkan mode terang' : 'Aktifkan mode gelap'}
              className="inline-flex h-9 w-9 items-center justify-center rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 text-slate-700 dark:text-slate-200 hover:bg-slate-50 dark:hover:bg-slate-800 transition-colors"
            >
              {isDark ? <Sun className="h-4 w-4 text-amber-400" /> : <Moon className="h-4 w-4" />}
            </button>
          </div>
        </header>

        <main className="flex-1 p-4 sm:p-6 lg:p-8 max-w-[1440px] w-full mx-auto">
          {children}
        </main>
      </div>
    </div>
  );
};
