import React, { useState } from 'react';
import { signInWithPopup } from 'firebase/auth';
import {
  BookOpen,
  Eye,
  EyeOff,
  KeyRound,
  Lock,
  Moon,
  ShieldCheck,
  Sun,
  User as UserIcon,
  X,
} from 'lucide-react';
import { auth, googleAuthProvider } from '../lib/firebase';
import { apiRequest, setAuthToken } from '../lib/api';
import { AuthUser, SchoolSettings } from '../types/app';
import { PWAInstallButton } from './PWAInstallButton';

interface LoginViewProps {
  settings: SchoolSettings;
  isDark: boolean;
  onToggleTheme: () => void;
  onAuthenticated: (user: AuthUser, token: string) => void;
}

export const LoginView: React.FC<LoginViewProps> = ({
  settings,
  isDark,
  onToggleTheme,
  onAuthenticated,
}) => {
  const [identifier, setIdentifier] = useState('');
  const [password, setPassword] = useState('');
  const [showPass, setShowPass] = useState(false);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState('');

  // First-time Super Admin activation form (only shown if no active admin exists)
  const [setupFullName, setSetupFullName] = useState('Administrator Madrasah');
  const [setupEmail, setSetupEmail] = useState('admin@mafatihulhuda.sch.id');
  const [setupPassword, setSetupPassword] = useState('');
  const [setupConfirm, setSetupConfirm] = useState('');

  // Forgot password modal state
  const [showForgot, setShowForgot] = useState(false);
  const [forgotId, setForgotId] = useState('');
  const [forgotResult, setForgotResult] = useState('');
  const [forgotLoading, setForgotLoading] = useState(false);

  const handleLogin = async (e: React.FormEvent) => {
    e.preventDefault();
    setError('');
    if (!identifier.trim() || !password) {
      setError('Masukkan Username / NIS / NISN / Email dan kata sandi Anda.');
      return;
    }
    setLoading(true);
    try {
      const res = await apiRequest<{ token: string; user: AuthUser }>('/auth/login', {
        method: 'POST',
        body: { identifier: identifier.trim(), password },
      });
      setAuthToken(res.token);
      onAuthenticated(res.user, res.token);
    } catch (err: any) {
      setError(err.message || 'Gagal masuk. Periksa kembali akun Anda.');
    } finally {
      setLoading(false);
    }
  };

  const handleSetupAdmin = async (e: React.FormEvent) => {
    e.preventDefault();
    setError('');
    if (setupPassword.length < 8) {
      setError('Kata sandi Super Admin minimal 8 karakter.');
      return;
    }
    if (setupPassword !== setupConfirm) {
      setError('Konfirmasi kata sandi tidak cocok.');
      return;
    }
    setLoading(true);
    try {
      const res = await apiRequest<{ token: string; user: AuthUser }>('/auth/setup-admin', {
        method: 'POST',
        body: {
          fullName: setupFullName.trim(),
          email: setupEmail.trim(),
          password: setupPassword,
        },
      });
      setAuthToken(res.token);
      onAuthenticated(res.user, res.token);
    } catch (err: any) {
      setError(err.message || 'Gagal mengaktifkan akun Super Admin awal.');
    } finally {
      setLoading(false);
    }
  };

  const handleGoogleSignIn = async () => {
    setError('');
    setLoading(true);
    try {
      const cred = await signInWithPopup(auth, googleAuthProvider);
      const idToken = await cred.user.getIdToken();
      const res = await apiRequest<{ token: string; user: AuthUser }>('/auth/firebase-session', {
        method: 'POST',
        body: { idToken },
      });
      setAuthToken(res.token);
      onAuthenticated(res.user, res.token);
    } catch (err: any) {
      setAuthToken(null);
      setError(
        err?.message?.includes('popup-closed')
          ? 'Jendela masuk Google ditutup sebelum selesai.'
          : err.message || 'Gagal masuk dengan akun Google.'
      );
    } finally {
      setLoading(false);
    }
  };

  const handleForgotSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!forgotId.trim()) return;
    setForgotLoading(true);
    setForgotResult('');
    try {
      const res = await apiRequest<{ message: string }>('/auth/forgot-password', {
        method: 'POST',
        body: { identifier: forgotId.trim() },
      });
      setForgotResult(res.message);
    } catch (err: any) {
      setForgotResult(err.message || 'Gagal mengirim permintaan.');
    } finally {
      setForgotLoading(false);
    }
  };

  return (
    <div className="min-h-screen flex flex-col bg-[#F8FAF9] dark:bg-[#0B1210] text-slate-900 dark:text-slate-100">
      {/* Top Bar: 3 clean zones */}
      <header className="w-full border-b border-slate-200/80 dark:border-slate-800/80 bg-white/90 dark:bg-[#111B18]/90 backdrop-blur-sm">
        <div className="mx-auto flex max-w-7xl items-center justify-between gap-2 sm:gap-6 px-4 sm:px-6 py-3.5">
          <div className="flex items-center gap-2.5 sm:gap-3 min-w-0">
            <img
              src={settings.logoUrl}
              alt={`Logo ${settings.schoolName}`}
              referrerPolicy="no-referrer"
              className="h-9 w-9 shrink-0 rounded-lg object-cover border border-slate-200 dark:border-slate-700"
            />
            <span className="text-sm sm:text-base font-bold tracking-tight text-slate-900 dark:text-white truncate">
              {settings.appName}
            </span>
          </div>

          <div className="hidden md:flex items-center gap-2 text-xs text-slate-500 dark:text-slate-400">
            <span>{settings.schoolName}</span>
            <span aria-hidden="true">·</span>
            <span>Perpustakaan & Evaluasi Digital</span>
          </div>

          <div className="flex items-center gap-2.5 shrink-0">
            <PWAInstallButton compact />
            <button
              type="button"
              onClick={onToggleTheme}
              aria-label={isDark ? 'Aktifkan mode terang' : 'Aktifkan mode gelap'}
              className="inline-flex h-9 w-9 items-center justify-center rounded-lg border border-slate-200 bg-white text-slate-700 hover:bg-slate-50 dark:border-slate-700 dark:bg-slate-900 dark:text-slate-200 dark:hover:bg-slate-800 transition-colors"
            >
              {isDark ? <Sun className="h-4 w-4 text-amber-400" /> : <Moon className="h-4 w-4" />}
            </button>
          </div>
        </div>
      </header>

      {/* Main Split Workspace */}
      <main className="flex-1 mx-auto w-full max-w-7xl px-6 py-8 lg:py-12 grid grid-cols-1 lg:grid-cols-12 gap-8 items-stretch">
        {/* Left Visual Identity Panel */}
        <section className="lg:col-span-7 relative overflow-hidden rounded-2xl border border-slate-200 dark:border-slate-800 bg-emerald-950 flex flex-col justify-between min-h-[340px] lg:min-h-[560px]">
          <img
            src={settings.bannerUrl}
            alt={`Lingkungan belajar ${settings.schoolName}`}
            referrerPolicy="no-referrer"
            className="absolute inset-0 h-full w-full object-cover"
          />
          <div className="absolute inset-0 bg-gradient-to-t from-emerald-950/95 via-emerald-950/55 to-emerald-950/25" />

          <div className="relative z-10 p-6 sm:p-8 flex items-center justify-between">
            <div className="flex items-center gap-3 text-white/90 text-xs font-medium">
              <BookOpen className="h-4 w-4 text-amber-300" />
              <span>Kurikulum Merdeka Madrasah</span>
              <span aria-hidden="true">·</span>
              <span>Cipari, Cilacap</span>
            </div>
          </div>

          <div className="relative z-10 p-6 sm:p-8 lg:p-10 space-y-5">
            <h1 className="text-2xl sm:text-3xl lg:text-4xl font-bold tracking-tight text-white leading-tight max-w-2xl">
              Gerbang Literasi Digital {settings.schoolName}
            </h1>
            <p className="text-sm sm:text-base text-emerald-50/90 max-w-xl leading-relaxed">
              Akses e-book interaktif dengan ayat Al-Qur’an RTL, rumus matematika LaTeX, latihan soal multi-tipe, pemantauan progres belajar, serta asisten belajar AI dalam satu ruang belajar terpadu.
            </p>
            <div className="pt-2 grid grid-cols-3 gap-4 max-w-lg border-t border-white/15">
              <div>
                <p className="text-xl font-bold text-amber-300 font-mono-num">20+</p>
                <p className="text-xs text-emerald-100/80">Mata Pelajaran</p>
              </div>
              <div>
                <p className="text-xl font-bold text-amber-300 font-mono-num">8 Tipe</p>
                <p className="text-xs text-emerald-100/80">Soal Evaluasi</p>
              </div>
              <div>
                <p className="text-xl font-bold text-amber-300 font-mono-num">3 Peran</p>
                <p className="text-xs text-emerald-100/80">Admin · Guru · Siswa</p>
              </div>
            </div>
          </div>
        </section>

        {/* Right Login / Initial Super Admin Setup Panel */}
        <section className="lg:col-span-5 flex flex-col justify-center rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-[#111B18] p-6 sm:p-8">
          {settings.adminSetupRequired ? (
            <>
              <div className="space-y-1.5">
                <p className="text-xs font-semibold text-amber-700 dark:text-amber-400">
                  Inisialisasi Keamanan Madrasah
                </p>
                <h2 className="text-2xl font-bold tracking-tight text-slate-900 dark:text-white">
                  Aktivasi Super Admin Awal
                </h2>
                <p className="text-sm text-slate-500 dark:text-slate-400">
                  Tetapkan kata sandi awal untuk akun <span className="font-mono-num font-semibold text-slate-700 dark:text-slate-200">admin</span>. Formulir ini otomatis terkunci permanen setelah aktivasi berhasil.
                </p>
              </div>

              {error && (
                <div
                  role="alert"
                  className="mt-5 rounded-lg border border-red-200 bg-red-50 px-4 py-3 text-sm text-red-700 dark:border-red-900/60 dark:bg-red-950/50 dark:text-red-300"
                >
                  {error}
                </div>
              )}

              <form onSubmit={handleSetupAdmin} className="mt-6 space-y-4">
                <div>
                  <label className="block text-sm font-medium text-slate-700 dark:text-slate-300 mb-1.5">
                    Username Super Admin
                  </label>
                  <input
                    type="text"
                    value="admin"
                    disabled
                    className="w-full rounded-lg border border-slate-200 dark:border-slate-800 bg-slate-100 dark:bg-slate-900/70 px-3.5 py-2.5 text-sm font-mono-num text-slate-500"
                  />
                </div>
                <div>
                  <label className="block text-sm font-medium text-slate-700 dark:text-slate-300 mb-1.5">
                    Nama Lengkap Admin
                  </label>
                  <input
                    type="text"
                    required
                    value={setupFullName}
                    onChange={(e) => setSetupFullName(e.target.value)}
                    className="w-full rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900 px-3.5 py-2.5 text-sm"
                  />
                </div>
                <div>
                  <label className="block text-sm font-medium text-slate-700 dark:text-slate-300 mb-1.5">
                    Email Resmi Admin
                  </label>
                  <input
                    type="email"
                    required
                    value={setupEmail}
                    onChange={(e) => setSetupEmail(e.target.value)}
                    className="w-full rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900 px-3.5 py-2.5 text-sm"
                  />
                </div>
                <div>
                  <label className="block text-sm font-medium text-slate-700 dark:text-slate-300 mb-1.5">
                    Kata Sandi Super Admin (min. 8 karakter)
                  </label>
                  <input
                    type="password"
                    required
                    minLength={8}
                    value={setupPassword}
                    onChange={(e) => setSetupPassword(e.target.value)}
                    placeholder="Masukkan kata sandi kuat"
                    className="w-full rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900 px-3.5 py-2.5 text-sm"
                  />
                </div>
                <div>
                  <label className="block text-sm font-medium text-slate-700 dark:text-slate-300 mb-1.5">
                    Konfirmasi Kata Sandi
                  </label>
                  <input
                    type="password"
                    required
                    minLength={8}
                    value={setupConfirm}
                    onChange={(e) => setSetupConfirm(e.target.value)}
                    placeholder="Ulangi kata sandi"
                    className="w-full rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900 px-3.5 py-2.5 text-sm"
                  />
                </div>
                <button
                  type="submit"
                  disabled={loading}
                  className="w-full rounded-lg bg-emerald-700 py-2.5 px-4 text-sm font-semibold text-white hover:bg-emerald-800 disabled:opacity-60 transition-colors"
                >
                  {loading ? 'Mengaktifkan akun...' : 'Aktifkan Akun Super Admin'}
                </button>
              </form>
            </>
          ) : (
            <>
              <div className="space-y-1.5">
                <p className="text-xs font-semibold text-emerald-700 dark:text-emerald-400">
                  Portal Autentikasi Madrasah
                </p>
                <h2 className="text-2xl font-bold tracking-tight text-slate-900 dark:text-white">
                  Masuk ke Akun Anda
                </h2>
                <p className="text-sm text-slate-500 dark:text-slate-400">
                  Siswa menggunakan NIS atau NISN. Guru dan Admin menggunakan username atau email resmi.
                </p>
              </div>

              {error && (
                <div
                  role="alert"
                  className="mt-5 rounded-lg border border-red-200 bg-red-50 px-4 py-3 text-sm text-red-700 dark:border-red-900/60 dark:bg-red-950/50 dark:text-red-300"
                >
                  {error}
                </div>
              )}

              <form onSubmit={handleLogin} className="mt-6 space-y-4">
                <div>
                  <label
                    htmlFor="login-identifier"
                    className="block text-sm font-medium text-slate-700 dark:text-slate-300 mb-1.5"
                  >
                    Username / NIS / NISN / Email
                  </label>
                  <div className="relative">
                    <UserIcon className="pointer-events-none absolute left-3.5 top-1/2 -translate-y-1/2 h-4 w-4 text-slate-400" />
                    <input
                      id="login-identifier"
                      type="text"
                      autoComplete="username"
                      value={identifier}
                      onChange={(e) => setIdentifier(e.target.value)}
                      placeholder="Masukkan Username, NIS, NISN, atau Email"
                      className="w-full rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900 pl-10 pr-4 py-2.5 text-sm text-slate-900 dark:text-white placeholder:text-slate-400 focus:border-emerald-600 focus:outline-none focus:ring-2 focus:ring-emerald-600/20"
                    />
                  </div>
                </div>

                <div>
                  <div className="flex items-center justify-between mb-1.5">
                    <label
                      htmlFor="login-password"
                      className="block text-sm font-medium text-slate-700 dark:text-slate-300"
                    >
                      Kata Sandi
                    </label>
                    <button
                      type="button"
                      onClick={() => {
                        setShowForgot(true);
                        setForgotResult('');
                      }}
                      className="text-xs font-medium text-emerald-700 hover:text-emerald-800 dark:text-emerald-400 dark:hover:text-emerald-300"
                    >
                      Lupa kata sandi?
                    </button>
                  </div>
                  <div className="relative">
                    <Lock className="pointer-events-none absolute left-3.5 top-1/2 -translate-y-1/2 h-4 w-4 text-slate-400" />
                    <input
                      id="login-password"
                      type={showPass ? 'text' : 'password'}
                      autoComplete="current-password"
                      value={password}
                      onChange={(e) => setPassword(e.target.value)}
                      placeholder="Masukkan kata sandi"
                      className="w-full rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900 pl-10 pr-11 py-2.5 text-sm text-slate-900 dark:text-white placeholder:text-slate-400 focus:border-emerald-600 focus:outline-none focus:ring-2 focus:ring-emerald-600/20"
                    />
                    <button
                      type="button"
                      aria-label={showPass ? 'Sembunyikan kata sandi' : 'Lihat kata sandi'}
                      onClick={() => setShowPass((v) => !v)}
                      className="absolute right-2.5 top-1/2 -translate-y-1/2 rounded-md p-1.5 text-slate-400 hover:text-slate-600 dark:hover:text-slate-200"
                    >
                      {showPass ? <EyeOff className="h-4 w-4" /> : <Eye className="h-4 w-4" />}
                    </button>
                  </div>
                </div>

                <button
                  type="submit"
                  disabled={loading}
                  className="w-full rounded-lg bg-emerald-700 py-2.5 px-4 text-sm font-semibold text-white hover:bg-emerald-800 focus:outline-none focus:ring-2 focus:ring-emerald-600 focus:ring-offset-2 disabled:opacity-60 transition-colors"
                >
                  {loading ? 'Memverifikasi akun...' : 'Masuk ke Platform'}
                </button>
              </form>

              <div className="my-5 flex items-center gap-3">
                <div className="h-px flex-1 bg-slate-200 dark:bg-slate-800" />
                <span className="text-xs text-slate-400">atau</span>
                <div className="h-px flex-1 bg-slate-200 dark:bg-slate-800" />
              </div>

              <button
                type="button"
                disabled={loading}
                onClick={handleGoogleSignIn}
                className="w-full inline-flex items-center justify-center gap-2.5 rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900 py-2.5 px-4 text-sm font-medium text-slate-700 dark:text-slate-200 hover:bg-slate-50 dark:hover:bg-slate-800 transition-colors"
              >
                <ShieldCheck className="h-4 w-4 text-emerald-700 dark:text-emerald-400" />
                Masuk dengan Google Madrasah
              </button>

              <p className="mt-6 text-xs text-slate-500 dark:text-slate-400 text-center">
                Pendaftaran dan pengelolaan akun dilakukan oleh Operator/Admin {settings.schoolName}.
              </p>
            </>
          )}
        </section>
      </main>

      {/* Forgot Password Modal */}
      {showForgot && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/50 p-4">
          <div className="w-full max-w-md rounded-xl border border-slate-200 bg-white p-6 shadow-xl dark:border-slate-800 dark:bg-[#111B18]">
            <div className="flex items-center justify-between">
              <div className="flex items-center gap-2">
                <KeyRound className="h-5 w-5 text-emerald-700 dark:text-emerald-400" />
                <h3 className="text-base font-semibold text-slate-900 dark:text-white">
                  Bantuan Lupa Kata Sandi
                </h3>
              </div>
              <button
                type="button"
                aria-label="Tutup dialog lupa kata sandi"
                onClick={() => setShowForgot(false)}
                className="rounded-lg p-1.5 text-slate-500 hover:bg-slate-100 dark:hover:bg-slate-800"
              >
                <X className="h-4 w-4" />
              </button>
            </div>
            <p className="mt-2 text-sm text-slate-600 dark:text-slate-300">
              Masukkan username, email, NIS, atau NISN Anda. Permintaan reset akan diteruskan ke Admin Madrasah.
            </p>
            <form onSubmit={handleForgotSubmit} className="mt-4 space-y-3">
              <input
                type="text"
                required
                value={forgotId}
                onChange={(e) => setForgotId(e.target.value)}
                placeholder="Username / NIS / NISN / Email"
                className="w-full rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900 px-3.5 py-2.5 text-sm"
              />
              {forgotResult && (
                <p className="rounded-lg bg-emerald-50 dark:bg-emerald-950/50 border border-emerald-200 dark:border-emerald-800 p-3 text-xs text-emerald-800 dark:text-emerald-200">
                  {forgotResult}
                </p>
              )}
              <div className="flex justify-end gap-2 pt-2">
                <button
                  type="button"
                  onClick={() => setShowForgot(false)}
                  className="rounded-lg border border-slate-200 dark:border-slate-700 px-4 py-2 text-sm font-medium"
                >
                  Tutup
                </button>
                <button
                  type="submit"
                  disabled={forgotLoading}
                  className="rounded-lg bg-emerald-700 px-4 py-2 text-sm font-semibold text-white hover:bg-emerald-800 disabled:opacity-60"
                >
                  {forgotLoading ? 'Mengirim...' : 'Kirim Permintaan'}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}
    </div>
  );
};
