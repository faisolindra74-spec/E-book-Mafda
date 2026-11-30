import React, { useEffect, useState } from 'react';
import { Download, Eye, Plus, Trash2 } from 'lucide-react';
import { apiRequest } from '../lib/api';
import { AcademicOverview, AuthUser, EbookSummary } from '../types/app';
import { downloadCsvFile } from '../utils/spreadsheet';

interface TeacherViewsProps {
  section: string;
  user: AuthUser;
  academic: AcademicOverview | null;
  onOpenReader: (ebookId: number) => void;
  onEditEbook: (ebookId: number) => void;
  onCreateNewEbook: () => void;
}

export const TeacherViews: React.FC<TeacherViewsProps> = ({
  section,
  user,
  academic,
  onOpenReader,
  onEditEbook,
  onCreateNewEbook,
}) => {
  const [dash, setDash] = useState<any>(null);
  const [ebooks, setEbooks] = useState<EbookSummary[]>([]);
  const [assignments, setAssignments] = useState<any[]>([]);
  const [grades, setGrades] = useState<any[]>([]);
  const [msg, setMsg] = useState('');
  const [err, setErr] = useState('');

  // Create assignment form
  const [asgForm, setAsgForm] = useState({
    title: '',
    description: '',
    subjectId: String(academic?.subjects[0]?.id || ''),
    classId: String(academic?.classes[0]?.id || ''),
    dueAt: new Date(Date.now() + 7 * 86400000).toISOString().slice(0, 10),
  });

  const loadData = async () => {
    setErr('');
    try {
      if (section === 'dashboard' || section === 'my-classes') {
        const res = await apiRequest('/teacher/dashboard');
        setDash(res);
      } else if (section === 'my-ebooks') {
        const res = await apiRequest<{ ebooks: EbookSummary[] }>('/ebooks');
        setEbooks((res.ebooks || []).filter((e) => e.authorId === user.id || user.role === 'admin'));
      } else if (section === 'assignments') {
        const res = await apiRequest<{ assignments: any[] }>('/assignments');
        setAssignments(res.assignments || []);
      } else if (section === 'student-grades') {
        const res = await apiRequest<{ grades: any[] }>('/grades');
        setGrades(res.grades || []);
      }
    } catch (e: any) {
      setErr(e.message);
    }
  };

  useEffect(() => {
    setMsg('');
    loadData();
  }, [section]);

  // ---------------- DASHBOARD GURU ----------------
  if (section === 'dashboard') {
    const kpis = dash?.kpis || {};
    const stats = [
      { label: 'Kelas Diajar', value: kpis.classesCount ?? 0 },
      { label: 'Total Siswa', value: kpis.studentsCount ?? 0 },
      { label: 'E-Book Dibuat', value: kpis.ebooksCount ?? 0 },
      { label: 'Jumlah Tugas', value: kpis.assignmentsCount ?? 0 },
      { label: 'Jumlah Kuis', value: kpis.quizzesCount ?? 0 },
      { label: 'Belum Diperiksa', value: kpis.ungradedCount ?? 0 },
    ];

    return (
      <div className="space-y-6">
        <div className="flex flex-wrap items-center justify-between gap-4">
          <div>
            <h2 className="text-xl font-bold">Assalamu’alaikum, {user.fullName}</h2>
            <p className="text-sm text-slate-500">
              Kelola e-book interaktif, evaluasi, tugas kelas, serta pantau perkembangan membaca siswa.
            </p>
          </div>
          <button
            type="button"
            onClick={onCreateNewEbook}
            className="inline-flex items-center gap-1.5 rounded-lg bg-emerald-700 px-4 py-2 text-xs font-semibold text-white hover:bg-emerald-800"
          >
            <Plus className="h-4 w-4" /> Buat E-Book Baru
          </button>
        </div>

        <div className="grid grid-cols-2 md:grid-cols-3 lg:grid-cols-6 gap-3.5">
          {stats.map((s) => (
            <div
              key={s.label}
              className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-[#111B18] p-4"
            >
              <p className="text-xs text-slate-500">{s.label}</p>
              <p className="mt-1.5 text-2xl font-bold font-mono-num">{s.value}</p>
            </div>
          ))}
        </div>

        <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
          <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-[#111B18] p-5 space-y-3">
            <h3 className="text-sm font-bold">Progres Membaca & Nilai Siswa</h3>
            <div className="divide-y divide-slate-100 dark:divide-slate-800">
              {(dash?.monitoring || []).map((m: any) => (
                <div key={m.userId} className="py-2.5 flex items-center justify-between gap-4 text-xs">
                  <div>
                    <p className="font-semibold text-slate-900 dark:text-white">{m.fullName}</p>
                    <p className="text-slate-500">
                      {m.className} · {m.totalReadMinutes} menit baca
                    </p>
                  </div>
                  <div className="text-right font-mono-num">
                    <p className="font-semibold text-emerald-700 dark:text-emerald-400">
                      Baca {m.avgReadPercent}%
                    </p>
                    <p className="text-slate-500">Nilai {m.avgScore}</p>
                  </div>
                </div>
              ))}
            </div>
          </div>

          <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-[#111B18] p-5 space-y-3">
            <h3 className="text-sm font-bold">Tugas Menunggu Pemeriksaan</h3>
            {(dash?.ungradedSubmissions || []).length === 0 ? (
              <p className="text-xs text-slate-500 py-4">Seluruh tugas siswa sudah diperiksa.</p>
            ) : (
              <div className="divide-y divide-slate-100 dark:divide-slate-800">
                {(dash?.ungradedSubmissions || []).map((sub: any) => (
                  <div key={sub.id} className="py-2.5 text-xs flex justify-between gap-2">
                    <div>
                      <p className="font-semibold">{sub.studentName}</p>
                      <p className="text-slate-500">{sub.assignmentTitle}</p>
                    </div>
                    <span className="text-amber-700 dark:text-amber-400 font-semibold">
                      Belum dinilai
                    </span>
                  </div>
                ))}
              </div>
            )}
          </div>
        </div>
      </div>
    );
  }

  // ---------------- KELAS SAYA (MONITORING SISWA) ----------------
  if (section === 'my-classes') {
    return (
      <div className="space-y-6">
        <div>
          <h2 className="text-xl font-bold">Monitoring Pembelajaran Siswa per Kelas</h2>
          <p className="text-sm text-slate-500">
            Pantau persentase penyelesaian bab, durasi membaca, nilai kuis, serta identifikasi siswa yang tertinggal.
          </p>
        </div>

        <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-[#111B18] overflow-hidden">
          <div className="overflow-x-auto">
            <table className="w-full text-sm text-left">
              <thead className="bg-slate-50 dark:bg-slate-900/70 text-xs text-slate-500 border-b border-slate-200 dark:border-slate-800">
                <tr>
                  <th className="px-4 py-3">Siswa</th>
                  <th className="px-4 py-3">Kelas</th>
                  <th className="px-4 py-3">Modul Dibaca</th>
                  <th className="px-4 py-3">Ketuntasan Baca</th>
                  <th className="px-4 py-3">Durasi Baca</th>
                  <th className="px-4 py-3">Rata-rata Nilai</th>
                  <th className="px-4 py-3">Status</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100 dark:divide-slate-800">
                {(dash?.monitoring || []).map((m: any) => (
                  <tr key={m.userId}>
                    <td className="px-4 py-3">
                      <p className="font-semibold">{m.fullName}</p>
                      <p className="text-xs text-slate-500 font-mono-num">NIS {m.nis}</p>
                    </td>
                    <td className="px-4 py-3 text-xs">{m.className}</td>
                    <td className="px-4 py-3 font-mono-num text-xs">{m.booksStarted} buku</td>
                    <td className="px-4 py-3 font-mono-num text-xs font-semibold">{m.avgReadPercent}%</td>
                    <td className="px-4 py-3 font-mono-num text-xs">{m.totalReadMinutes} menit</td>
                    <td className="px-4 py-3 font-mono-num text-xs font-semibold">{m.avgScore}</td>
                    <td className="px-4 py-3 text-xs font-semibold">
                      <span className={m.isBehind ? 'text-amber-700 dark:text-amber-400' : 'text-emerald-700 dark:text-emerald-400'}>
                        {m.isBehind ? 'Perlu Pendampingan' : 'Sesuai Target'}
                      </span>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </div>
      </div>
    );
  }

  // ---------------- E-BOOK SAYA ----------------
  if (section === 'my-ebooks') {
    return (
      <div className="space-y-6">
        <div className="flex items-center justify-between gap-4">
          <div>
            <h2 className="text-xl font-bold">E-Book Saya</h2>
            <p className="text-sm text-slate-500">Daftar e-book yang Anda susun beserta status persetujuan Admin.</p>
          </div>
          <button
            type="button"
            onClick={onCreateNewEbook}
            className="inline-flex items-center gap-1.5 rounded-lg bg-emerald-700 px-4 py-2 text-xs font-semibold text-white hover:bg-emerald-800"
          >
            <Plus className="h-4 w-4" /> Buat E-Book Baru
          </button>
        </div>

        <div className="space-y-3">
          {ebooks.map((eb) => (
            <div
              key={eb.id}
              className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-[#111B18] p-4 flex flex-wrap items-center justify-between gap-4"
            >
              <div className="flex items-center gap-3.5 min-w-0">
                <img
                  src={eb.coverUrl || '/src/assets/images/cover_alquran_hadis_1796047957623.jpg'}
                  alt={eb.title}
                  referrerPolicy="no-referrer"
                  className="h-16 w-12 rounded-lg object-cover border border-slate-200 dark:border-slate-700 shrink-0"
                />
                <div className="min-w-0">
                  <p className="text-xs text-slate-500">
                    {eb.subjectName} · Kelas {eb.gradeLevel} · Status:{' '}
                    <strong className="capitalize text-emerald-700 dark:text-emerald-400">{eb.status}</strong>
                  </p>
                  <p className="text-sm font-bold truncate">{eb.title}</p>
                  {eb.reviewNotes && (
                    <p className="text-xs text-amber-700 dark:text-amber-400">Catatan Admin: {eb.reviewNotes}</p>
                  )}
                </div>
              </div>
              <div className="flex items-center gap-2">
                <button
                  type="button"
                  onClick={() => onOpenReader(eb.id)}
                  className="inline-flex items-center gap-1 rounded-lg border border-slate-300 dark:border-slate-700 px-3 py-1.5 text-xs font-medium"
                >
                  <Eye className="h-3.5 w-3.5" /> Pratinjau
                </button>
                <button
                  type="button"
                  onClick={() => onEditEbook(eb.id)}
                  className="rounded-lg bg-emerald-700 px-3 py-1.5 text-xs font-semibold text-white hover:bg-emerald-800"
                >
                  Edit Materi
                </button>
              </div>
            </div>
          ))}
        </div>
      </div>
    );
  }

  // ---------------- TUGAS GURU (CREATE & GRADE SUBMISSIONS) ----------------
  if (section === 'assignments') {
    return (
      <div className="space-y-6">
        <div>
          <h2 className="text-xl font-bold">Manajemen Tugas & Umpan Balik Siswa</h2>
          <p className="text-sm text-slate-500">Berikan tugas proyek/latihan dan nilai berkas jawaban yang dikumpulkan siswa.</p>
        </div>
        {msg && <div className="rounded-lg border border-emerald-200 bg-emerald-50 dark:bg-emerald-950/50 px-4 py-3 text-sm text-emerald-800 dark:text-emerald-200">{msg}</div>}
        {err && <div className="rounded-lg border border-red-200 bg-red-50 px-4 py-3 text-sm text-red-700">{err}</div>}

        <form
          onSubmit={async (e) => {
            e.preventDefault();
            const res = await apiRequest<{ message: string }>('/assignments', {
              method: 'POST',
              body: asgForm,
            });
            setMsg(res.message);
            setAsgForm((p) => ({ ...p, title: '', description: '' }));
            loadData();
          }}
          className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-[#111B18] p-5 space-y-3"
        >
          <h3 className="text-sm font-bold">Buat Tugas Baru</h3>
          <div className="grid grid-cols-1 md:grid-cols-3 gap-3">
            <input
              type="text"
              required
              placeholder="Judul Tugas"
              value={asgForm.title}
              onChange={(e) => setAsgForm((p) => ({ ...p, title: e.target.value }))}
              className="md:col-span-2 rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900 px-3.5 py-2 text-sm"
            />
            <input
              type="date"
              value={asgForm.dueAt}
              onChange={(e) => setAsgForm((p) => ({ ...p, dueAt: e.target.value }))}
              className="rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900 px-3 py-2 text-sm"
            />
            <select
              value={asgForm.subjectId}
              onChange={(e) => setAsgForm((p) => ({ ...p, subjectId: e.target.value }))}
              className="rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900 px-3 py-2 text-sm"
            >
              {(academic?.subjects || []).map((s) => (
                <option key={s.id} value={s.id}>
                  {s.name}
                </option>
              ))}
            </select>
            <select
              value={asgForm.classId}
              onChange={(e) => setAsgForm((p) => ({ ...p, classId: e.target.value }))}
              className="rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900 px-3 py-2 text-sm"
            >
              {(academic?.classes || []).map((c) => (
                <option key={c.id} value={c.id}>
                  {c.name}
                </option>
              ))}
            </select>
            <button
              type="submit"
              className="rounded-lg bg-emerald-700 px-4 py-2 text-sm font-semibold text-white hover:bg-emerald-800"
            >
              Publikasikan Tugas
            </button>
          </div>
          <textarea
            rows={2}
            placeholder="Instruksi pengerjaan tugas..."
            value={asgForm.description}
            onChange={(e) => setAsgForm((p) => ({ ...p, description: e.target.value }))}
            className="w-full rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900 px-3.5 py-2 text-sm"
          />
        </form>

        <div className="space-y-4">
          {assignments.map((a) => (
            <div
              key={a.id}
              className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-[#111B18] p-5 space-y-4"
            >
              <div className="flex items-start justify-between gap-4">
                <div>
                  <p className="text-xs text-slate-500">
                    {a.subjectName} · {a.className} · Tenggat:{' '}
                    {a.dueAt ? new Date(a.dueAt).toLocaleDateString('id-ID') : '-'}
                  </p>
                  <h3 className="text-base font-bold mt-0.5">{a.title}</h3>
                  <p className="text-xs text-slate-600 dark:text-slate-300 mt-1">{a.description}</p>
                </div>
                <button
                  type="button"
                  aria-label={`Hapus tugas ${a.title}`}
                  onClick={async () => {
                    await apiRequest(`/assignments/${a.id}`, { method: 'DELETE' });
                    loadData();
                  }}
                  className="text-slate-400 hover:text-red-600 p-1"
                >
                  <Trash2 className="h-4 w-4" />
                </button>
              </div>

              <div className="border-t border-slate-100 dark:border-slate-800 pt-3 space-y-2.5">
                <p className="text-xs font-semibold text-slate-500">
                  Pengumpulan Siswa ({a.submissions?.length || 0})
                </p>
                {(a.submissions || []).length === 0 ? (
                  <p className="text-xs text-slate-400">Belum ada siswa yang mengumpulkan tugas ini.</p>
                ) : (
                  (a.submissions || []).map((sub: any) => (
                    <SubmissionGradeItem
                      key={sub.id}
                      sub={sub}
                      onGraded={() => {
                        setMsg('Nilai dan komentar tugas tersimpan.');
                        loadData();
                      }}
                    />
                  ))
                )}
              </div>
            </div>
          ))}
        </div>
      </div>
    );
  }

  // ---------------- NILAI SISWA ----------------
  if (section === 'student-grades') {
    return (
      <div className="space-y-6">
        <div className="flex flex-wrap items-center justify-between gap-4">
          <div>
            <h2 className="text-xl font-bold">Rekap Nilai Siswa</h2>
            <p className="text-sm text-slate-500">Daftar nilai kuis dan tugas seluruh siswa yang siap diekspor ke Excel/CSV.</p>
          </div>
          <button
            type="button"
            onClick={() =>
              downloadCsvFile(
                'rekap-nilai-siswa-ma-mh.csv',
                ['Nama Siswa', 'NIS', 'Kelas', 'Mapel', 'Evaluasi', 'Nilai', 'KKTP', 'Status'],
                grades.map((g) => [
                  g.studentName,
                  g.nis,
                  g.className,
                  g.subjectName,
                  g.title,
                  g.score,
                  g.kkm,
                  g.score >= g.kkm ? 'Tuntas' : 'Remedial',
                ])
              )
            }
            className="inline-flex items-center gap-1.5 rounded-lg bg-emerald-700 px-4 py-2 text-xs font-semibold text-white hover:bg-emerald-800"
          >
            <Download className="h-4 w-4" /> Export Excel / CSV
          </button>
        </div>

        <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-[#111B18] overflow-hidden">
          <div className="overflow-x-auto">
            <table className="w-full text-sm text-left">
              <thead className="bg-slate-50 dark:bg-slate-900/70 text-xs text-slate-500 border-b border-slate-200 dark:border-slate-800">
                <tr>
                  <th className="px-4 py-3">Siswa</th>
                  <th className="px-4 py-3">Kelas</th>
                  <th className="px-4 py-3">Mata Pelajaran</th>
                  <th className="px-4 py-3">Evaluasi / Tugas</th>
                  <th className="px-4 py-3 text-right">Nilai</th>
                  <th className="px-4 py-3">Ketuntasan</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100 dark:divide-slate-800">
                {grades.map((g) => (
                  <tr key={g.id}>
                    <td className="px-4 py-3 font-semibold">{g.studentName}</td>
                    <td className="px-4 py-3 text-xs">{g.className || '-'}</td>
                    <td className="px-4 py-3 text-xs">{g.subjectName}</td>
                    <td className="px-4 py-3 text-xs">{g.title}</td>
                    <td className="px-4 py-3 text-right font-mono-num font-bold">{g.score}</td>
                    <td className="px-4 py-3 text-xs font-semibold">
                      <span className={g.score >= g.kkm ? 'text-emerald-700 dark:text-emerald-400' : 'text-amber-700'}>
                        {g.score >= g.kkm ? 'Tuntas' : 'Perlu Remedial'}
                      </span>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </div>
      </div>
    );
  }

  return null;
};

const SubmissionGradeItem: React.FC<{ sub: any; onGraded: () => void }> = ({ sub, onGraded }) => {
  const [score, setScore] = useState<number>(sub.score ?? 85);
  const [feedback, setFeedback] = useState<string>(sub.feedback || '');
  const [saving, setSaving] = useState(false);

  return (
    <div className="rounded-lg border border-slate-200 dark:border-slate-700 p-3.5 space-y-2 text-xs">
      <div className="flex flex-wrap justify-between gap-2">
        <span className="font-bold">
          {sub.studentName} <span className="font-mono-num font-normal text-slate-500">({sub.nis})</span>
        </span>
        <span className={sub.status === 'graded' ? 'text-emerald-700 font-semibold' : 'text-amber-600 font-semibold'}>
          {sub.status === 'graded' ? `Dinilai: ${sub.score}` : 'Menunggu Penilaian'}
        </span>
      </div>
      {sub.contentText && <p className="text-slate-700 dark:text-slate-200">{sub.contentText}</p>}
      {sub.fileUrl && (
        <a
          href={sub.fileUrl}
          target="_blank"
          rel="noopener noreferrer"
          className="inline-block text-emerald-700 dark:text-emerald-400 underline font-medium"
        >
          Lihat Lampiran Berkas ({sub.fileName || 'Dokumen'})
        </a>
      )}
      <div className="flex flex-wrap items-center gap-2 pt-1">
        <input
          type="number"
          min={0}
          max={100}
          value={score}
          onChange={(e) => setScore(Number(e.target.value))}
          className="w-20 rounded border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900 px-2.5 py-1.5 font-mono-num"
        />
        <input
          type="text"
          value={feedback}
          onChange={(e) => setFeedback(e.target.value)}
          placeholder="Komentar & umpan balik untuk siswa..."
          className="flex-1 rounded border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900 px-2.5 py-1.5"
        />
        <button
          type="button"
          disabled={saving}
          onClick={async () => {
            setSaving(true);
            await apiRequest(`/submissions/${sub.id}/grade`, {
              method: 'PATCH',
              body: { score, feedback },
            });
            setSaving(false);
            onGraded();
          }}
          className="rounded-lg bg-emerald-700 px-3 py-1.5 font-semibold text-white hover:bg-emerald-800"
        >
          Simpan Nilai
        </button>
      </div>
    </div>
  );
};
