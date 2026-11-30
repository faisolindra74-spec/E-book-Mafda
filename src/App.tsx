import React, { useCallback, useEffect, useState } from 'react';
import { onAuthStateChanged, signOut } from 'firebase/auth';
import { KeyRound, LogOut, ShieldAlert } from 'lucide-react';
import { auth } from './lib/firebase';
import { apiRequest, setAuthToken } from './lib/api';
import {
  AcademicOverview,
  AuthUser,
  NotificationItem,
  SchoolSettings,
} from './types/app';
import { LoginView } from './components/LoginView';
import { AppShell } from './components/AppShell';
import { AdminViews } from './components/AdminViews';
import { TeacherViews } from './components/TeacherViews';
import { StudentViews } from './components/StudentViews';
import { SharedViews } from './components/SharedViews';
import { EbookReader } from './components/EbookReader';
import { EbookEditor } from './components/EbookEditor';
import { QuizEngine } from './components/QuizEngine';
import { AiAssistantDrawer } from './components/AiAssistantDrawer';
import { OfflineIndicator } from './components/PWAInstallButton';

const DEFAULT_SETTINGS: SchoolSettings = {
  schoolName: 'MA Mafatihul Huda Cipari, Cilacap',
  appName: 'E-Book MA Mafatihul Huda',
  address: 'Jl. Raya Cipari, Kec. Cipari, Kab. Cilacap, Jawa Tengah',
  logoUrl: '/src/assets/images/logo_ma_mafatihul_huda_1796047955717.jpg',
  bannerUrl: '/src/assets/images/hero_madrasah_banner_1796047956150.jpg',
  primaryColor: '#047857',
  accentColor: '#C99A3E',
  maxUploadMb: 25,
  leaderboardEnabled: true,
  demoModeEnabled: false,
  aiAssistantEnabled: true,
};

export default function App() {
  const [settings, setSettings] = useState<SchoolSettings>(DEFAULT_SETTINGS);
  const [user, setUser] = useState<AuthUser | null>(null);
  const [booting, setBooting] = useState(true);
  const [isDark, setIsDark] = useState(false);

  // Forced initial password change state
  const [oldPass, setOldPass] = useState('');
  const [newPass, setNewPass] = useState('');
  const [confirmPass, setConfirmPass] = useState('');
  const [passError, setPassError] = useState('');
  const [passSaving, setPassSaving] = useState(false);

  const [activeNav, setActiveNav] = useState('dashboard');
  const [academic, setAcademic] = useState<AcademicOverview | null>(null);
  const [notifications, setNotifications] = useState<NotificationItem[]>([]);
  const [unreadCount, setUnreadCount] = useState(0);

  // Fullscreen E-Book Reader & Editor state
  const [readerEbookId, setReaderEbookId] = useState<number | null>(null);
  const [editingEbookId, setEditingEbookId] = useState<number | null>(null);

  // AI Assistant state + Active Exam Lock
  const [aiOpen, setAiOpen] = useState(false);
  const [aiSubject, setAiSubject] = useState('');
  const [aiChapterText, setAiChapterText] = useState('');
  const [activeExam, setActiveExam] = useState(false);

  // Sync dark mode class on <html>
  useEffect(() => {
    const root = document.documentElement;
    if (isDark) {
      root.classList.add('dark');
    } else {
      root.classList.remove('dark');
    }
  }, [isDark]);

  // Fetch public school settings
  const refreshPublicSettings = useCallback(() => {
    apiRequest<SchoolSettings>('/public/settings')
      .then((data) => {
        if (data && data.appName) setSettings(data);
      })
      .catch(() => {
        // Fallback to defaults if first boot
      });
  }, []);

  useEffect(() => {
    refreshPublicSettings();
  }, [refreshPublicSettings]);

  // Restore active session on page load/refresh via HttpOnly cookie first,
  // then fall back to Firebase Auth state for Google Sign-In users.
  useEffect(() => {
    let active = true;
    let firebaseUnsub: (() => void) | null = null;

    (async () => {
      try {
        const session = await apiRequest<{ authenticated: boolean; user: AuthUser | null }>(
          '/auth/session'
        );
        if (active && session?.authenticated && session.user) {
          setUser(session.user);
          setActiveNav('dashboard');
          setBooting(false);
          return;
        }
      } catch {
        // Fall through to Firebase Auth check
      }

      if (!active) return;

      firebaseUnsub = onAuthStateChanged(auth, async (fbUser) => {
        try {
          if (fbUser) {
            const idToken = await fbUser.getIdToken();
            const res = await apiRequest<{ token: string; user: AuthUser }>(
              '/auth/firebase-session',
              {
                method: 'POST',
                body: { idToken },
              }
            );
            if (active && res?.user) {
              setAuthToken(res.token);
              setUser(res.user);
              setActiveNav('dashboard');
            }
          }
        } catch {
          setAuthToken(null);
        } finally {
          if (active) setBooting(false);
        }
      });
    })();

    return () => {
      active = false;
      if (firebaseUnsub) firebaseUnsub();
    };
  }, []);

  const loadAcademic = useCallback(async () => {
    try {
      const data = await apiRequest<AcademicOverview>('/academic/overview');
      setAcademic(data);
    } catch {
      // Ignore transient error
    }
  }, []);

  const loadNotifications = useCallback(async () => {
    try {
      const data = await apiRequest<{
        notifications: NotificationItem[];
        unreadCount: number;
      }>('/notifications');
      setNotifications(data.notifications || []);
      setUnreadCount(data.unreadCount || 0);
    } catch {
      // Ignore transient error
    }
  }, []);

  useEffect(() => {
    if (user && !user.mustChangePassword) {
      loadAcademic();
      loadNotifications();
    } else {
      setAcademic(null);
      setNotifications([]);
      setUnreadCount(0);
    }
  }, [user, loadAcademic, loadNotifications]);

  const handleAuthenticated = (authUser: AuthUser, token: string) => {
    setAuthToken(token);
    setUser(authUser);
    setActiveNav('dashboard');
    setReaderEbookId(null);
    setEditingEbookId(null);
    setActiveExam(false);
    setOldPass('');
    setNewPass('');
    setConfirmPass('');
    setPassError('');
    refreshPublicSettings();
  };

  const handleLogout = async () => {
    try {
      await apiRequest('/auth/logout', { method: 'POST' });
    } catch {
      // Proceed with local logout even if network fails
    }
    setAuthToken(null);
    setUser(null);
    setReaderEbookId(null);
    setEditingEbookId(null);
    setAiOpen(false);
    setActiveExam(false);
    try {
      await signOut(auth);
    } catch {
      // Ignore if not signed in with Firebase
    }
  };

  const handleForcedPasswordSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setPassError('');
    if (!oldPass || newPass.length < 8) {
      setPassError('Masukkan kata sandi saat ini dan kata sandi baru minimal 8 karakter.');
      return;
    }
    if (newPass !== confirmPass) {
      setPassError('Konfirmasi kata sandi baru tidak cocok.');
      return;
    }
    if (newPass === oldPass) {
      setPassError('Kata sandi baru harus berbeda dari kata sandi awal.');
      return;
    }
    setPassSaving(true);
    try {
      const res = await apiRequest<{ user?: AuthUser; message: string }>('/auth/change-password', {
        method: 'POST',
        body: { oldPassword: oldPass, newPassword: newPass },
      });
      setOldPass('');
      setNewPass('');
      setConfirmPass('');
      if (res.user) {
        setUser(res.user);
      } else if (user) {
        setUser({ ...user, mustChangePassword: false });
      }
    } catch (err: any) {
      setPassError(err.message || 'Gagal memperbarui kata sandi.');
    } finally {
      setPassSaving(false);
    }
  };

  const handleMarkRead = async (id: number) => {
    try {
      await apiRequest(`/notifications/${id}/read`, { method: 'PATCH' });
      setNotifications((prev) =>
        prev.map((n) => (n.id === id ? { ...n, isRead: true } : n))
      );
      setUnreadCount((c) => Math.max(0, c - 1));
    } catch {
      // Ignore
    }
  };

  const handleMarkAllRead = async () => {
    try {
      await apiRequest('/notifications/read-all', { method: 'POST' });
      setNotifications((prev) => prev.map((n) => ({ ...n, isRead: true })));
      setUnreadCount(0);
    } catch {
      // Ignore
    }
  };

  const handleOpenAiWithContext = (subjectName: string, chapterText: string) => {
    setAiSubject(subjectName);
    setAiChapterText(chapterText);
    setAiOpen(true);
  };

  const handleEditEbook = (ebookId: number) => {
    setEditingEbookId(ebookId);
    setActiveNav('create-ebook');
  };

  const handleCreateNewEbook = () => {
    setEditingEbookId(null);
    setActiveNav('create-ebook');
  };

  if (booting) {
    return (
      <div className="min-h-screen flex items-center justify-center bg-[#F8FAF9] dark:bg-[#0B1210] text-slate-600 dark:text-slate-300">
        <div className="text-center space-y-2">
          <p className="text-sm font-semibold">{settings.appName}</p>
          <p className="text-xs text-slate-500">Menyiapkan ruang belajar digital...</p>
        </div>
      </div>
    );
  }

  if (!user) {
    return (
      <>
        <OfflineIndicator />
        <LoginView
          settings={settings}
          isDark={isDark}
          onToggleTheme={() => setIsDark((v) => !v)}
          onAuthenticated={handleAuthenticated}
        />
      </>
    );
  }

  // Enforce mandatory initial password change before accessing the dashboard
  if (user.mustChangePassword) {
    return (
      <div className="min-h-screen flex items-center justify-center bg-[#F8FAF9] dark:bg-[#0B1210] text-slate-900 dark:text-slate-100 p-6">
        <div className="w-full max-w-md rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-[#111B18] p-6 sm:p-8 shadow-sm">
          <div className="flex items-center gap-3 pb-4 border-b border-slate-200 dark:border-slate-800">
            <img
              src={settings.logoUrl}
              alt={`Logo ${settings.schoolName}`}
              referrerPolicy="no-referrer"
              className="h-10 w-10 rounded-lg object-cover border border-slate-200 dark:border-slate-700"
            />
            <div>
              <p className="text-xs font-semibold text-amber-700 dark:text-amber-400">
                Keamanan Akun Madrasah
              </p>
              <h1 className="text-lg font-bold tracking-tight">Wajib Ganti Kata Sandi Awal</h1>
            </div>
          </div>

          <div className="mt-4 flex items-start gap-2.5 rounded-lg border border-amber-200 dark:border-amber-900/60 bg-amber-50 dark:bg-amber-950/30 p-3 text-xs text-amber-900 dark:text-amber-200">
            <ShieldAlert className="h-4 w-4 shrink-0 mt-0.5 text-amber-700 dark:text-amber-400" />
            <p>
              Halo <span className="font-semibold">{user.fullName}</span> ({user.username}). Demi keamanan akun, Anda wajib mengganti kata sandi awal sebelum mengakses dashboard.
            </p>
          </div>

          {passError && (
            <div
              role="alert"
              className="mt-4 rounded-lg border border-red-200 bg-red-50 px-3.5 py-2.5 text-xs text-red-700 dark:border-red-900/60 dark:bg-red-950/50 dark:text-red-300"
            >
              {passError}
            </div>
          )}

          <form onSubmit={handleForcedPasswordSubmit} className="mt-5 space-y-3.5">
            <div>
              <label className="block text-xs font-medium text-slate-700 dark:text-slate-300 mb-1">
                Kata Sandi Awal / Saat Ini
              </label>
              <input
                type="password"
                required
                value={oldPass}
                onChange={(e) => setOldPass(e.target.value)}
                placeholder="Masukkan kata sandi saat ini"
                className="w-full rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900 px-3.5 py-2.5 text-sm"
              />
            </div>
            <div>
              <label className="block text-xs font-medium text-slate-700 dark:text-slate-300 mb-1">
                Kata Sandi Baru (minimal 8 karakter)
              </label>
              <input
                type="password"
                required
                minLength={8}
                value={newPass}
                onChange={(e) => setNewPass(e.target.value)}
                placeholder="Buat kata sandi baru yang kuat"
                className="w-full rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900 px-3.5 py-2.5 text-sm"
              />
            </div>
            <div>
              <label className="block text-xs font-medium text-slate-700 dark:text-slate-300 mb-1">
                Konfirmasi Kata Sandi Baru
              </label>
              <input
                type="password"
                required
                minLength={8}
                value={confirmPass}
                onChange={(e) => setConfirmPass(e.target.value)}
                placeholder="Ulangi kata sandi baru"
                className="w-full rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900 px-3.5 py-2.5 text-sm"
              />
            </div>
            <button
              type="submit"
              disabled={passSaving}
              className="w-full inline-flex items-center justify-center gap-2 rounded-lg bg-emerald-700 py-2.5 px-4 text-sm font-semibold text-white hover:bg-emerald-800 disabled:opacity-60 transition-colors"
            >
              <KeyRound className="h-4 w-4" />
              {passSaving ? 'Menyimpan...' : 'Simpan Kata Sandi Baru & Masuk'}
            </button>
          </form>

          <button
            type="button"
            onClick={handleLogout}
            className="mt-4 w-full inline-flex items-center justify-center gap-1.5 rounded-lg border border-slate-200 dark:border-slate-700 py-2 text-xs font-medium text-slate-600 dark:text-slate-300 hover:bg-slate-50 dark:hover:bg-slate-800"
          >
            <LogOut className="h-3.5 w-3.5" />
            Keluar dari Akun
          </button>
        </div>
      </div>
    );
  }

  const renderMainContent = () => {
    // E-Book Visual Drag-and-Drop Editor (Admin or Guru)
    if (activeNav === 'create-ebook' && (user.role === 'admin' || user.role === 'guru')) {
      return (
        <EbookEditor
          user={user}
          academic={academic}
          editingEbookId={editingEbookId}
          onSaved={() => {
            setEditingEbookId(null);
            setActiveNav(user.role === 'admin' ? 'ebooks' : 'my-ebooks');
            loadNotifications();
          }}
          onOpenAiWithContext={handleOpenAiWithContext}
        />
      );
    }

    // Quiz Engine & Question Bank (all roles, RBAC-scoped inside)
    if (activeNav === 'quizzes' || activeNav === 'question-bank') {
      return (
        <QuizEngine
          user={user}
          academic={academic}
          mode={activeNav}
          onActiveExamChange={setActiveExam}
        />
      );
    }

    // Shared Forum Diskusi & Profil
    if (activeNav === 'discussions' || activeNav === 'profile') {
      return (
        <SharedViews
          section={activeNav}
          user={user}
          academic={academic}
          onUserUpdated={(updated) => setUser(updated)}
        />
      );
    }

    // Role-specific dashboards & modules
    if (user.role === 'admin') {
      return (
        <AdminViews
          section={activeNav}
          academic={academic}
          settings={settings}
          onRefreshAcademic={loadAcademic}
          onSettingsUpdated={(s) => setSettings(s)}
          onOpenReader={(id) => setReaderEbookId(id)}
          onEditEbook={handleEditEbook}
          onCreateNewEbook={handleCreateNewEbook}
        />
      );
    }

    if (user.role === 'guru') {
      return (
        <TeacherViews
          section={activeNav}
          user={user}
          academic={academic}
          onOpenReader={(id) => setReaderEbookId(id)}
          onEditEbook={handleEditEbook}
          onCreateNewEbook={handleCreateNewEbook}
        />
      );
    }

    return (
      <StudentViews
        section={activeNav}
        user={user}
        settings={settings}
        academic={academic}
        onOpenReader={(id) => setReaderEbookId(id)}
        onSelectNav={(nav) => setActiveNav(nav)}
      />
    );
  };

  return (
    <>
      <OfflineIndicator />
      <AppShell
        user={user}
        settings={settings}
        activeNav={activeNav}
        onSelectNav={(nav) => {
          if (nav === 'create-ebook') setEditingEbookId(null);
          setActiveNav(nav);
        }}
        onLogout={handleLogout}
        isDark={isDark}
        onToggleTheme={() => setIsDark((v) => !v)}
        notifications={notifications}
        unreadCount={unreadCount}
        onMarkRead={handleMarkRead}
        onMarkAllRead={handleMarkAllRead}
        onOpenAi={() => setAiOpen(true)}
      >
        {renderMainContent()}
      </AppShell>

      {/* Fullscreen Interactive E-Book Reader */}
      {readerEbookId !== null && (
        <EbookReader
          ebookId={readerEbookId}
          onClose={() => setReaderEbookId(null)}
          onAskAi={handleOpenAiWithContext}
          onProgressUpdated={() => loadNotifications()}
        />
      )}

      {/* Gemini AI Learning Assistant Drawer */}
      <AiAssistantDrawer
        isOpen={aiOpen}
        onClose={() => setAiOpen(false)}
        user={user}
        activeExam={activeExam}
        contextSubject={aiSubject}
        contextChapterText={aiChapterText}
      />
    </>
  );
}
