import { useCallback, useEffect, useState } from 'react';
import { onAuthStateChanged, signOut } from 'firebase/auth';
import { auth } from './lib/firebase';
import { apiRequest, getAuthToken, setAuthToken } from './lib/api';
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
  demoModeEnabled: true,
  aiAssistantEnabled: true,
};

export default function App() {
  const [settings, setSettings] = useState<SchoolSettings>(DEFAULT_SETTINGS);
  const [user, setUser] = useState<AuthUser | null>(null);
  const [booting, setBooting] = useState(true);
  const [isDark, setIsDark] = useState(false);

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
  useEffect(() => {
    apiRequest<SchoolSettings>('/public/settings')
      .then((data) => {
        if (data && data.appName) setSettings(data);
      })
      .catch(() => {
        // Fallback to defaults if first boot
      });
  }, []);

  // Listen to Firebase Auth state (for Google Sign-In persistence)
  useEffect(() => {
    const unsub = onAuthStateChanged(auth, async (fbUser) => {
      try {
        if (fbUser && !getAuthToken()) {
          const idToken = await fbUser.getIdToken();
          setAuthToken(idToken);
          const me = await apiRequest<{ user: AuthUser }>('/auth/me', {
            tokenOverride: idToken,
          });
          setUser(me.user);
          setActiveNav('dashboard');
        }
      } catch {
        setAuthToken(null);
      } finally {
        setBooting(false);
      }
    });
    return () => unsub();
  }, []);

  const loadAcademic = useCallback(async () => {
    if (!getAuthToken()) return;
    try {
      const data = await apiRequest<AcademicOverview>('/academic/overview');
      setAcademic(data);
    } catch {
      // Ignore transient error
    }
  }, []);

  const loadNotifications = useCallback(async () => {
    if (!getAuthToken()) return;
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
    if (user) {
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
  };

  const handleLogout = async () => {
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
