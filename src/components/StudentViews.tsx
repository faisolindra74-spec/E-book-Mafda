import React, { useEffect, useMemo, useState } from 'react';
import {
  Award,
  Bookmark,
  BookOpen,
  Calendar,
  CheckCircle2,
  Clock,
  FileText,
  Flame,
  Heart,
  Library,
  Megaphone,
  Printer,
  Search,
  Sparkles,
  StickyNote,
  Trash2,
  Trophy,
  Upload,
  X,
} from 'lucide-react';
import { apiRequest, uploadFileToServer } from '../lib/api';
import {
  AcademicOverview,
  AuthUser,
  EbookSummary,
  SchoolSettings,
} from '../types/app';

interface StudentViewsProps {
  section: string;
  user: AuthUser;
  settings: SchoolSettings;
  academic: AcademicOverview | null;
  onOpenReader: (ebookId: number) => void;
  onSelectNav: (navId: string) => void;
}

export const StudentViews: React.FC<StudentViewsProps> = ({
  section,
  user,
  settings,
  academic,
  onOpenReader,
  onSelectNav,
}) => {
  const [dash, setDash] = useState<any>(null);
  const [ebooks, setEbooks] = useState<EbookSummary[]>([]);
  const [assignments, setAssignments] = useState<any[]>([]);
  const [grades, setGrades] = useState<any[]>([]);
  const [notesHub, setNotesHub] = useState<{ notes: any[]; bookmarks: any[] }>({
    notes: [],
    bookmarks: [],
  });
  const [loading, setLoading] = useState(false);
  const [msg, setMsg] = useState('');
  const [err, setErr] = useState('');

  // Library filters
  const [searchQuery, setSearchQuery] = useState('');
  const [filterSubjectId, setFilterSubjectId] = useState('');
  const [filterCategory, setFilterCategory] = useState('');
  const [filterSemester, setFilterSemester] = useState('');

  // Assignment submission state
  const [submittingId, setSubmittingId] = useState<number | null>(null);
  const [subDrafts, setSubDrafts] = useState<
    Record<number, { contentText: string; fileUrl: string; fileName: string }>
  >({});
  const [uploadingAsgId, setUploadingAsgId] = useState<number | null>(null);

  // Printable certificate modal
  const [certData, setCertData] = useState<{
    title: string;
    subject: string;
    score?: number;
    dateStr: string;
    type: 'quiz' | 'ebook';
  } | null>(null);

  const loadData = async () => {
    setErr('');
    setLoading(true);
    try {
      if (section === 'dashboard') {
        const [dRes, eRes] = await Promise.all([
          apiRequest('/student/dashboard'),
          apiRequest<{ ebooks: EbookSummary[] }>('/ebooks'),
        ]);
        setDash(dRes);
        setEbooks(eRes.ebooks || []);
      } else if (
        section === 'library' ||
        section === 'subjects' ||
        section === 'continue-reading' ||
        section === 'favorites'
      ) {
        const eRes = await apiRequest<{ ebooks: EbookSummary[] }>('/ebooks');
        setEbooks(eRes.ebooks || []);
      } else if (section === 'assignments') {
        const res = await apiRequest<{ assignments: any[] }>('/assignments');
        setAssignments(res.assignments || []);
      } else if (section === 'grades') {
        const [gRes, eRes] = await Promise.all([
          apiRequest<{ grades: any[] }>('/grades'),
          apiRequest<{ ebooks: EbookSummary[] }>('/ebooks'),
        ]);
        setGrades(gRes.grades || []);
        setEbooks(eRes.ebooks || []);
      } else if (section === 'notes') {
        const res = await apiRequest<{ notes: any[]; bookmarks: any[] }>('/student/notes-hub');
        setNotesHub({ notes: res.notes || [], bookmarks: res.bookmarks || [] });
      }
    } catch (e: any) {
      setErr(e.message || 'Gagal memuat data pembelajaran.');
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    setMsg('');
    loadData();
  }, [section]);

  const handleToggleFavorite = async (e: React.MouseEvent, ebookId: number) => {
    e.stopPropagation();
    try {
      const res = await apiRequest<{ isFavorite: boolean }>(`/ebooks/${ebookId}/favorite`, {
        method: 'POST',
      });
      setEbooks((prev) =>
        prev.map((b) => (b.id === ebookId ? { ...b, isFavorite: res.isFavorite } : b))
      );
    } catch (error: any) {
      setErr(error.message);
    }
  };

  const handleUploadSubmissionFile = async (asgId: number, file: File) => {
    setUploadingAsgId(asgId);
    setErr('');
    try {
      const uploaded = await uploadFileToServer(file);
      setSubDrafts((prev) => ({
        ...prev,
        [asgId]: {
          contentText: prev[asgId]?.contentText || '',
          fileUrl: uploaded.url,
          fileName: uploaded.originalName,
        },
      }));
      setMsg(`Berkas "${uploaded.originalName}" siap dikirim.`);
    } catch (error: any) {
      setErr(error.message || 'Gagal mengunggah berkas tugas.');
    } finally {
      setUploadingAsgId(null);
    }
  };

  const handleSubmitAssignment = async (asgId: number) => {
    const draft = subDrafts[asgId] || { contentText: '', fileUrl: '', fileName: '' };
    if (!draft.contentText.trim() && !draft.fileUrl) {
      setErr('Tuliskan jawaban singkat atau unggah dokumen/foto hasil tugas terlebih dahulu.');
      return;
    }
    setSubmittingId(asgId);
    setErr('');
    setMsg('');
    try {
      const res = await apiRequest<{ message: string }>(`/assignments/${asgId}/submit`, {
        method: 'POST',
        body: draft,
      });
      setMsg(res.message || 'Tugas berhasil dikumpulkan.');
      await loadData();
    } catch (error: any) {
      setErr(error.message || 'Gagal mengumpulkan tugas.');
    } finally {
      setSubmittingId(null);
    }
  };

  const handleDeleteNote = async (id: number) => {
    try {
      await apiRequest(`/notes/${id}`, { method: 'DELETE' });
      setNotesHub((prev) => ({ ...prev, notes: prev.notes.filter((n) => n.id !== id) }));
    } catch (error: any) {
      setErr(error.message);
    }
  };

  const handleDeleteBookmark = async (id: number) => {
    try {
      await apiRequest(`/bookmarks/${id}`, { method: 'DELETE' });
      setNotesHub((prev) => ({ ...prev, bookmarks: prev.bookmarks.filter((b) => b.id !== id) }));
    } catch (error: any) {
      setErr(error.message);
    }
  };

  const categories = useMemo(() => {
    const set = new Set<string>();
    ebooks.forEach((b) => {
      if (b.category) set.add(b.category);
    });
    return Array.from(set);
  }, [ebooks]);

  const filteredEbooks = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    return ebooks.filter((b) => {
      if (filterSubjectId && String(b.subjectId) !== filterSubjectId) return false;
      if (filterCategory && b.category !== filterCategory) return false;
      if (filterSemester && b.semesterName !== filterSemester) return false;
      if (q) {
        const hay = `${b.title} ${b.authorName} ${b.subjectName} ${b.description}`.toLowerCase();
        if (!hay.includes(q)) return false;
      }
      return true;
    });
  }, [ebooks, searchQuery, filterSubjectId, filterCategory, filterSemester]);

  const recommendedEbooks = useMemo(() => {
    return ebooks
      .filter((b) => !user.gradeLevel || b.gradeLevel === user.gradeLevel || b.gradeLevel === 'Umum')
      .slice(0, 4);
  }, [ebooks, user.gradeLevel]);

  const renderEbookCard = (book: EbookSummary) => (
    <article
      key={book.id}
      onClick={() => onOpenReader(book.id)}
      className="group cursor-pointer rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-[#111B18] overflow-hidden flex flex-col hover:border-emerald-600/60 dark:hover:border-emerald-500/60 transition-all"
    >
      <div className="relative aspect-[4/3] bg-emerald-950 overflow-hidden">
        <img
          src={book.coverUrl || '/src/assets/images/cover_alquran_hadis_1796047957623.jpg'}
          alt={`Sampul ${book.title}`}
          referrerPolicy="no-referrer"
          className="h-full w-full object-cover group-hover:scale-[1.03] transition-transform duration-300"
        />
        <div className="absolute inset-x-0 bottom-0 h-16 bg-gradient-to-t from-black/75 to-transparent" />
        <button
          type="button"
          aria-label={book.isFavorite ? 'Hapus dari favorit' : 'Simpan ke favorit'}
          onClick={(e) => handleToggleFavorite(e, book.id)}
          className="absolute top-2.5 right-2.5 h-8 w-8 rounded-lg bg-white/90 dark:bg-slate-900/90 flex items-center justify-center text-slate-600 dark:text-slate-200 hover:text-rose-600 transition-colors"
        >
          <Heart
            className={`h-4 w-4 ${book.isFavorite ? 'fill-rose-500 text-rose-500' : ''}`}
          />
        </button>
        <div className="absolute bottom-2.5 left-3 right-3 flex items-center justify-between text-[11px] font-medium text-white/95">
          <span className="truncate">{book.subjectName}</span>
          <span className="shrink-0 font-mono-num">Kelas {book.gradeLevel}</span>
        </div>
      </div>

      <div className="p-4 flex-1 flex flex-col justify-between gap-3">
        <div>
          <h3 className="text-sm font-bold text-slate-900 dark:text-white line-clamp-2 group-hover:text-emerald-700 dark:group-hover:text-emerald-400 transition-colors">
            {book.title}
          </h3>
          <p className="mt-1 text-xs text-slate-500 dark:text-slate-400 truncate">
            {book.authorName} · {book.semesterName} · {book.format.toUpperCase()}
          </p>
        </div>

        <div className="space-y-1.5">
          <div className="flex items-center justify-between text-[11px] text-slate-500 dark:text-slate-400">
            <span>Progres baca</span>
            <span className="font-mono-num font-semibold text-emerald-700 dark:text-emerald-400">
              {book.progressPercent ?? 0}%
            </span>
          </div>
          <div className="h-1.5 w-full rounded-full bg-slate-100 dark:bg-slate-800 overflow-hidden">
            <div
              className="h-full rounded-full bg-emerald-600 transition-all"
              style={{ width: `${Math.min(100, book.progressPercent ?? 0)}%` }}
            />
          </div>
        </div>
      </div>
    </article>
  );

  // ---------------- DASHBOARD SISWA ----------------
  if (section === 'dashboard') {
    const profile = dash?.profile || {};
    const lastRead = dash?.lastRead;
    const dailyMinutes = profile.dailyReadMinutes ?? 0;
    const dailyGoal = profile.dailyReadGoalMinutes ?? 20;
    const dailyPct = Math.min(100, Math.round((dailyMinutes / Math.max(1, dailyGoal)) * 100));
    const currentXp = profile.xp ?? user.xp ?? 0;
    const level = profile.level ?? user.level ?? 1;
    const xpProgressPct = profile.progressPercent ?? 0;
    const avgProgress = dash?.avgProgress ?? 0;
    const pendingAssignments = dash?.pendingAssignments || [];
    const recentGrades = dash?.recentGrades || [];
    const announcements = dash?.announcements || [];
    const achievements = dash?.achievements || [];
    const leaderboard = dash?.leaderboard || [];
    const subjectList = academic?.subjects || [];

    return (
      <div className="space-y-6">
        {err && (
          <div className="rounded-lg border border-red-200 dark:border-red-900 bg-red-50 dark:bg-red-950/40 px-4 py-3 text-sm text-red-700 dark:text-red-300">
            {err}
          </div>
        )}

        {/* Greeting & Primary Continue Reading Strip */}
        <section className="rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-[#111B18] p-5 sm:p-6">
          <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-6">
            <div className="space-y-1.5">
              <p className="text-xs font-semibold text-emerald-700 dark:text-emerald-400">
                Assalamu’alaikum · {user.className || 'Siswa Madrasah'} · NIS {user.nis || '-'}
              </p>
              <h2 className="text-2xl font-bold tracking-tight text-slate-900 dark:text-white">
                Selamat belajar, {user.fullName}
              </h2>
              <p className="text-sm text-slate-500 dark:text-slate-400 max-w-xl">
                Lanjutkan bacaan e-book interaktif, selesaikan latihan kuis, dan capai target membaca harian Anda hari ini.
              </p>
            </div>

            {lastRead ? (
              <div className="flex items-center gap-4 rounded-xl border border-emerald-200 dark:border-emerald-900/70 bg-emerald-50/70 dark:bg-emerald-950/40 p-3.5 max-w-md w-full">
                <img
                  src={lastRead.coverUrl || '/src/assets/images/cover_alquran_hadis_1796047957623.jpg'}
                  alt={lastRead.title}
                  referrerPolicy="no-referrer"
                  className="h-16 w-12 rounded-lg object-cover shrink-0 border border-emerald-200 dark:border-emerald-800"
                />
                <div className="min-w-0 flex-1">
                  <p className="text-[11px] font-semibold text-emerald-700 dark:text-emerald-400">
                    Terakhir Dibaca · {lastRead.percentComplete}%
                  </p>
                  <p className="text-sm font-bold text-slate-900 dark:text-white truncate">
                    {lastRead.title}
                  </p>
                  <p className="text-xs text-slate-500 dark:text-slate-400 truncate">
                    {lastRead.subjectName || 'Materi Madrasah'}
                  </p>
                </div>
                <button
                  type="button"
                  onClick={() => onOpenReader(lastRead.ebookId)}
                  className="shrink-0 whitespace-nowrap rounded-lg bg-emerald-700 px-3.5 py-2 text-xs font-semibold text-white hover:bg-emerald-800 transition-colors"
                >
                  Lanjutkan
                </button>
              </div>
            ) : (
              <button
                type="button"
                onClick={() => onSelectNav('library')}
                className="shrink-0 whitespace-nowrap inline-flex items-center gap-2 rounded-lg bg-emerald-700 px-4 py-2.5 text-sm font-semibold text-white hover:bg-emerald-800 transition-colors self-start lg:self-center"
              >
                <BookOpen className="h-4 w-4" />
                Jelajahi Perpustakaan
              </button>
            )}
          </div>
        </section>

        {/* Compact KPI & Learning Goal Strip */}
        <section className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
          <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-[#111B18] p-4 space-y-2">
            <div className="flex items-center justify-between text-xs text-slate-500 dark:text-slate-400">
              <span>Progres Membaca</span>
              <BookOpen className="h-4 w-4 text-emerald-700 dark:text-emerald-400" />
            </div>
            <p className="text-2xl font-bold font-mono-num text-slate-900 dark:text-white">
              {avgProgress}%
            </p>
            <div className="h-1.5 w-full rounded-full bg-slate-100 dark:bg-slate-800 overflow-hidden">
              <div className="h-full rounded-full bg-emerald-600" style={{ width: `${avgProgress}%` }} />
            </div>
          </div>

          <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-[#111B18] p-4 space-y-2">
            <div className="flex items-center justify-between text-xs text-slate-500 dark:text-slate-400">
              <span>Target Harian</span>
              <Flame className="h-4 w-4 text-amber-600 dark:text-amber-400" />
            </div>
            <p className="text-2xl font-bold font-mono-num text-slate-900 dark:text-white">
              {dailyMinutes} <span className="text-xs font-normal text-slate-500">/ {dailyGoal} mnt</span>
            </p>
            <div className="h-1.5 w-full rounded-full bg-slate-100 dark:bg-slate-800 overflow-hidden">
              <div className="h-full rounded-full bg-amber-500" style={{ width: `${dailyPct}%` }} />
            </div>
          </div>

          <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-[#111B18] p-4 space-y-2">
            <div className="flex items-center justify-between text-xs text-slate-500 dark:text-slate-400">
              <span>Level & Poin XP</span>
              <Sparkles className="h-4 w-4 text-amber-600 dark:text-amber-400" />
            </div>
            <p className="text-2xl font-bold font-mono-num text-slate-900 dark:text-white">
              Lv.{level} <span className="text-xs font-normal text-slate-500">· {currentXp} XP</span>
            </p>
            <div className="h-1.5 w-full rounded-full bg-slate-100 dark:bg-slate-800 overflow-hidden">
              <div
                className="h-full rounded-full bg-emerald-600"
                style={{ width: `${Math.min(100, xpProgressPct)}%` }}
              />
            </div>
          </div>

          <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-[#111B18] p-4 space-y-2">
            <div className="flex items-center justify-between text-xs text-slate-500 dark:text-slate-400">
              <span>Tugas Belum Selesai</span>
              <Clock className="h-4 w-4 text-emerald-700 dark:text-emerald-400" />
            </div>
            <p className="text-2xl font-bold font-mono-num text-slate-900 dark:text-white">
              {pendingAssignments.length}
            </p>
            <button
              type="button"
              onClick={() => onSelectNav('assignments')}
              className="text-xs font-semibold text-emerald-700 dark:text-emerald-400 hover:underline"
            >
              Lihat jadwal & deadline →
            </button>
          </div>
        </section>

        {/* Main 2-Column Content */}
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-6">
          {/* Left Column: Recommended E-Books + Tasks + Recent Grades */}
          <div className="lg:col-span-8 space-y-6">
            {/* Recommended Books */}
            <section className="rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-[#111B18] p-5">
              <div className="flex items-center justify-between gap-4 mb-4">
                <div>
                  <h3 className="text-base font-bold text-slate-900 dark:text-white">
                    Rekomendasi Materi Kelas {user.gradeLevel || 'Anda'}
                  </h3>
                  <p className="text-xs text-slate-500 dark:text-slate-400">
                    Pilih e-book interaktif untuk langsung membaca atau mengerjakan latihan.
                  </p>
                </div>
                <button
                  type="button"
                  onClick={() => onSelectNav('library')}
                  className="text-xs font-semibold text-emerald-700 dark:text-emerald-400 hover:underline whitespace-nowrap shrink-0"
                >
                  Semua E-Book →
                </button>
              </div>
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                {recommendedEbooks.map(renderEbookCard)}
              </div>
            </section>

            {/* Pending Tasks & Deadlines */}
            <section className="rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-[#111B18] p-5">
              <div className="flex items-center justify-between gap-4 mb-4">
                <h3 className="text-base font-bold text-slate-900 dark:text-white">
                  Tugas & Jadwal Deadline
                </h3>
                <button
                  type="button"
                  onClick={() => onSelectNav('assignments')}
                  className="text-xs font-semibold text-emerald-700 dark:text-emerald-400 hover:underline whitespace-nowrap shrink-0"
                >
                  Buka Halaman Tugas
                </button>
              </div>
              {pendingAssignments.length === 0 ? (
                <p className="text-sm text-slate-500 dark:text-slate-400 py-4">
                  Alhamdulillah, semua tugas Anda saat ini sudah terkumpul.
                </p>
              ) : (
                <div className="divide-y divide-slate-100 dark:divide-slate-800">
                  {pendingAssignments.slice(0, 5).map((asg: any) => (
                    <div
                      key={asg.id}
                      className="py-3 flex flex-wrap items-center justify-between gap-3"
                    >
                      <div className="min-w-0">
                        <p className="text-sm font-semibold text-slate-900 dark:text-white truncate">
                          {asg.title}
                        </p>
                        <p className="text-xs text-slate-500 dark:text-slate-400">
                          {asg.subjectName || 'Umum'} · Tenggat{' '}
                          {asg.dueAt ? new Date(asg.dueAt).toLocaleDateString('id-ID') : '-'}
                        </p>
                      </div>
                      <button
                        type="button"
                        onClick={() => onSelectNav('assignments')}
                        className="rounded-lg border border-emerald-700/30 bg-emerald-50 dark:bg-emerald-950/50 px-3 py-1.5 text-xs font-semibold text-emerald-800 dark:text-emerald-200 hover:bg-emerald-100 whitespace-nowrap shrink-0"
                      >
                        Kerjakan
                      </button>
                    </div>
                  ))}
                </div>
              )}
            </section>

            {/* Quick Subjects Grid */}
            <section className="rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-[#111B18] p-5">
              <div className="flex items-center justify-between gap-4 mb-4">
                <h3 className="text-base font-bold text-slate-900 dark:text-white">
                  Mata Pelajaran Madrasah
                </h3>
                <button
                  type="button"
                  onClick={() => onSelectNav('subjects')}
                  className="text-xs font-semibold text-emerald-700 dark:text-emerald-400 hover:underline whitespace-nowrap shrink-0"
                >
                  Lihat {subjectList.length} Mapel →
                </button>
              </div>
              <div className="grid grid-cols-2 sm:grid-cols-4 gap-2.5">
                {subjectList.slice(0, 8).map((s) => (
                  <button
                    key={s.id}
                    type="button"
                    onClick={() => {
                      setFilterSubjectId(String(s.id));
                      onSelectNav('library');
                    }}
                    className="text-left rounded-xl border border-slate-200 dark:border-slate-800 bg-slate-50/70 dark:bg-slate-900/50 p-3 hover:border-emerald-600 transition-colors"
                  >
                    <p className="text-xs font-bold text-slate-900 dark:text-white truncate">
                      {s.name}
                    </p>
                    <p className="text-[11px] text-slate-500 dark:text-slate-400 truncate mt-0.5">
                      {s.category}
                    </p>
                  </button>
                ))}
              </div>
            </section>
          </div>

          {/* Right Column: Announcements, Recent Grades, Badges & Optional Leaderboard */}
          <div className="lg:col-span-4 space-y-6">
            {/* Pengumuman Madrasah */}
            <section className="rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-[#111B18] p-5">
              <div className="flex items-center gap-2 mb-3">
                <Megaphone className="h-4 w-4 text-emerald-700 dark:text-emerald-400" />
                <h3 className="text-base font-bold text-slate-900 dark:text-white">
                  Pengumuman Madrasah
                </h3>
              </div>
              {announcements.length === 0 ? (
                <p className="text-xs text-slate-500">Belum ada pengumuman terbaru.</p>
              ) : (
                <div className="divide-y divide-slate-100 dark:divide-slate-800">
                  {announcements.map((a: any) => (
                    <div key={a.id} className="py-3 first:pt-0 last:pb-0">
                      <p className="text-sm font-semibold text-slate-900 dark:text-white">
                        {a.title}
                      </p>
                      <p className="mt-1 text-xs text-slate-600 dark:text-slate-300 leading-relaxed">
                        {a.content}
                      </p>
                      <p className="mt-1.5 text-[11px] text-slate-400">
                        {a.authorName || 'Admin Madrasah'} ·{' '}
                        {new Date(a.createdAt).toLocaleDateString('id-ID')}
                      </p>
                    </div>
                  ))}
                </div>
              )}
            </section>

            {/* Nilai Kuis & Tugas Terbaru */}
            <section className="rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-[#111B18] p-5">
              <div className="flex items-center justify-between gap-2 mb-3">
                <h3 className="text-base font-bold text-slate-900 dark:text-white">
                  Nilai Terbaru
                </h3>
                <button
                  type="button"
                  onClick={() => onSelectNav('grades')}
                  className="text-xs font-semibold text-emerald-700 dark:text-emerald-400 hover:underline"
                >
                  Rincian
                </button>
              </div>
              {recentGrades.length === 0 ? (
                <p className="text-xs text-slate-500">Belum ada nilai evaluasi tercatat.</p>
              ) : (
                <div className="divide-y divide-slate-100 dark:divide-slate-800">
                  {recentGrades.slice(0, 4).map((g: any) => (
                    <div key={g.id} className="py-2.5 flex items-center justify-between gap-2">
                      <div className="min-w-0">
                        <p className="text-xs font-semibold text-slate-900 dark:text-white truncate">
                          {g.title}
                        </p>
                        <p className="text-[11px] text-slate-500 truncate">
                          {g.subjectName || 'Umum'} · KKTP {g.kkm}
                        </p>
                      </div>
                      <span
                        className={`text-sm font-bold font-mono-num shrink-0 ${
                          g.score >= g.kkm
                            ? 'text-emerald-700 dark:text-emerald-400'
                            : 'text-amber-700 dark:text-amber-400'
                        }`}
                      >
                        {g.score}
                      </span>
                    </div>
                  ))}
                </div>
              )}
            </section>

            {/* Pencapaian / Lencana */}
            <section className="rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-[#111B18] p-5">
              <div className="flex items-center gap-2 mb-3">
                <Award className="h-4 w-4 text-amber-600 dark:text-amber-400" />
                <h3 className="text-base font-bold text-slate-900 dark:text-white">
                  Pencapaian Pembelajaran
                </h3>
              </div>
              {achievements.length === 0 ? (
                <p className="text-xs text-slate-500">
                  Selesaikan bacaan e-book atau kuis untuk membuka lencana pertama Anda.
                </p>
              ) : (
                <div className="space-y-2.5">
                  {achievements.map((ach: any) => (
                    <div
                      key={ach.id}
                      className="flex items-start gap-3 rounded-xl border border-amber-200/70 dark:border-amber-900/60 bg-amber-50/50 dark:bg-amber-950/20 p-3"
                    >
                      <Trophy className="h-4 w-4 text-amber-600 dark:text-amber-400 mt-0.5 shrink-0" />
                      <div className="min-w-0">
                        <p className="text-xs font-bold text-slate-900 dark:text-white">
                          {ach.title}
                        </p>
                        <p className="text-[11px] text-slate-600 dark:text-slate-300 mt-0.5">
                          {ach.description}
                        </p>
                      </div>
                    </div>
                  ))}
                </div>
              )}
            </section>

            {/* Optional Pseudonym Leaderboard */}
            {dash?.leaderboardEnabled && leaderboard.length > 0 && (
              <section className="rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-[#111B18] p-5">
                <div className="flex items-center justify-between mb-3">
                  <h3 className="text-base font-bold text-slate-900 dark:text-white">
                    Papan Literasi (Anonim)
                  </h3>
                  <span className="text-[11px] text-slate-500">Nama Samaran</span>
                </div>
                <div className="divide-y divide-slate-100 dark:divide-slate-800">
                  {leaderboard.slice(0, 6).map((row: any) => (
                    <div
                      key={row.rank}
                      className={`py-2 flex items-center justify-between text-xs ${
                        row.isMe ? 'font-bold text-emerald-700 dark:text-emerald-400' : ''
                      }`}
                    >
                      <span className="truncate">
                        <span className="font-mono-num mr-2 text-slate-400">#{row.rank}</span>
                        {row.pseudonym} {row.isMe ? '(Anda)' : ''}
                      </span>
                      <span className="font-mono-num shrink-0">
                        Lv.{row.level} · {row.xp} XP
                      </span>
                    </div>
                  ))}
                </div>
              </section>
            )}
          </div>
        </div>
      </div>
    );
  }

  // ---------------- PERPUSTAKAAN DIGITAL ----------------
  if (section === 'library') {
    return (
      <div className="space-y-6">
        <div className="rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-[#111B18] p-5 space-y-4">
          <div className="flex flex-wrap items-center justify-between gap-3">
            <div>
              <h2 className="text-lg font-bold text-slate-900 dark:text-white">
                Perpustakaan Digital {settings.schoolName}
              </h2>
              <p className="text-xs text-slate-500 dark:text-slate-400">
                Menampilkan {filteredEbooks.length} dari {ebooks.length} koleksi e-book tersedia.
              </p>
            </div>
            {(searchQuery || filterSubjectId || filterCategory || filterSemester) && (
              <button
                type="button"
                onClick={() => {
                  setSearchQuery('');
                  setFilterSubjectId('');
                  setFilterCategory('');
                  setFilterSemester('');
                }}
                className="text-xs font-semibold text-emerald-700 dark:text-emerald-400 hover:underline"
              >
                Reset Filter
              </button>
            )}
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3">
            <div className="relative">
              <Search className="pointer-events-none absolute left-3 top-1/2 -translate-y-1/2 h-4 w-4 text-slate-400" />
              <input
                type="search"
                value={searchQuery}
                onChange={(e) => setSearchQuery(e.target.value)}
                placeholder="Cari judul, penulis, materi..."
                className="w-full rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900 pl-9 pr-3 py-2 text-sm"
              />
            </div>

            <select
              aria-label="Filter mata pelajaran"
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

            <select
              aria-label="Filter kategori"
              value={filterCategory}
              onChange={(e) => setFilterCategory(e.target.value)}
              className="rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900 px-3 py-2 text-sm"
            >
              <option value="">Semua Kategori</option>
              {categories.map((c) => (
                <option key={c} value={c}>
                  {c}
                </option>
              ))}
            </select>

            <select
              aria-label="Filter semester"
              value={filterSemester}
              onChange={(e) => setFilterSemester(e.target.value)}
              className="rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900 px-3 py-2 text-sm"
            >
              <option value="">Semua Semester</option>
              <option value="Semester Ganjil">Semester Ganjil</option>
              <option value="Semester Genap">Semester Genap</option>
            </select>
          </div>
        </div>

        {loading ? (
          <p className="text-sm text-slate-500">Memuat koleksi perpustakaan...</p>
        ) : filteredEbooks.length === 0 ? (
          <div className="rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-[#111B18] p-10 text-center space-y-2">
            <Library className="h-8 w-8 text-slate-400 mx-auto" />
            <p className="text-sm font-semibold">Tidak ada e-book yang sesuai pencarian Anda.</p>
            <p className="text-xs text-slate-500">Coba ubah kata kunci atau filter mata pelajaran.</p>
          </div>
        ) : (
          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-4 gap-5">
            {filteredEbooks.map(renderEbookCard)}
          </div>
        )}
      </div>
    );
  }

  // ---------------- MATA PELAJARAN ----------------
  if (section === 'subjects') {
    const subjectsList = academic?.subjects || [];
    return (
      <div className="space-y-5">
        <div>
          <h2 className="text-lg font-bold text-slate-900 dark:text-white">
            Daftar Mata Pelajaran MA Mafatihul Huda
          </h2>
          <p className="text-xs text-slate-500 dark:text-slate-400">
            Klik salah satu mata pelajaran untuk langsung menyaring e-book terkait di perpustakaan digital.
          </p>
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-4 gap-4">
          {subjectsList.map((subj) => {
            const count = ebooks.filter((b) => b.subjectId === subj.id).length;
            return (
              <button
                key={subj.id}
                type="button"
                onClick={() => {
                  setFilterSubjectId(String(subj.id));
                  onSelectNav('library');
                }}
                className="text-left rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-[#111B18] p-4 hover:border-emerald-600 transition-colors flex flex-col justify-between gap-3"
              >
                <div>
                  <div className="flex items-center justify-between text-xs text-slate-500 dark:text-slate-400">
                    <span className="font-mono-num font-semibold">{subj.code}</span>
                    <span>{subj.category}</span>
                  </div>
                  <h3 className="mt-1.5 text-sm font-bold text-slate-900 dark:text-white">
                    {subj.name}
                  </h3>
                  {subj.description && (
                    <p className="mt-1 text-xs text-slate-500 dark:text-slate-400 line-clamp-2">
                      {subj.description}
                    </p>
                  )}
                </div>
                <p className="text-xs font-semibold text-emerald-700 dark:text-emerald-400">
                  {count} E-Book Tersedia →
                </p>
              </button>
            );
          })}
        </div>
      </div>
    );
  }

  // ---------------- LANJUT MEMBACA ----------------
  if (section === 'continue-reading') {
    const startedBooks = ebooks
      .filter((b) => (b.progressPercent ?? 0) > 0)
      .sort((a, b) => (b.progressPercent ?? 0) - (a.progressPercent ?? 0));

    return (
      <div className="space-y-5">
        <div>
          <h2 className="text-lg font-bold text-slate-900 dark:text-white">Lanjut Membaca</h2>
          <p className="text-xs text-slate-500 dark:text-slate-400">
            Riwayat modul e-book yang sedang atau telah Anda pelajari.
          </p>
        </div>

        {startedBooks.length === 0 ? (
          <div className="rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-[#111B18] p-10 text-center space-y-3">
            <BookOpen className="h-8 w-8 text-slate-400 mx-auto" />
            <p className="text-sm font-semibold">Belum ada riwayat membaca.</p>
            <button
              type="button"
              onClick={() => onSelectNav('library')}
              className="rounded-lg bg-emerald-700 px-4 py-2 text-xs font-semibold text-white hover:bg-emerald-800"
            >
              Mulai Membaca di Perpustakaan
            </button>
          </div>
        ) : (
          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-5">
            {startedBooks.map(renderEbookCard)}
          </div>
        )}
      </div>
    );
  }

  // ---------------- BUKU FAVORIT ----------------
  if (section === 'favorites') {
    const favBooks = ebooks.filter((b) => b.isFavorite);
    return (
      <div className="space-y-5">
        <div>
          <h2 className="text-lg font-bold text-slate-900 dark:text-white">Buku Favorit</h2>
          <p className="text-xs text-slate-500 dark:text-slate-400">
            Daftar koleksi e-book yang Anda tandai agar mudah diakses kembali.
          </p>
        </div>

        {favBooks.length === 0 ? (
          <div className="rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-[#111B18] p-10 text-center space-y-3">
            <Heart className="h-8 w-8 text-slate-400 mx-auto" />
            <p className="text-sm font-semibold">Belum ada buku favorit tersimpan.</p>
            <p className="text-xs text-slate-500">
              Tekan ikon hati pada kartu buku di Perpustakaan untuk menyimpannya di sini.
            </p>
          </div>
        ) : (
          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-4 gap-5">
            {favBooks.map(renderEbookCard)}
          </div>
        )}
      </div>
    );
  }

  // ---------------- TUGAS SISWA ----------------
  if (section === 'assignments') {
    return (
      <div className="space-y-5">
        <div>
          <h2 className="text-lg font-bold text-slate-900 dark:text-white">Tugas Pembelajaran</h2>
          <p className="text-xs text-slate-500 dark:text-slate-400">
            Kirim jawaban teks, unggah dokumen PDF/DOCX, atau foto hasil pengerjaan tugas Anda.
          </p>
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

        {assignments.length === 0 ? (
          <div className="rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-[#111B18] p-10 text-center">
            <FileText className="h-8 w-8 text-slate-400 mx-auto mb-2" />
            <p className="text-sm font-semibold">Belum ada tugas yang diberikan guru.</p>
          </div>
        ) : (
          <div className="space-y-4">
            {assignments.map((asg) => {
              const mySub = asg.mySubmission;
              const draft = subDrafts[asg.id] || {
                contentText: mySub?.contentText || '',
                fileUrl: mySub?.fileUrl || '',
                fileName: mySub?.fileName || '',
              };
              const isGraded = mySub?.status === 'graded';
              return (
                <article
                  key={asg.id}
                  className="rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-[#111B18] p-5 space-y-4"
                >
                  <div className="flex flex-wrap items-start justify-between gap-3">
                    <div>
                      <p className="text-xs font-semibold text-emerald-700 dark:text-emerald-400">
                        {asg.subjectName} · {asg.className} · {asg.teacherName}
                      </p>
                      <h3 className="mt-1 text-base font-bold text-slate-900 dark:text-white">
                        {asg.title}
                      </h3>
                      {asg.description && (
                        <p className="mt-1.5 text-sm text-slate-600 dark:text-slate-300 whitespace-pre-line">
                          {asg.description}
                        </p>
                      )}
                    </div>
                    <div className="text-right shrink-0">
                      <p className="text-xs text-slate-500 flex items-center gap-1.5 justify-end">
                        <Calendar className="h-3.5 w-3.5" />
                        Tenggat: {asg.dueAt ? new Date(asg.dueAt).toLocaleDateString('id-ID') : '-'}
                      </p>
                      <p
                        className={`mt-1 text-xs font-semibold ${
                          isGraded
                            ? 'text-emerald-700 dark:text-emerald-400'
                            : mySub
                            ? 'text-amber-700 dark:text-amber-400'
                            : 'text-slate-500'
                        }`}
                      >
                        {isGraded
                          ? `Dinilai: ${mySub.score}/${asg.maxScore}`
                          : mySub
                          ? 'Sudah Dikumpulkan (Menunggu Nilai)'
                          : 'Belum Dikumpulkan'}
                      </p>
                    </div>
                  </div>

                  {isGraded && mySub.feedback && (
                    <div className="rounded-xl border border-emerald-200 dark:border-emerald-900 bg-emerald-50/70 dark:bg-emerald-950/30 p-3.5 text-xs text-emerald-900 dark:text-emerald-100">
                      <p className="font-semibold mb-1">Umpan Balik Guru:</p>
                      <p>{mySub.feedback}</p>
                    </div>
                  )}

                  {!isGraded && (
                    <div className="pt-3 border-t border-slate-100 dark:border-slate-800 space-y-3">
                      <textarea
                        rows={3}
                        value={draft.contentText}
                        onChange={(e) =>
                          setSubDrafts((prev) => ({
                            ...prev,
                            [asg.id]: { ...draft, contentText: e.target.value },
                          }))
                        }
                        placeholder="Tuliskan jawaban atau ringkasan tugas Anda di sini..."
                        className="w-full rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900 px-3.5 py-2.5 text-sm"
                      />

                      <div className="flex flex-wrap items-center justify-between gap-3">
                        <label className="inline-flex items-center gap-2 cursor-pointer rounded-lg border border-slate-300 dark:border-slate-700 px-3 py-2 text-xs font-medium hover:bg-slate-50 dark:hover:bg-slate-800">
                          <Upload className="h-4 w-4 text-emerald-700 dark:text-emerald-400" />
                          <span>
                            {uploadingAsgId === asg.id
                              ? 'Mengunggah berkas...'
                              : draft.fileName
                              ? `Lampiran: ${draft.fileName}`
                              : 'Unggah Dokumen / Foto Tugas'}
                          </span>
                          <input
                            type="file"
                            className="hidden"
                            accept=".pdf,.doc,.docx,.png,.jpg,.jpeg,.webp"
                            onChange={(e) => {
                              const f = e.target.files?.[0];
                              if (f) handleUploadSubmissionFile(asg.id, f);
                            }}
                          />
                        </label>

                        <button
                          type="button"
                          disabled={submittingId === asg.id}
                          onClick={() => handleSubmitAssignment(asg.id)}
                          className="rounded-lg bg-emerald-700 px-4 py-2 text-xs font-semibold text-white hover:bg-emerald-800 disabled:opacity-60 whitespace-nowrap"
                        >
                          {submittingId === asg.id
                            ? 'Mengirim...'
                            : mySub
                            ? 'Perbarui Pengumpulan'
                            : 'Kumpulkan Tugas'}
                        </button>
                      </div>
                    </div>
                  )}
                </article>
              );
            })}
          </div>
        )}
      </div>
    );
  }

  // ---------------- NILAI SAYA & SERTIFIKAT PENYELESAIAN ----------------
  if (section === 'grades') {
    const completedBooks = ebooks.filter((b) => (b.progressPercent ?? 0) >= 100);
    const avgScore =
      grades.length > 0
        ? Math.round(grades.reduce((sum, g) => sum + (Number(g.score) || 0), 0) / grades.length)
        : 0;

    return (
      <div className="space-y-6">
        <div className="flex flex-wrap items-center justify-between gap-4">
          <div>
            <h2 className="text-lg font-bold text-slate-900 dark:text-white">
              Nilai Evaluasi & Sertifikat Penyelesaian
            </h2>
            <p className="text-xs text-slate-500 dark:text-slate-400">
              Rekap hasil kuis, penilaian tugas guru, dan sertifikat modul yang telah tuntas.
            </p>
          </div>
          <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-[#111B18] px-4 py-2 text-xs">
            Rata-rata Nilai:{' '}
            <span className="font-mono-num font-bold text-emerald-700 dark:text-emerald-400">
              {avgScore}
            </span>
          </div>
        </div>

        {/* Grades Table */}
        <section className="rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-[#111B18] overflow-hidden">
          <div className="overflow-x-auto">
            <table className="w-full text-left text-sm">
              <thead className="border-b border-slate-200 dark:border-slate-800 bg-slate-50 dark:bg-slate-900/50 text-xs text-slate-500 dark:text-slate-400">
                <tr>
                  <th className="px-4 py-3 font-semibold">Evaluasi / Tugas</th>
                  <th className="px-4 py-3 font-semibold">Mata Pelajaran</th>
                  <th className="px-4 py-3 font-semibold">Jenis</th>
                  <th className="px-4 py-3 font-semibold text-right">Nilai</th>
                  <th className="px-4 py-3 font-semibold">Status KKTP</th>
                  <th className="px-4 py-3 font-semibold text-right">Sertifikat</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100 dark:divide-slate-800">
                {grades.length === 0 ? (
                  <tr>
                    <td colSpan={6} className="px-4 py-8 text-center text-xs text-slate-500">
                      Belum ada nilai evaluasi. Kerjakan kuis atau tugas terlebih dahulu.
                    </td>
                  </tr>
                ) : (
                  grades.map((g) => {
                    const passed = g.score >= (g.kkm || 75);
                    return (
                      <tr key={g.id} className="hover:bg-slate-50/70 dark:hover:bg-slate-900/40">
                        <td className="px-4 py-3">
                          <p className="font-semibold text-slate-900 dark:text-white">{g.title}</p>
                          {g.notes && (
                            <p className="text-xs text-slate-500 dark:text-slate-400 mt-0.5">
                              {g.notes}
                            </p>
                          )}
                        </td>
                        <td className="px-4 py-3 text-xs text-slate-600 dark:text-slate-300">
                          {g.subjectName || 'Umum'}
                        </td>
                        <td className="px-4 py-3 text-xs capitalize text-slate-600 dark:text-slate-300">
                          {g.sourceType === 'quiz' ? 'Kuis' : 'Tugas'}
                        </td>
                        <td className="px-4 py-3 text-right font-mono-num font-bold">
                          {g.score}
                        </td>
                        <td className="px-4 py-3 text-xs">
                          <span
                            className={`inline-flex items-center gap-1 font-semibold ${
                              passed
                                ? 'text-emerald-700 dark:text-emerald-400'
                                : 'text-amber-700 dark:text-amber-400'
                            }`}
                          >
                            <CheckCircle2 className="h-3.5 w-3.5" />
                            {passed ? `Tuntas (≥${g.kkm})` : `Remedial (<${g.kkm})`}
                          </span>
                        </td>
                        <td className="px-4 py-3 text-right">
                          {passed ? (
                            <button
                              type="button"
                              onClick={() =>
                                setCertData({
                                  title: g.title,
                                  subject: g.subjectName || 'Madrasah Aliyah',
                                  score: g.score,
                                  dateStr: new Date(g.createdAt).toLocaleDateString('id-ID', {
                                    day: 'numeric',
                                    month: 'long',
                                    year: 'numeric',
                                  }),
                                  type: 'quiz',
                                })
                              }
                              className="inline-flex items-center gap-1.5 rounded-lg border border-amber-500/50 bg-amber-50 dark:bg-amber-950/40 px-2.5 py-1 text-xs font-semibold text-amber-800 dark:text-amber-300 hover:bg-amber-100 whitespace-nowrap"
                            >
                              <Award className="h-3.5 w-3.5" />
                              Sertifikat
                            </button>
                          ) : (
                            <span className="text-xs text-slate-400">—</span>
                          )}
                        </td>
                      </tr>
                    );
                  })
                )}
              </tbody>
            </table>
          </div>
        </section>

        {/* Completed E-Book Certificates */}
        {completedBooks.length > 0 && (
          <section className="rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-[#111B18] p-5">
            <h3 className="text-base font-bold text-slate-900 dark:text-white mb-3">
              Sertifikat Ketuntasan Modul E-Book (100%)
            </h3>
            <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-3">
              {completedBooks.map((book) => (
                <div
                  key={book.id}
                  className="rounded-xl border border-emerald-200 dark:border-emerald-900/60 bg-emerald-50/40 dark:bg-emerald-950/20 p-4 flex items-center justify-between gap-3"
                >
                  <div className="min-w-0">
                    <p className="text-sm font-bold text-slate-900 dark:text-white truncate">
                      {book.title}
                    </p>
                    <p className="text-xs text-slate-500 truncate">{book.subjectName}</p>
                  </div>
                  <button
                    type="button"
                    onClick={() =>
                      setCertData({
                        title: book.title,
                        subject: book.subjectName,
                        dateStr: new Date().toLocaleDateString('id-ID', {
                          day: 'numeric',
                          month: 'long',
                          year: 'numeric',
                        }),
                        type: 'ebook',
                      })
                    }
                    className="shrink-0 rounded-lg bg-emerald-700 px-3 py-1.5 text-xs font-semibold text-white hover:bg-emerald-800"
                  >
                    Cetak
                  </button>
                </div>
              ))}
            </div>
          </section>
        )}

        {/* Printable Certificate Modal */}
        {certData && (
          <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/60 p-4 overflow-y-auto">
            <div className="w-full max-w-2xl rounded-2xl bg-white text-slate-900 shadow-2xl overflow-hidden">
              <div className="flex items-center justify-between px-5 py-3 border-b border-slate-200 print:hidden">
                <span className="text-sm font-semibold">Pratinjau Sertifikat Penyelesaian</span>
                <div className="flex items-center gap-2">
                  <button
                    type="button"
                    onClick={() => window.print()}
                    className="inline-flex items-center gap-1.5 rounded-lg bg-emerald-700 px-3.5 py-1.5 text-xs font-semibold text-white hover:bg-emerald-800"
                  >
                    <Printer className="h-3.5 w-3.5" />
                    Cetak / Simpan PDF
                  </button>
                  <button
                    type="button"
                    aria-label="Tutup sertifikat"
                    onClick={() => setCertData(null)}
                    className="rounded-lg p-1.5 text-slate-500 hover:bg-slate-100"
                  >
                    <X className="h-4 w-4" />
                  </button>
                </div>
              </div>

              <div className="p-8 sm:p-10 bg-[#FCFBF7]">
                <div className="border-4 border-double border-emerald-800 rounded-xl p-6 sm:p-8 text-center space-y-5 relative">
                  <div className="flex justify-center">
                    <img
                      src={settings.logoUrl}
                      alt={settings.schoolName}
                      referrerPolicy="no-referrer"
                      className="h-14 w-14 rounded-xl object-cover border border-amber-500/50"
                    />
                  </div>
                  <div>
                    <p className="text-xs font-bold tracking-widest uppercase text-emerald-800">
                      {settings.schoolName}
                    </p>
                    <h3 className="mt-1 text-2xl sm:text-3xl font-bold tracking-tight text-slate-900">
                      Sertifikat Ketuntasan Belajar
                    </h3>
                  </div>

                  <p className="text-sm text-slate-600">Diberikan dengan bangga kepada:</p>
                  <div className="border-b-2 border-amber-500/70 inline-block px-8 pb-1">
                    <p className="text-2xl font-bold text-emerald-900">{user.fullName}</p>
                  </div>
                  <p className="text-xs text-slate-500">
                    {user.className || 'Siswa Madrasah'} · NIS {user.nis || '-'}
                  </p>

                  <p className="text-sm text-slate-700 max-w-lg mx-auto leading-relaxed">
                    Telah menyelesaikan {certData.type === 'quiz' ? 'evaluasi' : 'modul e-book interaktif'}{' '}
                    <strong>“{certData.title}”</strong> pada mata pelajaran{' '}
                    <strong>{certData.subject}</strong>
                    {certData.score !== undefined ? ` dengan capaian nilai ${certData.score}/100.` : ' secara tuntas (100%).'}
                  </p>

                  <div className="pt-4 flex items-center justify-between text-xs text-slate-600 max-w-md mx-auto">
                    <div className="text-left">
                      <p>Cipari, Cilacap</p>
                      <p className="font-semibold text-slate-900">{certData.dateStr}</p>
                    </div>
                    <div className="text-right">
                      <p>Kepala Madrasah</p>
                      <p className="mt-4 font-semibold text-slate-900">MA Mafatihul Huda</p>
                    </div>
                  </div>
                </div>
              </div>
            </div>
          </div>
        )}
      </div>
    );
  }

  // ---------------- CATATAN & BOOKMARK PRIBADI ----------------
  if (section === 'notes') {
    return (
      <div className="space-y-6">
        <div>
          <h2 className="text-lg font-bold text-slate-900 dark:text-white">
            Catatan Pribadi & Penanda Halaman
          </h2>
          <p className="text-xs text-slate-500 dark:text-slate-400">
            Kumpulan stabilo teks, catatan belajar, dan penanda bab yang Anda simpan dari E-Book Reader.
          </p>
        </div>

        <div className="grid grid-cols-1 lg:grid-cols-12 gap-6">
          {/* Notes & Highlights */}
          <section className="lg:col-span-7 rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-[#111B18] p-5 space-y-4">
            <div className="flex items-center gap-2">
              <StickyNote className="h-4 w-4 text-emerald-700 dark:text-emerald-400" />
              <h3 className="text-base font-bold text-slate-900 dark:text-white">
                Catatan & Stabilo ({notesHub.notes.length})
              </h3>
            </div>

            {notesHub.notes.length === 0 ? (
              <p className="text-sm text-slate-500 py-4">
                Belum ada catatan tersimpan. Buka e-book dan gunakan panel Catatan untuk mencatat poin penting.
              </p>
            ) : (
              <div className="space-y-3">
                {notesHub.notes.map((n) => (
                  <div
                    key={n.id}
                    className="rounded-xl border border-slate-200 dark:border-slate-800 bg-slate-50/70 dark:bg-slate-900/50 p-4 space-y-2"
                  >
                    <div className="flex items-start justify-between gap-3">
                      <button
                        type="button"
                        onClick={() => onOpenReader(n.ebookId)}
                        className="text-xs font-bold text-emerald-700 dark:text-emerald-400 hover:underline text-left"
                      >
                        {n.ebookTitle || 'E-Book Madrasah'}
                      </button>
                      <button
                        type="button"
                        aria-label="Hapus catatan"
                        onClick={() => handleDeleteNote(n.id)}
                        className="text-slate-400 hover:text-red-600 p-1"
                      >
                        <Trash2 className="h-3.5 w-3.5" />
                      </button>
                    </div>
                    {n.highlightedText && (
                      <blockquote className="rounded-lg bg-amber-100/70 dark:bg-amber-950/50 px-3 py-2 text-xs italic text-slate-800 dark:text-amber-100">
                        “{n.highlightedText}”
                      </blockquote>
                    )}
                    <p className="text-sm text-slate-800 dark:text-slate-200 whitespace-pre-line">
                      {n.noteText}
                    </p>
                  </div>
                ))}
              </div>
            )}
          </section>

          {/* Bookmarks */}
          <section className="lg:col-span-5 rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-[#111B18] p-5 space-y-4">
            <div className="flex items-center gap-2">
              <Bookmark className="h-4 w-4 text-amber-600 dark:text-amber-400" />
              <h3 className="text-base font-bold text-slate-900 dark:text-white">
                Penanda Halaman ({notesHub.bookmarks.length})
              </h3>
            </div>

            {notesHub.bookmarks.length === 0 ? (
              <p className="text-sm text-slate-500 py-4">
                Belum ada penanda halaman. Klik tombol Penanda saat membaca e-book.
              </p>
            ) : (
              <div className="divide-y divide-slate-100 dark:divide-slate-800">
                {notesHub.bookmarks.map((bm) => (
                  <div key={bm.id} className="py-3 flex items-center justify-between gap-3">
                    <div className="min-w-0">
                      <button
                        type="button"
                        onClick={() => onOpenReader(bm.ebookId)}
                        className="text-sm font-semibold text-slate-900 dark:text-white hover:text-emerald-700 dark:hover:text-emerald-400 truncate block text-left"
                      >
                        {bm.label}
                      </button>
                      <p className="text-xs text-slate-500 truncate">
                        {bm.ebookTitle} · Bab/Hal {bm.pageNumber}
                      </p>
                    </div>
                    <button
                      type="button"
                      aria-label="Hapus penanda"
                      onClick={() => handleDeleteBookmark(bm.id)}
                      className="text-slate-400 hover:text-red-600 p-1.5 shrink-0"
                    >
                      <Trash2 className="h-3.5 w-3.5" />
                    </button>
                  </div>
                ))}
              </div>
            )}
          </section>
        </div>
      </div>
    );
  }

  return null;
};
