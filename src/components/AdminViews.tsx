import React, { useEffect, useState } from 'react';
import {
  Bar,
  BarChart,
  CartesianGrid,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from 'recharts';
import {
  CheckCircle2,
  Download,
  Eye,
  KeyRound,
  Plus,
  RefreshCw,
  Trash2,
  Upload,
  XCircle,
} from 'lucide-react';
import { apiRequest, uploadFileToServer } from '../lib/api';
import { AcademicOverview, EbookSummary, SchoolSettings } from '../types/app';
import { downloadCsvFile, parseCsv } from '../utils/spreadsheet';

interface AdminViewsProps {
  section: string;
  academic: AcademicOverview | null;
  settings: SchoolSettings;
  onRefreshAcademic: () => void;
  onSettingsUpdated: (s: SchoolSettings) => void;
  onOpenReader: (ebookId: number) => void;
  onEditEbook: (ebookId: number) => void;
  onCreateNewEbook: () => void;
}

export const AdminViews: React.FC<AdminViewsProps> = ({
  section,
  academic,
  settings,
  onRefreshAcademic,
  onSettingsUpdated,
  onOpenReader,
  onEditEbook,
  onCreateNewEbook,
}) => {
  const [dash, setDash] = useState<any>(null);
  const [usersList, setUsersList] = useState<any[]>([]);
  const [ebooksList, setEbooksList] = useState<EbookSummary[]>([]);
  const [announcementsList, setAnnouncementsList] = useState<any[]>([]);
  const [logsList, setLogsList] = useState<any[]>([]);
  const [loading, setLoading] = useState(false);
  const [msg, setMsg] = useState('');
  const [err, setErr] = useState('');

  // Form states
  const [userForm, setUserForm] = useState({
    fullName: '',
    username: '',
    email: '',
    password: '',
    phone: '',
    nip: '',
    specialization: '',
    nis: '',
    nisn: '',
    classId: '',
  });
  const [classForm, setClassForm] = useState({ name: '', gradeLevel: 'X', rombel: 'IPA 2', homeroomTeacherId: '' });
  const [promoteFrom, setPromoteFrom] = useState('');
  const [promoteTo, setPromoteTo] = useState('');
  const [subjectForm, setSubjectForm] = useState({ code: '', name: '', category: 'Umum' });
  const [assignForm, setAssignForm] = useState({ teacherId: '', subjectId: '', classId: '' });
  const [ayForm, setAyForm] = useState({ name: '2026/2027', curriculum: 'Kurikulum Merdeka Madrasah' });
  const [annForm, setAnnForm] = useState({ title: '', content: '', targetRole: 'all', isPinned: false });
  const [settingsForm, setSettingsForm] = useState<SchoolSettings>(settings);
  const [rejectNotes, setRejectNotes] = useState<Record<number, string>>({});

  useEffect(() => {
    setSettingsForm(settings);
  }, [settings]);

  const loadSectionData = async () => {
    setLoading(true);
    setErr('');
    try {
      if (section === 'dashboard') {
        const res = await apiRequest('/admin/dashboard');
        setDash(res);
      } else if (section === 'teachers' || section === 'students') {
        const role = section === 'teachers' ? 'guru' : 'siswa';
        const res = await apiRequest<{ users: any[] }>(`/admin/users?role=${role}`);
        setUsersList(res.users || []);
      } else if (section === 'ebooks' || section === 'approvals') {
        const res = await apiRequest<{ ebooks: EbookSummary[] }>('/ebooks');
        setEbooksList(res.ebooks || []);
      } else if (section === 'announcements') {
        const res = await apiRequest<{ announcements: any[] }>('/announcements');
        setAnnouncementsList(res.announcements || []);
      } else if (section === 'reports') {
        const [dRes, lRes] = await Promise.all([
          apiRequest('/admin/dashboard'),
          apiRequest<{ logs: any[] }>('/admin/logs'),
        ]);
        setDash(dRes);
        setLogsList(lRes.logs || []);
      }
    } catch (e: any) {
      setErr(e.message);
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    setMsg('');
    loadSectionData();
  }, [section]);

  // ---------------- DASHBOARD ADMIN ----------------
  if (section === 'dashboard') {
    const kpis = dash?.kpis || {};
    const kpiCards = [
      { label: 'Total Siswa', value: kpis.students ?? 0 },
      { label: 'Total Guru', value: kpis.teachers ?? 0 },
      { label: 'Jumlah Kelas', value: kpis.classes ?? 0 },
      { label: 'Mata Pelajaran', value: kpis.subjects ?? 0 },
      { label: 'Koleksi E-Book', value: kpis.ebooks ?? 0 },
      { label: 'Pengguna Aktif', value: kpis.activeUsers ?? 0 },
    ];

    return (
      <div className="space-y-6">
        <div>
          <h2 className="text-xl font-bold text-slate-900 dark:text-white">
            Ringkasan Sistem {settings.schoolName}
          </h2>
          <p className="text-sm text-slate-500 dark:text-slate-400">
            Pantau statistik pengguna, progres literasi digital, hasil evaluasi, dan persetujuan materi secara real-time.
          </p>
        </div>

        <div className="grid grid-cols-2 md:grid-cols-3 lg:grid-cols-6 gap-3.5">
          {kpiCards.map((c) => (
            <div
              key={c.label}
              className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-[#111B18] p-4"
            >
              <p className="text-xs text-slate-500 dark:text-slate-400">{c.label}</p>
              <p className="mt-1.5 text-2xl font-bold font-mono-num text-slate-900 dark:text-white">
                {c.value}
              </p>
            </div>
          ))}
        </div>

        <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
          <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-[#111B18] p-5">
            <div className="flex items-center justify-between mb-4">
              <div>
                <h3 className="text-sm font-bold">Statistik Aktivitas Membaca E-Book</h3>
                <p className="text-xs text-slate-500">
                  Rata-rata ketuntasan baca: <strong className="font-mono-num">{kpis.avgReadPercent ?? 0}%</strong>
                </p>
              </div>
            </div>
            <div className="h-64 w-full">
              <ResponsiveContainer width="100%" height="100%">
                <BarChart data={dash?.readingChart || []} margin={{ bottom: 12 }}>
                  <CartesianGrid strokeDasharray="3 3" strokeOpacity={0.15} />
                  <XAxis
                    dataKey="judul"
                    interval={0}
                    tick={{ fontSize: 10 }}
                    tickFormatter={(v: string) => (v && v.length > 14 ? `${v.slice(0, 14)}…` : v)}
                  />
                  <YAxis tick={{ fontSize: 11 }} />
                  <Tooltip />
                  <Bar dataKey="pembaca" name="Jumlah Pembaca" fill="#047857" radius={[6, 6, 0, 0]} />
                </BarChart>
              </ResponsiveContainer>
            </div>
          </div>

          <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-[#111B18] p-5">
            <div className="flex items-center justify-between mb-4">
              <div>
                <h3 className="text-sm font-bold">Statistik Hasil Pembelajaran per Mapel</h3>
                <p className="text-xs text-slate-500">
                  Rata-rata nilai evaluasi madrasah: <strong className="font-mono-num">{kpis.avgScore ?? 0}</strong>
                </p>
              </div>
            </div>
            <div className="h-64 w-full">
              <ResponsiveContainer width="100%" height="100%">
                <BarChart data={dash?.learningChart || []} margin={{ bottom: 12 }}>
                  <CartesianGrid strokeDasharray="3 3" strokeOpacity={0.15} />
                  <XAxis dataKey="subject" interval={0} tick={{ fontSize: 11 }} />
                  <YAxis domain={[0, 100]} tick={{ fontSize: 11 }} />
                  <Tooltip />
                  <Bar dataKey="rataNilai" name="Rata-rata Nilai" fill="#C99A3E" radius={[6, 6, 0, 0]} />
                </BarChart>
              </ResponsiveContainer>
            </div>
          </div>
        </div>

        <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-[#111B18] p-5">
          <h3 className="text-sm font-bold mb-3">Riwayat Aktivitas Terbaru</h3>
          <div className="divide-y divide-slate-100 dark:divide-slate-800">
            {(dash?.recentLogs || []).map((log: any) => (
              <div key={log.id} className="py-2.5 flex flex-wrap items-center justify-between gap-2 text-xs">
                <div>
                  <span className="font-semibold text-slate-900 dark:text-white">
                    {log.actorName || 'Sistem'}
                  </span>{' '}
                  <span className="text-slate-600 dark:text-slate-300">— {log.details}</span>
                </div>
                <span className="text-slate-400 font-mono-num">
                  {new Date(log.createdAt).toLocaleString('id-ID')}
                </span>
              </div>
            ))}
          </div>
        </div>
      </div>
    );
  }

  // ---------------- DATA GURU & DATA SISWA ----------------
  if (section === 'teachers' || section === 'students') {
    const isTeacher = section === 'teachers';

    const handleCreateUser = async (e: React.FormEvent) => {
      e.preventDefault();
      setErr('');
      setMsg('');
      try {
        const res = await apiRequest<{ message: string }>('/admin/users', {
          method: 'POST',
          body: {
            role: isTeacher ? 'guru' : 'siswa',
            ...userForm,
            username: isTeacher ? userForm.username : userForm.nis || userForm.username,
            password: userForm.password || 'madrasah123',
          },
        });
        setMsg(res.message);
        setUserForm({
          fullName: '',
          username: '',
          email: '',
          password: '',
          phone: '',
          nip: '',
          specialization: '',
          nis: '',
          nisn: '',
          classId: '',
        });
        loadSectionData();
        onRefreshAcademic();
      } catch (e: any) {
        setErr(e.message);
      }
    };

    const handleCsvImport = async (file: File) => {
      const text = await file.text();
      const rows = parseCsv(text);
      if (rows.length === 0) {
        setErr('Format CSV kosong atau tidak memiliki header (nama, username/nis, email, kelas).');
        return;
      }
      try {
        const res = await apiRequest<{ message: string }>('/admin/users/import', {
          method: 'POST',
          body: { role: isTeacher ? 'guru' : 'siswa', rows },
        });
        setMsg(res.message);
        loadSectionData();
      } catch (e: any) {
        setErr(e.message);
      }
    };

    const handleExportUsers = () => {
      const headers = isTeacher
        ? ['Nama Lengkap', 'Username', 'Email', 'NIP', 'Spesialisasi', 'Status']
        : ['Nama Lengkap', 'NIS', 'NISN', 'Kelas', 'Email', 'Status'];
      const rows = usersList.map((u) =>
        isTeacher
          ? [u.fullName, u.username, u.email, u.nip, u.specialization, u.isActive ? 'Aktif' : 'Nonaktif']
          : [u.fullName, u.nis, u.nisn, u.className, u.email, u.isActive ? 'Aktif' : 'Nonaktif']
      );
      downloadCsvFile(`data-${isTeacher ? 'guru' : 'siswa'}-ma-mh.csv`, headers, rows);
    };

    return (
      <div className="space-y-6">
        <div className="flex flex-wrap items-center justify-between gap-4">
          <div>
            <h2 className="text-xl font-bold">{isTeacher ? 'Manajemen Data Guru' : 'Manajemen Data Siswa'}</h2>
            <p className="text-sm text-slate-500">
              Tambah, edit, nonaktifkan, reset kata sandi, serta impor/ekspor data massal format Excel/CSV.
            </p>
          </div>
          <div className="flex flex-wrap items-center gap-2">
            <label className="inline-flex items-center gap-1.5 rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900 px-3.5 py-2 text-xs font-semibold cursor-pointer hover:bg-slate-50 dark:hover:bg-slate-800">
              <Upload className="h-3.5 w-3.5" />
              Import CSV / Excel
              <input
                type="file"
                accept=".csv,.txt"
                className="hidden"
                onChange={(e) => e.target.files?.[0] && handleCsvImport(e.target.files[0])}
              />
            </label>
            <button
              type="button"
              onClick={handleExportUsers}
              className="inline-flex items-center gap-1.5 rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900 px-3.5 py-2 text-xs font-semibold hover:bg-slate-50 dark:hover:bg-slate-800"
            >
              <Download className="h-3.5 w-3.5" />
              Export CSV
            </button>
          </div>
        </div>

        {err && <div className="rounded-lg border border-red-200 bg-red-50 px-4 py-3 text-sm text-red-700">{err}</div>}
        {msg && <div className="rounded-lg border border-emerald-200 bg-emerald-50 dark:bg-emerald-950/50 px-4 py-3 text-sm text-emerald-800 dark:text-emerald-200">{msg}</div>}

        <form
          onSubmit={handleCreateUser}
          className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-[#111B18] p-5 space-y-3"
        >
          <h3 className="text-sm font-bold">Tambah Akun {isTeacher ? 'Guru' : 'Siswa'} Baru</h3>
          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3">
            <input
              type="text"
              required
              placeholder="Nama Lengkap"
              value={userForm.fullName}
              onChange={(e) => setUserForm((p) => ({ ...p, fullName: e.target.value }))}
              className="rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900 px-3 py-2 text-sm"
            />
            <input
              type="email"
              required
              placeholder="Email Madrasah"
              value={userForm.email}
              onChange={(e) => setUserForm((p) => ({ ...p, email: e.target.value }))}
              className="rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900 px-3 py-2 text-sm"
            />
            {isTeacher ? (
              <>
                <input
                  type="text"
                  required
                  placeholder="Username Login Guru"
                  value={userForm.username}
                  onChange={(e) => setUserForm((p) => ({ ...p, username: e.target.value }))}
                  className="rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900 px-3 py-2 text-sm"
                />
                <input
                  type="text"
                  placeholder="NIP / NUPTK"
                  value={userForm.nip}
                  onChange={(e) => setUserForm((p) => ({ ...p, nip: e.target.value }))}
                  className="rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900 px-3 py-2 text-sm"
                />
              </>
            ) : (
              <>
                <input
                  type="text"
                  required
                  placeholder="NIS (Username Siswa)"
                  value={userForm.nis}
                  onChange={(e) => setUserForm((p) => ({ ...p, nis: e.target.value }))}
                  className="rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900 px-3 py-2 text-sm"
                />
                <input
                  type="text"
                  required
                  placeholder="NISN"
                  value={userForm.nisn}
                  onChange={(e) => setUserForm((p) => ({ ...p, nisn: e.target.value }))}
                  className="rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900 px-3 py-2 text-sm"
                />
              </>
            )}
            <input
              type="password"
              placeholder="Kata Sandi Awal (default: madrasah123)"
              value={userForm.password}
              onChange={(e) => setUserForm((p) => ({ ...p, password: e.target.value }))}
              className="rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900 px-3 py-2 text-sm"
            />
            {!isTeacher ? (
              <select
                value={userForm.classId}
                onChange={(e) => setUserForm((p) => ({ ...p, classId: e.target.value }))}
                className="rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900 px-3 py-2 text-sm"
              >
                <option value="">-- Pilih Kelas --</option>
                {(academic?.classes || []).map((c) => (
                  <option key={c.id} value={c.id}>
                    {c.name}
                  </option>
                ))}
              </select>
            ) : (
              <input
                type="text"
                placeholder="Bidang / Spesialisasi"
                value={userForm.specialization}
                onChange={(e) => setUserForm((p) => ({ ...p, specialization: e.target.value }))}
                className="rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900 px-3 py-2 text-sm"
              />
            )}
            <button
              type="submit"
              className="inline-flex items-center justify-center gap-1.5 rounded-lg bg-emerald-700 px-4 py-2 text-sm font-semibold text-white hover:bg-emerald-800"
            >
              <Plus className="h-4 w-4" /> Tambah {isTeacher ? 'Guru' : 'Siswa'}
            </button>
          </div>
        </form>

        <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-[#111B18] overflow-hidden">
          <div className="overflow-x-auto">
            <table className="w-full text-sm text-left">
              <thead className="bg-slate-50 dark:bg-slate-900/70 text-xs text-slate-500 border-b border-slate-200 dark:border-slate-800">
                <tr>
                  <th className="px-4 py-3">Nama & Email</th>
                  <th className="px-4 py-3">{isTeacher ? 'Username / NIP' : 'NIS / NISN'}</th>
                  <th className="px-4 py-3">{isTeacher ? 'Bidang' : 'Kelas'}</th>
                  <th className="px-4 py-3">Status</th>
                  <th className="px-4 py-3 text-right">Aksi</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100 dark:divide-slate-800">
                {loading ? (
                  <tr>
                    <td colSpan={5} className="px-4 py-8 text-center text-slate-500">
                      Memuat data...
                    </td>
                  </tr>
                ) : (
                  usersList.map((u) => (
                    <tr key={u.id} className="hover:bg-slate-50/70 dark:hover:bg-slate-900/40">
                      <td className="px-4 py-3">
                        <p className="font-semibold text-slate-900 dark:text-white">{u.fullName}</p>
                        <p className="text-xs text-slate-500">{u.email}</p>
                      </td>
                      <td className="px-4 py-3 font-mono-num text-xs">
                        {isTeacher ? `${u.username} · ${u.nip || '-'}` : `${u.nis} · ${u.nisn}`}
                      </td>
                      <td className="px-4 py-3 text-xs">{isTeacher ? u.specialization || '-' : u.className}</td>
                      <td className="px-4 py-3 text-xs font-semibold">
                        <span className={u.isActive ? 'text-emerald-700 dark:text-emerald-400' : 'text-red-600'}>
                          {u.isActive ? 'Aktif' : 'Nonaktif'}
                        </span>
                      </td>
                      <td className="px-4 py-3 text-right">
                        <div className="inline-flex items-center gap-2 text-xs">
                          <button
                            type="button"
                            onClick={async () => {
                              await apiRequest(`/admin/users/${u.id}`, {
                                method: 'PATCH',
                                body: { isActive: !u.isActive },
                              });
                              loadSectionData();
                            }}
                            className="font-medium text-slate-600 dark:text-slate-300 hover:underline"
                          >
                            {u.isActive ? 'Nonaktifkan' : 'Aktifkan'}
                          </button>
                          <button
                            type="button"
                            onClick={async () => {
                              const res = await apiRequest<{ message: string }>(
                                `/admin/users/${u.id}/reset-password`,
                                { method: 'POST', body: { newPassword: 'madrasah123' } }
                              );
                              setMsg(res.message);
                            }}
                            className="inline-flex items-center gap-1 font-medium text-amber-700 dark:text-amber-400 hover:underline"
                          >
                            <KeyRound className="h-3.5 w-3.5" /> Reset
                          </button>
                          <button
                            type="button"
                            aria-label={`Hapus ${u.fullName}`}
                            onClick={async () => {
                              await apiRequest(`/admin/users/${u.id}`, { method: 'DELETE' });
                              loadSectionData();
                            }}
                            className="text-red-600 hover:underline"
                          >
                            Hapus
                          </button>
                        </div>
                      </td>
                    </tr>
                  ))
                )}
              </tbody>
            </table>
          </div>
        </div>
      </div>
    );
  }

  // ---------------- DATA KELAS & KENAIKAN KELAS ----------------
  if (section === 'classes') {
    return (
      <div className="space-y-6">
        <div>
          <h2 className="text-xl font-bold">Manajemen Kelas & Rombongan Belajar</h2>
          <p className="text-sm text-slate-500">Kelola kelas X, XI, XII, wali kelas, dan proses kenaikan kelas siswa.</p>
        </div>
        {msg && <div className="rounded-lg border border-emerald-200 bg-emerald-50 dark:bg-emerald-950/50 px-4 py-3 text-sm text-emerald-800 dark:text-emerald-200">{msg}</div>}
        {err && <div className="rounded-lg border border-red-200 bg-red-50 px-4 py-3 text-sm text-red-700">{err}</div>}

        <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
          <form
            onSubmit={async (e) => {
              e.preventDefault();
              try {
                const res = await apiRequest<{ message: string }>('/admin/classes', {
                  method: 'POST',
                  body: classForm,
                });
                setMsg(res.message);
                setClassForm({ name: '', gradeLevel: 'X', rombel: 'IPA 2', homeroomTeacherId: '' });
                onRefreshAcademic();
              } catch (e: any) {
                setErr(e.message);
              }
            }}
            className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-[#111B18] p-5 space-y-3"
          >
            <h3 className="text-sm font-bold">Tambah Rombongan Belajar</h3>
            <div className="grid grid-cols-2 gap-3">
              <input
                type="text"
                required
                placeholder="Nama Kelas (mis. X IPA 2)"
                value={classForm.name}
                onChange={(e) => setClassForm((p) => ({ ...p, name: e.target.value }))}
                className="rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900 px-3 py-2 text-sm"
              />
              <select
                value={classForm.gradeLevel}
                onChange={(e) => setClassForm((p) => ({ ...p, gradeLevel: e.target.value }))}
                className="rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900 px-3 py-2 text-sm"
              >
                <option value="X">Tingkat X</option>
                <option value="XI">Tingkat XI</option>
                <option value="XII">Tingkat XII</option>
              </select>
              <input
                type="text"
                placeholder="Rombel (IPA/IPS/Keagamaan)"
                value={classForm.rombel}
                onChange={(e) => setClassForm((p) => ({ ...p, rombel: e.target.value }))}
                className="rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900 px-3 py-2 text-sm"
              />
              <select
                value={classForm.homeroomTeacherId}
                onChange={(e) => setClassForm((p) => ({ ...p, homeroomTeacherId: e.target.value }))}
                className="rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900 px-3 py-2 text-sm"
              >
                <option value="">-- Wali Kelas --</option>
                {(academic?.teachersList || []).map((t) => (
                  <option key={t.userId} value={t.userId}>
                    {t.fullName}
                  </option>
                ))}
              </select>
            </div>
            <button
              type="submit"
              className="rounded-lg bg-emerald-700 px-4 py-2 text-xs font-semibold text-white hover:bg-emerald-800"
            >
              Simpan Kelas
            </button>
          </form>

          <form
            onSubmit={async (e) => {
              e.preventDefault();
              try {
                const res = await apiRequest<{ message: string }>('/admin/classes/promote', {
                  method: 'POST',
                  body: { fromClassId: promoteFrom, toClassId: promoteTo || null },
                });
                setMsg(res.message);
                onRefreshAcademic();
              } catch (e: any) {
                setErr(e.message);
              }
            }}
            className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-[#111B18] p-5 space-y-3"
          >
            <h3 className="text-sm font-bold">Proses Kenaikan Kelas Siswa</h3>
            <p className="text-xs text-slate-500">
              Pindahkan seluruh anggota kelas ke kelas tingkat berikutnya (atau kelulusan untuk tingkat XII).
            </p>
            <div className="grid grid-cols-2 gap-3">
              <select
                required
                value={promoteFrom}
                onChange={(e) => setPromoteFrom(e.target.value)}
                className="rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900 px-3 py-2 text-sm"
              >
                <option value="">Kelas Asal</option>
                {(academic?.classes || []).map((c) => (
                  <option key={c.id} value={c.id}>
                    {c.name} (Tingkat {c.gradeLevel})
                  </option>
                ))}
              </select>
              <select
                value={promoteTo}
                onChange={(e) => setPromoteTo(e.target.value)}
                className="rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900 px-3 py-2 text-sm"
              >
                <option value="">Kelas Tujuan / Lulus</option>
                {(academic?.classes || []).map((c) => (
                  <option key={c.id} value={c.id}>
                    {c.name}
                  </option>
                ))}
              </select>
            </div>
            <button
              type="submit"
              className="rounded-lg bg-amber-600 px-4 py-2 text-xs font-semibold text-white hover:bg-amber-700"
            >
              Proses Kenaikan Kelas
            </button>
          </form>
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-4">
          {(academic?.classes || []).map((cls) => (
            <div
              key={cls.id}
              className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-[#111B18] p-4 flex items-center justify-between"
            >
              <div>
                <p className="text-base font-bold">{cls.name}</p>
                <p className="text-xs text-slate-500">
                  Tingkat {cls.gradeLevel} · Wali: {cls.homeroomName || 'Belum ditentukan'}
                </p>
              </div>
              <button
                type="button"
                aria-label={`Hapus kelas ${cls.name}`}
                onClick={async () => {
                  await apiRequest(`/admin/classes/${cls.id}`, { method: 'DELETE' });
                  onRefreshAcademic();
                }}
                className="p-2 text-slate-400 hover:text-red-600"
              >
                <Trash2 className="h-4 w-4" />
              </button>
            </div>
          ))}
        </div>
      </div>
    );
  }

  // ---------------- MATA PELAJARAN & GURU PENGAMPU ----------------
  if (section === 'subjects') {
    return (
      <div className="space-y-6">
        <div>
          <h2 className="text-xl font-bold">Mata Pelajaran & Guru Pengampu</h2>
          <p className="text-sm text-slate-500">
            Kelola 20+ mata pelajaran Madrasah Aliyah dan tetapkan penugasan guru pengampu per kelas.
          </p>
        </div>
        {msg && <div className="rounded-lg border border-emerald-200 bg-emerald-50 dark:bg-emerald-950/50 px-4 py-3 text-sm text-emerald-800 dark:text-emerald-200">{msg}</div>}

        <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
          <form
            onSubmit={async (e) => {
              e.preventDefault();
              const res = await apiRequest<{ message: string }>('/admin/subjects', {
                method: 'POST',
                body: subjectForm,
              });
              setMsg(res.message);
              setSubjectForm({ code: '', name: '', category: 'Umum' });
              onRefreshAcademic();
            }}
            className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-[#111B18] p-5 space-y-3"
          >
            <h3 className="text-sm font-bold">Tambah Mata Pelajaran</h3>
            <div className="grid grid-cols-3 gap-2.5">
              <input
                type="text"
                required
                placeholder="Kode (mis. TRJ)"
                value={subjectForm.code}
                onChange={(e) => setSubjectForm((p) => ({ ...p, code: e.target.value }))}
                className="rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900 px-3 py-2 text-sm"
              />
              <input
                type="text"
                required
                placeholder="Nama Mata Pelajaran"
                value={subjectForm.name}
                onChange={(e) => setSubjectForm((p) => ({ ...p, name: e.target.value }))}
                className="col-span-2 rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900 px-3 py-2 text-sm"
              />
            </div>
            <div className="flex items-center gap-3">
              <select
                value={subjectForm.category}
                onChange={(e) => setSubjectForm((p) => ({ ...p, category: e.target.value }))}
                className="flex-1 rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900 px-3 py-2 text-sm"
              >
                <option value="PAI & Bahasa Arab">PAI & Bahasa Arab</option>
                <option value="Umum">Umum</option>
                <option value="MIPA">MIPA</option>
                <option value="IPS">IPS</option>
                <option value="Keterampilan & Mulok">Keterampilan & Mulok</option>
              </select>
              <button
                type="submit"
                className="rounded-lg bg-emerald-700 px-4 py-2 text-xs font-semibold text-white hover:bg-emerald-800"
              >
                Tambah Mapel
              </button>
            </div>
          </form>

          <form
            onSubmit={async (e) => {
              e.preventDefault();
              const res = await apiRequest<{ message: string }>('/admin/teacher-assignments', {
                method: 'POST',
                body: assignForm,
              });
              setMsg(res.message);
              onRefreshAcademic();
            }}
            className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-[#111B18] p-5 space-y-3"
          >
            <h3 className="text-sm font-bold">Tetapkan Guru Pengampu</h3>
            <div className="grid grid-cols-1 sm:grid-cols-3 gap-2.5">
              <select
                required
                value={assignForm.teacherId}
                onChange={(e) => setAssignForm((p) => ({ ...p, teacherId: e.target.value }))}
                className="rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900 px-3 py-2 text-xs"
              >
                <option value="">Pilih Guru</option>
                {(academic?.teachersList || []).map((t) => (
                  <option key={t.teacherId} value={t.teacherId}>
                    {t.fullName}
                  </option>
                ))}
              </select>
              <select
                required
                value={assignForm.subjectId}
                onChange={(e) => setAssignForm((p) => ({ ...p, subjectId: e.target.value }))}
                className="rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900 px-3 py-2 text-xs"
              >
                <option value="">Pilih Mapel</option>
                {(academic?.subjects || []).map((s) => (
                  <option key={s.id} value={s.id}>
                    {s.name}
                  </option>
                ))}
              </select>
              <select
                required
                value={assignForm.classId}
                onChange={(e) => setAssignForm((p) => ({ ...p, classId: e.target.value }))}
                className="rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900 px-3 py-2 text-xs"
              >
                <option value="">Pilih Kelas</option>
                {(academic?.classes || []).map((c) => (
                  <option key={c.id} value={c.id}>
                    {c.name}
                  </option>
                ))}
              </select>
            </div>
            <button
              type="submit"
              className="rounded-lg bg-emerald-700 px-4 py-2 text-xs font-semibold text-white hover:bg-emerald-800"
            >
              Tetapkan Penugasan
            </button>
          </form>
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3">
          {(academic?.subjects || []).map((s) => (
            <div
              key={s.id}
              className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-[#111B18] p-4 flex items-center justify-between gap-2"
            >
              <div className="min-w-0">
                <p className="text-xs font-mono-num text-emerald-700 dark:text-emerald-400 font-semibold">
                  {s.code} · {s.category}
                </p>
                <p className="text-sm font-bold truncate mt-0.5">{s.name}</p>
              </div>
              <button
                type="button"
                aria-label={`Hapus ${s.name}`}
                onClick={async () => {
                  await apiRequest(`/admin/subjects/${s.id}`, { method: 'DELETE' });
                  onRefreshAcademic();
                }}
                className="text-slate-400 hover:text-red-600 p-1"
              >
                <Trash2 className="h-3.5 w-3.5" />
              </button>
            </div>
          ))}
        </div>
      </div>
    );
  }

  // ---------------- TAHUN AJARAN & SEMESTER ----------------
  if (section === 'academic-years') {
    return (
      <div className="space-y-6">
        <div>
          <h2 className="text-xl font-bold">Tahun Ajaran, Semester & Kurikulum</h2>
          <p className="text-sm text-slate-500">Atur periode akademik aktif serta standar kurikulum madrasah.</p>
        </div>
        {msg && <div className="rounded-lg border border-emerald-200 bg-emerald-50 dark:bg-emerald-950/50 px-4 py-3 text-sm text-emerald-800 dark:text-emerald-200">{msg}</div>}

        <form
          onSubmit={async (e) => {
            e.preventDefault();
            const res = await apiRequest<{ message: string }>('/admin/academic-years', {
              method: 'POST',
              body: ayForm,
            });
            setMsg(res.message);
            onRefreshAcademic();
          }}
          className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-[#111B18] p-5 flex flex-wrap gap-3 items-end"
        >
          <div className="flex-1 min-w-[180px]">
            <label className="block text-xs font-semibold mb-1">Tahun Ajaran</label>
            <input
              type="text"
              required
              value={ayForm.name}
              onChange={(e) => setAyForm((p) => ({ ...p, name: e.target.value }))}
              className="w-full rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900 px-3 py-2 text-sm"
            />
          </div>
          <div className="flex-1 min-w-[220px]">
            <label className="block text-xs font-semibold mb-1">Kurikulum Madrasah</label>
            <input
              type="text"
              required
              value={ayForm.curriculum}
              onChange={(e) => setAyForm((p) => ({ ...p, curriculum: e.target.value }))}
              className="w-full rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900 px-3 py-2 text-sm"
            />
          </div>
          <button
            type="submit"
            className="rounded-lg bg-emerald-700 px-4 py-2 text-sm font-semibold text-white hover:bg-emerald-800"
          >
            Tambah Tahun Ajaran
          </button>
        </form>

        <div className="space-y-3">
          {(academic?.academicYears || []).map((ay) => {
            const sems = (academic?.semesters || []).filter((s) => s.academicYearId === ay.id);
            return (
              <div
                key={ay.id}
                className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-[#111B18] p-5 flex flex-wrap items-center justify-between gap-4"
              >
                <div>
                  <p className="text-base font-bold">
                    Tahun Ajaran {ay.name}{' '}
                    {ay.isActive && (
                      <span className="text-xs font-semibold text-emerald-700 dark:text-emerald-400">
                        · Aktif
                      </span>
                    )}
                  </p>
                  <p className="text-xs text-slate-500">{ay.curriculum}</p>
                </div>
                <div className="flex flex-wrap items-center gap-2">
                  {sems.map((sem) => (
                    <button
                      key={sem.id}
                      type="button"
                      onClick={async () => {
                        await apiRequest(`/admin/semesters/${sem.id}/activate`, { method: 'PATCH' });
                        onRefreshAcademic();
                      }}
                      className={`rounded-lg px-3 py-1.5 text-xs font-semibold border ${
                        sem.isActive
                          ? 'border-emerald-700 bg-emerald-700 text-white'
                          : 'border-slate-300 dark:border-slate-700'
                      }`}
                    >
                      Semester {sem.name} {sem.isActive ? '(Aktif)' : ''}
                    </button>
                  ))}
                  {!ay.isActive && (
                    <button
                      type="button"
                      onClick={async () => {
                        await apiRequest(`/admin/academic-years/${ay.id}/activate`, { method: 'PATCH' });
                        onRefreshAcademic();
                      }}
                      className="rounded-lg border border-emerald-700 text-emerald-700 dark:text-emerald-300 px-3 py-1.5 text-xs font-semibold"
                    >
                      Aktifkan Tahun Ini
                    </button>
                  )}
                </div>
              </div>
            );
          })}
        </div>
      </div>
    );
  }

  // ---------------- MANAJEMEN E-BOOK & PERSETUJUAN MATERI ----------------
  if (section === 'ebooks' || section === 'approvals') {
    const isApprovals = section === 'approvals';
    const items = isApprovals
      ? ebooksList.filter((e) => e.status === 'pending')
      : ebooksList;

    return (
      <div className="space-y-6">
        <div className="flex flex-wrap items-center justify-between gap-4">
          <div>
            <h2 className="text-xl font-bold">
              {isApprovals ? 'Persetujuan Publikasi E-Book Guru' : 'Manajemen Koleksi E-Book'}
            </h2>
            <p className="text-sm text-slate-500">
              {isApprovals
                ? 'Tinjau pratinjau e-book yang diajukan guru sebelum dipublikasikan ke siswa.'
                : 'Kelola e-book interaktif, PDF, EPUB, status publikasi, arsip, serta izin unduh.'}
            </p>
          </div>
          {!isApprovals && (
            <button
              type="button"
              onClick={onCreateNewEbook}
              className="inline-flex items-center gap-1.5 rounded-lg bg-emerald-700 px-4 py-2 text-xs font-semibold text-white hover:bg-emerald-800"
            >
              <Plus className="h-4 w-4" /> Buat / Unggah E-Book
            </button>
          )}
        </div>

        {msg && <div className="rounded-lg border border-emerald-200 bg-emerald-50 dark:bg-emerald-950/50 px-4 py-3 text-sm text-emerald-800 dark:text-emerald-200">{msg}</div>}

        {items.length === 0 ? (
          <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-[#111B18] p-10 text-center text-sm text-slate-500">
            {isApprovals
              ? 'Tidak ada pengajuan e-book yang menunggu persetujuan saat ini.'
              : 'Belum ada koleksi e-book.'}
          </div>
        ) : (
          <div className="space-y-3">
            {items.map((eb) => (
              <div
                key={eb.id}
                className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-[#111B18] p-4 flex flex-col md:flex-row md:items-center justify-between gap-4"
              >
                <div className="flex items-start gap-4 min-w-0">
                  <img
                    src={eb.coverUrl || '/src/assets/images/cover_alquran_hadis_1796047957623.jpg'}
                    alt={eb.title}
                    referrerPolicy="no-referrer"
                    className="h-20 w-14 rounded-lg object-cover border border-slate-200 dark:border-slate-700 shrink-0"
                  />
                  <div className="min-w-0 space-y-1">
                    <div className="flex flex-wrap items-center gap-2 text-xs text-slate-500">
                      <span className="font-semibold text-emerald-700 dark:text-emerald-400">
                        {eb.subjectName}
                      </span>
                      <span>·</span>
                      <span>Kelas {eb.gradeLevel}</span>
                      <span>·</span>
                      <span className="uppercase font-mono-num">{eb.format}</span>
                      <span>·</span>
                      <span className="font-semibold capitalize">{eb.status}</span>
                    </div>
                    <h3 className="text-sm font-bold text-slate-900 dark:text-white">{eb.title}</h3>
                    <p className="text-xs text-slate-500">
                      Penulis: {eb.authorName} · Dibaca {eb.readCount}× · Unduh:{' '}
                      {eb.allowDownload ? 'Diizinkan' : 'Dinonaktifkan'}
                    </p>
                  </div>
                </div>

                <div className="flex flex-wrap items-center gap-2 shrink-0">
                  <button
                    type="button"
                    onClick={() => onOpenReader(eb.id)}
                    className="inline-flex items-center gap-1 rounded-lg border border-slate-300 dark:border-slate-700 px-3 py-1.5 text-xs font-medium hover:bg-slate-50 dark:hover:bg-slate-800"
                  >
                    <Eye className="h-3.5 w-3.5" /> Pratinjau
                  </button>
                  {isApprovals ? (
                    <>
                      <input
                        type="text"
                        placeholder="Catatan revisi (jika tolak)"
                        value={rejectNotes[eb.id] || ''}
                        onChange={(e) => setRejectNotes((p) => ({ ...p, [eb.id]: e.target.value }))}
                        className="rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900 px-2.5 py-1.5 text-xs w-44"
                      />
                      <button
                        type="button"
                        onClick={async () => {
                          await apiRequest(`/ebooks/${eb.id}`, {
                            method: 'PATCH',
                            body: { status: 'published' },
                          });
                          setMsg(`E-Book "${eb.title}" disetujui dan dipublikasikan.`);
                          loadSectionData();
                        }}
                        className="inline-flex items-center gap-1 rounded-lg bg-emerald-700 px-3 py-1.5 text-xs font-semibold text-white hover:bg-emerald-800"
                      >
                        <CheckCircle2 className="h-3.5 w-3.5" /> Setujui
                      </button>
                      <button
                        type="button"
                        onClick={async () => {
                          await apiRequest(`/ebooks/${eb.id}`, {
                            method: 'PATCH',
                            body: { status: 'rejected', reviewNotes: rejectNotes[eb.id] || 'Mohon lengkapi materi.' },
                          });
                          setMsg(`E-Book "${eb.title}" dikembalikan ke guru untuk revisi.`);
                          loadSectionData();
                        }}
                        className="inline-flex items-center gap-1 rounded-lg bg-red-600 px-3 py-1.5 text-xs font-semibold text-white hover:bg-red-700"
                      >
                        <XCircle className="h-3.5 w-3.5" /> Tolak
                      </button>
                    </>
                  ) : (
                    <>
                      <button
                        type="button"
                        onClick={() => onEditEbook(eb.id)}
                        className="rounded-lg border border-slate-300 dark:border-slate-700 px-3 py-1.5 text-xs font-medium"
                      >
                        Edit
                      </button>
                      <button
                        type="button"
                        onClick={async () => {
                          const next = eb.status === 'published' ? 'archived' : 'published';
                          await apiRequest(`/ebooks/${eb.id}`, {
                            method: 'PATCH',
                            body: { status: next },
                          });
                          loadSectionData();
                        }}
                        className="rounded-lg border border-emerald-700/40 text-emerald-700 dark:text-emerald-300 px-3 py-1.5 text-xs font-semibold"
                      >
                        {eb.status === 'published' ? 'Arsipkan' : 'Publikasikan'}
                      </button>
                      <button
                        type="button"
                        aria-label={`Hapus ${eb.title}`}
                        onClick={async () => {
                          await apiRequest(`/ebooks/${eb.id}`, { method: 'DELETE' });
                          loadSectionData();
                        }}
                        className="p-1.5 text-slate-400 hover:text-red-600"
                      >
                        <Trash2 className="h-4 w-4" />
                      </button>
                    </>
                  )}
                </div>
              </div>
            ))}
          </div>
        )}
      </div>
    );
  }

  // ---------------- LAPORAN, BACKUP/RESTORE & AUDIT LOGS ----------------
  if (section === 'reports') {
    const handleBackupDownload = async () => {
      const data = await apiRequest('/admin/backup');
      const blob = new Blob([JSON.stringify(data, null, 2)], { type: 'application/json' });
      const url = URL.createObjectURL(blob);
      const a = document.createElement('a');
      a.href = url;
      a.download = `backup-ma-mafatihul-huda-${new Date().toISOString().slice(0, 10)}.json`;
      a.click();
      URL.revokeObjectURL(url);
      setMsg('Berkas backup database JSON berhasil diunduh.');
      loadSectionData();
    };

    const handleRestoreUpload = async (file: File) => {
      try {
        const parsed = JSON.parse(await file.text());
        const res = await apiRequest<{ message: string }>('/admin/restore', {
          method: 'POST',
          body: parsed,
        });
        setMsg(res.message);
        loadSectionData();
      } catch (e: any) {
        setErr(e.message || 'File backup tidak valid.');
      }
    };

    return (
      <div className="space-y-6">
        <div className="flex flex-wrap items-center justify-between gap-4">
          <div>
            <h2 className="text-xl font-bold">Laporan, Backup Database & Log Aktivitas</h2>
            <p className="text-sm text-slate-500">
              Cadangkan data madrasah, pulihkan konfigurasi, dan audit seluruh aktivitas pengguna.
            </p>
          </div>
          <div className="flex items-center gap-2">
            <button
              type="button"
              onClick={handleBackupDownload}
              className="inline-flex items-center gap-1.5 rounded-lg bg-emerald-700 px-4 py-2 text-xs font-semibold text-white hover:bg-emerald-800"
            >
              <Download className="h-4 w-4" /> Backup Database (JSON)
            </button>
            <label className="inline-flex items-center gap-1.5 rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900 px-3.5 py-2 text-xs font-semibold cursor-pointer">
              <RefreshCw className="h-3.5 w-3.5" /> Restore Backup
              <input
                type="file"
                accept=".json"
                className="hidden"
                onChange={(e) => e.target.files?.[0] && handleRestoreUpload(e.target.files[0])}
              />
            </label>
          </div>
        </div>

        {msg && <div className="rounded-lg border border-emerald-200 bg-emerald-50 dark:bg-emerald-950/50 px-4 py-3 text-sm text-emerald-800 dark:text-emerald-200">{msg}</div>}
        {err && <div className="rounded-lg border border-red-200 bg-red-50 px-4 py-3 text-sm text-red-700">{err}</div>}

        <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-[#111B18] overflow-hidden">
          <div className="px-5 py-3.5 border-b border-slate-200 dark:border-slate-800 font-bold text-sm">
            Audit Log Aktivitas Pengguna ({logsList.length})
          </div>
          <div className="overflow-x-auto">
            <table className="w-full text-xs text-left">
              <thead className="bg-slate-50 dark:bg-slate-900/70 text-slate-500 border-b border-slate-200 dark:border-slate-800">
                <tr>
                  <th className="px-4 py-2.5">Waktu</th>
                  <th className="px-4 py-2.5">Pengguna</th>
                  <th className="px-4 py-2.5">Aksi</th>
                  <th className="px-4 py-2.5">Detail</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100 dark:divide-slate-800">
                {logsList.map((l) => (
                  <tr key={l.id}>
                    <td className="px-4 py-2.5 font-mono-num whitespace-nowrap text-slate-500">
                      {new Date(l.createdAt).toLocaleString('id-ID')}
                    </td>
                    <td className="px-4 py-2.5 font-semibold">{l.actorName || 'Sistem'}</td>
                    <td className="px-4 py-2.5 font-mono-num text-emerald-700 dark:text-emerald-400">
                      {l.action}
                    </td>
                    <td className="px-4 py-2.5">{l.details}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </div>
      </div>
    );
  }

  // ---------------- PENGUMUMAN ----------------
  if (section === 'announcements') {
    return (
      <div className="space-y-6">
        <div>
          <h2 className="text-xl font-bold">Manajemen Pengumuman Madrasah</h2>
          <p className="text-sm text-slate-500">Terbitkan informasi penting untuk seluruh warga madrasah atau peran tertentu.</p>
        </div>
        {msg && <div className="rounded-lg border border-emerald-200 bg-emerald-50 dark:bg-emerald-950/50 px-4 py-3 text-sm text-emerald-800 dark:text-emerald-200">{msg}</div>}

        <form
          onSubmit={async (e) => {
            e.preventDefault();
            const res = await apiRequest<{ message: string }>('/announcements', {
              method: 'POST',
              body: annForm,
            });
            setMsg(res.message);
            setAnnForm({ title: '', content: '', targetRole: 'all', isPinned: false });
            loadSectionData();
          }}
          className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-[#111B18] p-5 space-y-3"
        >
          <input
            type="text"
            required
            placeholder="Judul Pengumuman"
            value={annForm.title}
            onChange={(e) => setAnnForm((p) => ({ ...p, title: e.target.value }))}
            className="w-full rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900 px-3.5 py-2 text-sm"
          />
          <textarea
            rows={3}
            required
            placeholder="Isi pengumuman..."
            value={annForm.content}
            onChange={(e) => setAnnForm((p) => ({ ...p, content: e.target.value }))}
            className="w-full rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900 px-3.5 py-2 text-sm"
          />
          <div className="flex flex-wrap items-center justify-between gap-3">
            <div className="flex items-center gap-4">
              <select
                value={annForm.targetRole}
                onChange={(e) => setAnnForm((p) => ({ ...p, targetRole: e.target.value }))}
                className="rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900 px-3 py-1.5 text-xs"
              >
                <option value="all">Semua Pengguna</option>
                <option value="siswa">Khusus Siswa</option>
                <option value="guru">Khusus Guru</option>
              </select>
              <label className="inline-flex items-center gap-1.5 text-xs">
                <input
                  type="checkbox"
                  checked={annForm.isPinned}
                  onChange={(e) => setAnnForm((p) => ({ ...p, isPinned: e.target.checked }))}
                  className="accent-emerald-700"
                />
                Sematkan di atas
              </label>
            </div>
            <button
              type="submit"
              className="rounded-lg bg-emerald-700 px-4 py-2 text-xs font-semibold text-white hover:bg-emerald-800"
            >
              Terbitkan Pengumuman
            </button>
          </div>
        </form>

        <div className="space-y-3">
          {announcementsList.map((a) => (
            <div
              key={a.id}
              className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-[#111B18] p-4 flex items-start justify-between gap-4"
            >
              <div className="space-y-1">
                <p className="text-xs text-slate-500">
                  Target: {a.targetRole} · {new Date(a.createdAt).toLocaleDateString('id-ID')}
                </p>
                <h3 className="text-sm font-bold">{a.title}</h3>
                <p className="text-xs text-slate-600 dark:text-slate-300">{a.content}</p>
              </div>
              <button
                type="button"
                aria-label={`Hapus pengumuman ${a.title}`}
                onClick={async () => {
                  await apiRequest(`/announcements/${a.id}`, { method: 'DELETE' });
                  loadSectionData();
                }}
                className="p-1.5 text-slate-400 hover:text-red-600"
              >
                <Trash2 className="h-4 w-4" />
              </button>
            </div>
          ))}
        </div>
      </div>
    );
  }

  // ---------------- PENGATURAN APLIKASI ----------------
  if (section === 'settings') {
    const handleUploadBrand = async (file: File, field: 'logoUrl' | 'bannerUrl') => {
      const uploaded = await uploadFileToServer(file);
      setSettingsForm((p) => ({ ...p, [field]: uploaded.url }));
      setMsg('Gambar berhasil diunggah. Klik Simpan Pengaturan untuk menerapkan.');
    };

    return (
      <div className="max-w-3xl space-y-6">
        <div>
          <h2 className="text-xl font-bold">Pengaturan Identitas & Sistem Aplikasi</h2>
          <p className="text-sm text-slate-500">
            Ubah nama madrasah, logo, banner utama, batas ukuran upload, leaderboard, dan mode demo pengujian.
          </p>
        </div>

        {msg && <div className="rounded-lg border border-emerald-200 bg-emerald-50 dark:bg-emerald-950/50 px-4 py-3 text-sm text-emerald-800 dark:text-emerald-200">{msg}</div>}

        <form
          onSubmit={async (e) => {
            e.preventDefault();
            const res = await apiRequest<{ settings: SchoolSettings; message: string }>('/admin/settings', {
              method: 'PATCH',
              body: settingsForm,
            });
            onSettingsUpdated(res.settings);
            setMsg(res.message);
          }}
          className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-[#111B18] p-6 space-y-5"
        >
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
            <div>
              <label className="block text-xs font-semibold mb-1">Nama Aplikasi</label>
              <input
                type="text"
                value={settingsForm.appName}
                onChange={(e) => setSettingsForm((p) => ({ ...p, appName: e.target.value }))}
                className="w-full rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900 px-3.5 py-2 text-sm"
              />
            </div>
            <div>
              <label className="block text-xs font-semibold mb-1">Nama Madrasah / Instansi</label>
              <input
                type="text"
                value={settingsForm.schoolName}
                onChange={(e) => setSettingsForm((p) => ({ ...p, schoolName: e.target.value }))}
                className="w-full rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900 px-3.5 py-2 text-sm"
              />
            </div>
            <div className="sm:col-span-2">
              <label className="block text-xs font-semibold mb-1">Alamat Madrasah</label>
              <input
                type="text"
                value={settingsForm.address}
                onChange={(e) => setSettingsForm((p) => ({ ...p, address: e.target.value }))}
                className="w-full rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900 px-3.5 py-2 text-sm"
              />
            </div>
            <div>
              <label className="block text-xs font-semibold mb-1">Batas Ukuran Upload (MB)</label>
              <input
                type="number"
                min={1}
                max={100}
                value={settingsForm.maxUploadMb}
                onChange={(e) => setSettingsForm((p) => ({ ...p, maxUploadMb: Number(e.target.value) }))}
                className="w-full rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900 px-3.5 py-2 text-sm font-mono-num"
              />
            </div>
            <div>
              <label className="block text-xs font-semibold mb-1">Warna Utama Tema</label>
              <input
                type="color"
                value={settingsForm.primaryColor}
                onChange={(e) => setSettingsForm((p) => ({ ...p, primaryColor: e.target.value }))}
                className="h-10 w-24 rounded-lg border border-slate-300 dark:border-slate-700 p-1 bg-white"
              />
            </div>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4 pt-2 border-t border-slate-200 dark:border-slate-800">
            <div className="space-y-2">
              <p className="text-xs font-semibold">Logo Madrasah</p>
              <div className="flex items-center gap-3">
                <img
                  src={settingsForm.logoUrl}
                  alt="Logo"
                  referrerPolicy="no-referrer"
                  className="h-14 w-14 rounded-lg object-cover border border-slate-200 dark:border-slate-700"
                />
                <label className="rounded-lg border border-slate-300 dark:border-slate-700 px-3 py-1.5 text-xs font-medium cursor-pointer hover:bg-slate-50 dark:hover:bg-slate-800">
                  Ganti Logo
                  <input
                    type="file"
                    accept="image/*"
                    className="hidden"
                    onChange={(e) => e.target.files?.[0] && handleUploadBrand(e.target.files[0], 'logoUrl')}
                  />
                </label>
              </div>
            </div>

            <div className="space-y-2">
              <p className="text-xs font-semibold">Banner Halaman Utama</p>
              <div className="flex items-center gap-3">
                <img
                  src={settingsForm.bannerUrl}
                  alt="Banner"
                  referrerPolicy="no-referrer"
                  className="h-14 w-24 rounded-lg object-cover border border-slate-200 dark:border-slate-700"
                />
                <label className="rounded-lg border border-slate-300 dark:border-slate-700 px-3 py-1.5 text-xs font-medium cursor-pointer hover:bg-slate-50 dark:hover:bg-slate-800">
                  Ganti Banner
                  <input
                    type="file"
                    accept="image/*"
                    className="hidden"
                    onChange={(e) => e.target.files?.[0] && handleUploadBrand(e.target.files[0], 'bannerUrl')}
                  />
                </label>
              </div>
            </div>
          </div>

          <div className="space-y-2.5 pt-2 border-t border-slate-200 dark:border-slate-800 text-sm">
            <label className="flex items-center justify-between gap-4 cursor-pointer">
              <span>Aktifkan Leaderboard Nama Samaran (Gamifikasi Siswa)</span>
              <input
                type="checkbox"
                checked={settingsForm.leaderboardEnabled}
                onChange={(e) => setSettingsForm((p) => ({ ...p, leaderboardEnabled: e.target.checked }))}
                className="h-4 w-4 accent-emerald-700"
              />
            </label>
            <label className="flex items-center justify-between gap-4 cursor-pointer">
              <span>Aktifkan Asisten Belajar AI (Opsional)</span>
              <input
                type="checkbox"
                checked={settingsForm.aiAssistantEnabled}
                onChange={(e) => setSettingsForm((p) => ({ ...p, aiAssistantEnabled: e.target.checked }))}
                className="h-4 w-4 accent-emerald-700"
              />
            </label>
            <label className="flex items-center justify-between gap-4 cursor-pointer">
              <span>Tampilkan Akun Demo Pengujian di Halaman Login (Nonaktifkan untuk Produksi)</span>
              <input
                type="checkbox"
                checked={settingsForm.demoModeEnabled}
                onChange={(e) => setSettingsForm((p) => ({ ...p, demoModeEnabled: e.target.checked }))}
                className="h-4 w-4 accent-emerald-700"
              />
            </label>
          </div>

          <button
            type="submit"
            className="rounded-lg bg-emerald-700 px-5 py-2.5 text-sm font-semibold text-white hover:bg-emerald-800"
          >
            Simpan Semua Pengaturan
          </button>
        </form>
      </div>
    );
  }

  return null;
};
