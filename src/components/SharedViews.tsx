import React, { useEffect, useState } from 'react';
import { KeyRound, MessageSquare, Send, User as UserIcon } from 'lucide-react';
import { apiRequest } from '../lib/api';
import { AcademicOverview, AuthUser } from '../types/app';

interface SharedViewsProps {
  section: 'discussions' | 'profile';
  user: AuthUser;
  academic: AcademicOverview | null;
  onUserUpdated: (user: AuthUser) => void;
}

export const SharedViews: React.FC<SharedViewsProps> = ({
  section,
  user,
  academic,
  onUserUpdated,
}) => {
  const [threads, setThreads] = useState<any[]>([]);
  const [filterSubjectId, setFilterSubjectId] = useState('');
  const [topicForm, setTopicForm] = useState({
    title: '',
    content: '',
    subjectId: String(academic?.subjects[0]?.id || ''),
  });
  const [replyDrafts, setReplyDrafts] = useState<Record<number, string>>({});

  // Profile & password state
  const [profileForm, setProfileForm] = useState({
    fullName: user.fullName || '',
    pseudonym: user.pseudonym || '',
    phone: '',
    address: '',
    bio: '',
    dailyReadGoalMinutes: 20,
  });
  const [passForm, setPassForm] = useState({
    oldPassword: '',
    newPassword: '',
    confirmPassword: '',
  });
  const [msg, setMsg] = useState('');
  const [err, setErr] = useState('');
  const [saving, setSaving] = useState(false);

  const loadDiscussions = async () => {
    try {
      const res = await apiRequest<{ threads: any[] }>('/discussions');
      setThreads(res.threads || []);
    } catch (e: any) {
      setErr(e.message);
    }
  };

  const loadFullProfile = async () => {
    try {
      const res = await apiRequest<{ user: AuthUser; profile: any }>('/auth/me');
      if (res.profile) {
        setProfileForm({
          fullName: res.profile.fullName || res.user.fullName || '',
          pseudonym: res.profile.pseudonym || res.user.pseudonym || '',
          phone: res.profile.phone || '',
          address: res.profile.address || '',
          bio: res.profile.bio || '',
          dailyReadGoalMinutes: res.profile.dailyReadGoalMinutes || 20,
        });
      }
    } catch (e: any) {
      setErr(e.message);
    }
  };

  useEffect(() => {
    setMsg('');
    setErr('');
    if (section === 'discussions') {
      loadDiscussions();
    } else if (section === 'profile') {
      loadFullProfile();
    }
  }, [section]);

  const handleCreateTopic = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!topicForm.title.trim() || !topicForm.content.trim()) return;
    setSaving(true);
    setErr('');
    setMsg('');
    try {
      await apiRequest('/discussions', {
        method: 'POST',
        body: {
          title: topicForm.title.trim(),
          content: topicForm.content.trim(),
          subjectId: topicForm.subjectId ? Number(topicForm.subjectId) : null,
        },
      });
      setTopicForm((prev) => ({ ...prev, title: '', content: '' }));
      setMsg('Topik diskusi baru berhasil dipublikasikan.');
      await loadDiscussions();
    } catch (e: any) {
      setErr(e.message);
    } finally {
      setSaving(false);
    }
  };

  const handleSendReply = async (threadId: number, subjectId: number | null) => {
    const content = (replyDrafts[threadId] || '').trim();
    if (!content) return;
    setErr('');
    try {
      await apiRequest('/discussions', {
        method: 'POST',
        body: {
          parentId: threadId,
          subjectId,
          content,
        },
      });
      setReplyDrafts((prev) => ({ ...prev, [threadId]: '' }));
      await loadDiscussions();
    } catch (e: any) {
      setErr(e.message);
    }
  };

  const handleSaveProfile = async (e: React.FormEvent) => {
    e.preventDefault();
    setSaving(true);
    setErr('');
    setMsg('');
    try {
      const res = await apiRequest<{ user: AuthUser; message: string }>('/auth/profile', {
        method: 'PATCH',
        body: profileForm,
      });
      if (res.user) onUserUpdated(res.user);
      setMsg(res.message || 'Profil berhasil diperbarui.');
    } catch (e: any) {
      setErr(e.message);
    } finally {
      setSaving(false);
    }
  };

  const handleChangePassword = async (e: React.FormEvent) => {
    e.preventDefault();
    setErr('');
    setMsg('');
    if (passForm.newPassword.length < 6) {
      setErr('Kata sandi baru minimal 6 karakter.');
      return;
    }
    if (passForm.newPassword !== passForm.confirmPassword) {
      setErr('Konfirmasi kata sandi baru tidak cocok.');
      return;
    }
    setSaving(true);
    try {
      const res = await apiRequest<{ message: string }>('/auth/change-password', {
        method: 'POST',
        body: {
          oldPassword: passForm.oldPassword,
          newPassword: passForm.newPassword,
        },
      });
      setPassForm({ oldPassword: '', newPassword: '', confirmPassword: '' });
      setMsg(res.message || 'Kata sandi berhasil diperbarui.');
    } catch (e: any) {
      setErr(e.message);
    } finally {
      setSaving(false);
    }
  };

  // ---------------- FORUM DISKUSI ----------------
  if (section === 'discussions') {
    const visibleThreads = filterSubjectId
      ? threads.filter((t) => String(t.subjectId) === filterSubjectId)
      : threads;

    return (
      <div className="space-y-6">
        <div className="flex flex-wrap items-center justify-between gap-4">
          <div>
            <h2 className="text-lg font-bold text-slate-900 dark:text-white">
              Forum Diskusi Pembelajaran
            </h2>
            <p className="text-xs text-slate-500 dark:text-slate-400">
              Ruang tanya jawab materi antara siswa dan guru pengampu mata pelajaran.
            </p>
          </div>
          <select
            aria-label="Filter topik berdasarkan mata pelajaran"
            value={filterSubjectId}
            onChange={(e) => setFilterSubjectId(e.target.value)}
            className="rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900 px-3 py-2 text-sm"
          >
            <option value="">Semua Mata Pelajaran</option>
            {(academic?.subjects || []).map((s) => (
              <option key={s.id} value={String(s.id)}>
                {s.name}
              </option>
            ))}
          </select>
        </div>

        {msg && (
          <div className="rounded-lg border border-emerald-200 dark:border-emerald-800 bg-emerald-50 dark:bg-emerald-950/40 px-4 py-3 text-sm text-emerald-800 dark:text-emerald-200">
            {msg}
          </div>
        )}
        {err && (
          <div className="rounded-lg border border-red-200 dark:border-red-900 bg-red-50 dark:bg-red-950/40 px-4 py-3 text-sm text-red-700 dark:text-red-300">
            {err}
          </div>
        )}

        {/* Create New Discussion Topic */}
        <form
          onSubmit={handleCreateTopic}
          className="rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-[#111B18] p-5 space-y-3"
        >
          <h3 className="text-sm font-bold text-slate-900 dark:text-white">
            Buat Topik Pertanyaan / Diskusi Baru
          </h3>
          <div className="grid grid-cols-1 md:grid-cols-3 gap-3">
            <input
              type="text"
              required
              value={topicForm.title}
              onChange={(e) => setTopicForm((p) => ({ ...p, title: e.target.value }))}
              placeholder="Judul pertanyaan atau topik bahasan..."
              className="md:col-span-2 rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900 px-3.5 py-2 text-sm"
            />
            <select
              aria-label="Pilih mata pelajaran topik"
              value={topicForm.subjectId}
              onChange={(e) => setTopicForm((p) => ({ ...p, subjectId: e.target.value }))}
              className="rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900 px-3 py-2 text-sm"
            >
              <option value="">Umum</option>
              {(academic?.subjects || []).map((s) => (
                <option key={s.id} value={String(s.id)}>
                  {s.name}
                </option>
              ))}
            </select>
          </div>
          <textarea
            rows={3}
            required
            value={topicForm.content}
            onChange={(e) => setTopicForm((p) => ({ ...p, content: e.target.value }))}
            placeholder="Uraikan pertanyaan atau topik diskusi Anda dengan bahasa yang santun..."
            className="w-full rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900 px-3.5 py-2.5 text-sm"
          />
          <div className="flex justify-end">
            <button
              type="submit"
              disabled={saving}
              className="inline-flex items-center gap-2 rounded-lg bg-emerald-700 px-4 py-2 text-xs font-semibold text-white hover:bg-emerald-800 disabled:opacity-60"
            >
              <Send className="h-3.5 w-3.5" />
              Kirim Topik
            </button>
          </div>
        </form>

        {/* Thread List */}
        <div className="space-y-4">
          {visibleThreads.length === 0 ? (
            <div className="rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-[#111B18] p-10 text-center">
              <MessageSquare className="h-8 w-8 text-slate-400 mx-auto mb-2" />
              <p className="text-sm font-semibold">Belum ada topik diskusi pada mata pelajaran ini.</p>
            </div>
          ) : (
            visibleThreads.map((t) => (
              <article
                key={t.id}
                className="rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-[#111B18] p-5 space-y-4"
              >
                <div>
                  <p className="text-xs text-slate-500 dark:text-slate-400">
                    <span className="font-semibold text-emerald-700 dark:text-emerald-400">
                      {t.subjectName || 'Umum'}
                    </span>{' '}
                    · {t.authorName || 'Pengguna'} ·{' '}
                    {new Date(t.createdAt).toLocaleDateString('id-ID')}
                  </p>
                  <h3 className="mt-1 text-base font-bold text-slate-900 dark:text-white">
                    {t.title}
                  </h3>
                  <p className="mt-2 text-sm text-slate-700 dark:text-slate-300 whitespace-pre-line">
                    {t.content}
                  </p>
                </div>

                {/* Replies */}
                {t.replies && t.replies.length > 0 && (
                  <div className="pl-4 border-l-2 border-slate-200 dark:border-slate-700 space-y-3">
                    {t.replies.map((rep: any) => (
                      <div key={rep.id} className="text-sm">
                        <p className="text-xs font-semibold text-slate-900 dark:text-white">
                          {rep.authorName || 'Pengguna'}{' '}
                          <span className="font-normal text-slate-400">
                            · {new Date(rep.createdAt).toLocaleDateString('id-ID')}
                          </span>
                        </p>
                        <p className="mt-0.5 text-slate-700 dark:text-slate-300">{rep.content}</p>
                      </div>
                    ))}
                  </div>
                )}

                {/* Inline Reply Input */}
                <div className="flex gap-2 pt-2 border-t border-slate-100 dark:border-slate-800">
                  <input
                    type="text"
                    value={replyDrafts[t.id] || ''}
                    onChange={(e) =>
                      setReplyDrafts((prev) => ({ ...prev, [t.id]: e.target.value }))
                    }
                    placeholder="Tulis balasan atau tanggapan..."
                    className="flex-1 rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900 px-3 py-2 text-sm"
                  />
                  <button
                    type="button"
                    onClick={() => handleSendReply(t.id, t.subjectId)}
                    className="rounded-lg bg-emerald-700 px-3.5 py-2 text-xs font-semibold text-white hover:bg-emerald-800 whitespace-nowrap"
                  >
                    Balas
                  </button>
                </div>
              </article>
            ))
          )}
        </div>
      </div>
    );
  }

  // ---------------- PROFIL & UBAH KATA SANDI ----------------
  return (
    <div className="grid grid-cols-1 lg:grid-cols-12 gap-6">
      {msg && (
        <div className="lg:col-span-12 rounded-lg border border-emerald-200 dark:border-emerald-800 bg-emerald-50 dark:bg-emerald-950/40 px-4 py-3 text-sm text-emerald-800 dark:text-emerald-200">
          {msg}
        </div>
      )}
      {err && (
        <div className="lg:col-span-12 rounded-lg border border-red-200 dark:border-red-900 bg-red-50 dark:bg-red-950/40 px-4 py-3 text-sm text-red-700 dark:text-red-300">
          {err}
        </div>
      )}

      {/* Profile Form */}
      <form
        onSubmit={handleSaveProfile}
        className="lg:col-span-7 rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-[#111B18] p-6 space-y-4"
      >
        <div className="flex items-center gap-2.5 pb-3 border-b border-slate-100 dark:border-slate-800">
          <UserIcon className="h-5 w-5 text-emerald-700 dark:text-emerald-400" />
          <div>
            <h2 className="text-base font-bold text-slate-900 dark:text-white">Profil Pengguna</h2>
            <p className="text-xs text-slate-500">
              Username: <span className="font-mono-num">{user.username}</span> · Peran:{' '}
              <span className="uppercase">{user.role}</span>
              {user.nis ? ` · NIS ${user.nis}` : ''}
            </p>
          </div>
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
          <div>
            <label className="block text-xs font-medium text-slate-600 dark:text-slate-300 mb-1">
              Nama Lengkap
            </label>
            <input
              type="text"
              required
              value={profileForm.fullName}
              onChange={(e) => setProfileForm((p) => ({ ...p, fullName: e.target.value }))}
              className="w-full rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900 px-3 py-2 text-sm"
            />
          </div>
          <div>
            <label className="block text-xs font-medium text-slate-600 dark:text-slate-300 mb-1">
              Nama Samaran (Papan Literasi)
            </label>
            <input
              type="text"
              value={profileForm.pseudonym}
              onChange={(e) => setProfileForm((p) => ({ ...p, pseudonym: e.target.value }))}
              placeholder="Contoh: Bintang_Cipari"
              className="w-full rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900 px-3 py-2 text-sm"
            />
          </div>
          <div>
            <label className="block text-xs font-medium text-slate-600 dark:text-slate-300 mb-1">
              Nomor Telepon / WhatsApp
            </label>
            <input
              type="text"
              value={profileForm.phone}
              onChange={(e) => setProfileForm((p) => ({ ...p, phone: e.target.value }))}
              className="w-full rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900 px-3 py-2 text-sm"
            />
          </div>
          <div>
            <label className="block text-xs font-medium text-slate-600 dark:text-slate-300 mb-1">
              Target Membaca Harian (Menit)
            </label>
            <input
              type="number"
              min={5}
              max={180}
              value={profileForm.dailyReadGoalMinutes}
              onChange={(e) =>
                setProfileForm((p) => ({
                  ...p,
                  dailyReadGoalMinutes: Number(e.target.value) || 20,
                }))
              }
              className="w-full rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900 px-3 py-2 text-sm font-mono-num"
            />
          </div>
        </div>

        <div>
          <label className="block text-xs font-medium text-slate-600 dark:text-slate-300 mb-1">
            Alamat
          </label>
          <input
            type="text"
            value={profileForm.address}
            onChange={(e) => setProfileForm((p) => ({ ...p, address: e.target.value }))}
            className="w-full rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900 px-3 py-2 text-sm"
          />
        </div>

        <div>
          <label className="block text-xs font-medium text-slate-600 dark:text-slate-300 mb-1">
            Bio Singkat / Minat Belajar
          </label>
          <textarea
            rows={3}
            value={profileForm.bio}
            onChange={(e) => setProfileForm((p) => ({ ...p, bio: e.target.value }))}
            className="w-full rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900 px-3 py-2 text-sm"
          />
        </div>

        <button
          type="submit"
          disabled={saving}
          className="rounded-lg bg-emerald-700 px-5 py-2.5 text-sm font-semibold text-white hover:bg-emerald-800 disabled:opacity-60"
        >
          Simpan Perubahan Profil
        </button>
      </form>

      {/* Change Password Form */}
      <form
        onSubmit={handleChangePassword}
        className="lg:col-span-5 rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-[#111B18] p-6 space-y-4 self-start"
      >
        <div className="flex items-center gap-2.5 pb-3 border-b border-slate-100 dark:border-slate-800">
          <KeyRound className="h-5 w-5 text-amber-600 dark:text-amber-400" />
          <div>
            <h2 className="text-base font-bold text-slate-900 dark:text-white">Ubah Kata Sandi</h2>
            <p className="text-xs text-slate-500">Gunakan minimal 6 karakter yang kuat.</p>
          </div>
        </div>

        <div>
          <label className="block text-xs font-medium text-slate-600 dark:text-slate-300 mb-1">
            Kata Sandi Lama
          </label>
          <input
            type="password"
            required
            value={passForm.oldPassword}
            onChange={(e) => setPassForm((p) => ({ ...p, oldPassword: e.target.value }))}
            className="w-full rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900 px-3 py-2 text-sm"
          />
        </div>

        <div>
          <label className="block text-xs font-medium text-slate-600 dark:text-slate-300 mb-1">
            Kata Sandi Baru
          </label>
          <input
            type="password"
            required
            minLength={6}
            value={passForm.newPassword}
            onChange={(e) => setPassForm((p) => ({ ...p, newPassword: e.target.value }))}
            className="w-full rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900 px-3 py-2 text-sm"
          />
        </div>

        <div>
          <label className="block text-xs font-medium text-slate-600 dark:text-slate-300 mb-1">
            Konfirmasi Kata Sandi Baru
          </label>
          <input
            type="password"
            required
            minLength={6}
            value={passForm.confirmPassword}
            onChange={(e) => setPassForm((p) => ({ ...p, confirmPassword: e.target.value }))}
            className="w-full rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900 px-3 py-2 text-sm"
          />
        </div>

        <button
          type="submit"
          disabled={saving}
          className="w-full rounded-lg bg-slate-900 dark:bg-emerald-700 px-4 py-2.5 text-sm font-semibold text-white hover:bg-slate-800 dark:hover:bg-emerald-800 disabled:opacity-60"
        >
          Perbarui Kata Sandi
        </button>
      </form>
    </div>
  );
};
