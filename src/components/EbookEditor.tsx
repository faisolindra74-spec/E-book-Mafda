import React, { useEffect, useState } from 'react';
import {
  ArrowDown,
  ArrowUp,
  Bot,
  Eye,
  GripVertical,
  Plus,
  Save,
  Send,
  Trash2,
  Upload,
} from 'lucide-react';
import { apiRequest, uploadFileToServer } from '../lib/api';
import {
  AcademicOverview,
  AuthUser,
  BlockType,
  ContentBlock,
  EbookChapter,
} from '../types/app';
import { EbookReader } from './EbookReader';

interface EbookEditorProps {
  user: AuthUser;
  academic: AcademicOverview | null;
  editingEbookId?: number | null;
  onSaved: () => void;
  onOpenAiWithContext?: (subject: string, ctx: string) => void;
}

const BLOCK_PALETTE: Array<{ type: BlockType; label: string }> = [
  { type: 'heading', label: 'Judul Bab' },
  { type: 'subheading', label: 'Subjudul' },
  { type: 'paragraph', label: 'Paragraf Teks' },
  { type: 'arabic', label: 'Ayat Arab (RTL)' },
  { type: 'latex', label: 'Rumus LaTeX' },
  { type: 'image', label: 'Gambar / Ilustrasi' },
  { type: 'video', label: 'Video Belajar' },
  { type: 'audio', label: 'Audio Belajar' },
  { type: 'table', label: 'Tabel Data' },
  { type: 'diagram', label: 'Diagram Alur' },
  { type: 'concept_map', label: 'Peta Konsep' },
  { type: 'flashcard', label: 'Flashcard' },
  { type: 'accordion', label: 'Accordion Materi' },
  { type: 'glossary', label: 'Glosarium' },
  { type: 'objectives', label: 'Tujuan Belajar' },
  { type: 'summary', label: 'Rangkuman' },
  { type: 'button_link', label: 'Tombol Tautan' },
  { type: 'practice', label: 'Latihan / Kuis' },
  { type: 'simulation', label: 'Simulasi Interaktif' },
];

function createDefaultBlock(type: BlockType, orderIndex: number): ContentBlock {
  const tempId = `blk-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`;
  const defaults: Record<BlockType, Record<string, any>> = {
    heading: { text: 'Judul Bagian Materi' },
    subheading: { text: 'Subtopik Pembahasan' },
    paragraph: { text: 'Tuliskan uraian materi pembelajaran yang jelas dan terstruktur di sini...' },
    arabic: {
      arabic: 'بِسْمِ اللَّهِ الرَّحْمَٰنِ الرَّحِيمِ',
      transliteration: 'Bismillāhir-raḥmānir-raḥīm',
      translation: 'Dengan menyebut nama Allah Yang Maha Pengasih lagi Maha Penyayang.',
      reference: 'QS. Al-Fatihah: 1',
    },
    latex: { formula: 'E = m \\cdot c^2', caption: 'Keterangan rumus matematika/fisika' },
    image: { url: '/src/assets/images/cover_alquran_hadis_1796047957623.jpg', caption: 'Keterangan gambar' },
    video: { title: 'Video Penjelasan Materi', url: '' },
    audio: { title: 'Audio Bacaan / Penjelasan', url: '' },
    table: { headers: ['Kolom 1', 'Kolom 2'], rows: [['Data A', 'Penjelasan A']] },
    diagram: {
      title: 'Diagram Proses',
      branches: [
        { label: 'Tahap 1', detail: 'Langkah awal' },
        { label: 'Tahap 2', detail: 'Proses inti' },
        { label: 'Tahap 3', detail: 'Hasil akhir' },
      ],
    },
    concept_map: {
      center: 'Konsep Inti',
      branches: [
        { label: 'Cabang A', detail: 'Penjelasan cabang A' },
        { label: 'Cabang B', detail: 'Penjelasan cabang B' },
        { label: 'Cabang C', detail: 'Penjelasan cabang C' },
      ],
    },
    flashcard: { front: 'Pertanyaan kartu kilas...', back: 'Jawaban atau definisi singkat...' },
    accordion: {
      title: 'Pendalaman Materi',
      items: [{ heading: 'Poin Pembahasan 1', body: 'Isi penjelasan rinci poin pertama.' }],
    },
    glossary: { items: [{ term: 'Istilah Baru', definition: 'Pengertian istilah dalam konteks pelajaran.' }] },
    objectives: { title: 'Tujuan Pembelajaran', items: ['Peserta didik mampu memahami konsep utama bab ini.'] },
    summary: { title: 'Rangkuman Bab', text: 'Ringkasan poin-poin penting yang harus diingat siswa.' },
    button_link: { label: 'Buka Referensi Tambahan', url: 'https://kemenag.go.id' },
    practice: {
      question: 'Tuliskan pertanyaan latihan singkat di sini...',
      options: ['Pilihan A', 'Pilihan B', 'Pilihan C', 'Pilihan D'],
      answer: 'Pilihan A',
      explanation: 'Pembahasan singkat mengapa Pilihan A benar.',
    },
    simulation: {
      simType: 'exponential_growth',
      title: 'Simulasi Pertumbuhan Eksponensial',
      description: 'Siswa dapat menggeser nilai awal dan rasio pertumbuhan secara langsung.',
      initialValue: 10,
      growthRate: 1.4,
    },
  };
  return { tempId, blockType: type, orderIndex, contentJson: defaults[type] };
}

export const EbookEditor: React.FC<EbookEditorProps> = ({
  user,
  academic,
  editingEbookId,
  onSaved,
  onOpenAiWithContext,
}) => {
  const [ebookId, setEbookId] = useState<number | null>(editingEbookId || null);
  const [title, setTitle] = useState('');
  const [description, setDescription] = useState('');
  const [subjectId, setSubjectId] = useState<string>(String(academic?.subjects[0]?.id || ''));
  const [gradeLevel, setGradeLevel] = useState('X');
  const [semesterName, setSemesterName] = useState('Ganjil');
  const [category, setCategory] = useState('Modul Interaktif');
  const [format, setFormat] = useState<'interactive' | 'pdf' | 'epub'>('interactive');
  const [coverUrl, setCoverUrl] = useState('/src/assets/images/cover_alquran_hadis_1796047957623.jpg');
  const [fileUrl, setFileUrl] = useState('');
  const [allowDownload, setAllowDownload] = useState(true);

  const [chapters, setChapters] = useState<EbookChapter[]>([
    {
      tempId: 'ch-1',
      title: 'Bab 1: Pendahuluan Materi',
      orderIndex: 0,
      summary: 'Ringkasan pengantar bab pertama.',
      blocks: [createDefaultBlock('objectives', 0), createDefaultBlock('paragraph', 1)],
    },
  ]);
  const [activeChIdx, setActiveChIdx] = useState(0);
  const [dragIdx, setDragIdx] = useState<number | null>(null);
  const [saving, setSaving] = useState(false);
  const [uploading, setUploading] = useState(false);
  const [statusMsg, setStatusMsg] = useState('');
  const [error, setError] = useState('');
  const [showPreview, setShowPreview] = useState(false);

  // Load existing ebook when editing
  useEffect(() => {
    if (!editingEbookId) return;
    apiRequest<any>(`/ebooks/${editingEbookId}`)
      .then((res) => {
        const eb = res.ebook;
        setEbookId(eb.id);
        setTitle(eb.title || '');
        setDescription(eb.description || '');
        setSubjectId(String(eb.subjectId || ''));
        setGradeLevel(eb.gradeLevel || 'X');
        setSemesterName(eb.semesterName || 'Ganjil');
        setCategory(eb.category || 'Modul Interaktif');
        setFormat(eb.format || 'interactive');
        setCoverUrl(eb.coverUrl || '');
        setFileUrl(eb.fileUrl || '');
        setAllowDownload(eb.allowDownload !== false);
        if (Array.isArray(res.chapters) && res.chapters.length > 0) {
          setChapters(res.chapters);
        }
      })
      .catch((err) => setError(err.message));
  }, [editingEbookId]);

  const currentChapter = chapters[activeChIdx];

  const updateChapter = (updater: (ch: EbookChapter) => EbookChapter) => {
    setChapters((prev) => prev.map((c, i) => (i === activeChIdx ? updater(c) : c)));
  };

  const addBlock = (type: BlockType) => {
    updateChapter((ch) => ({
      ...ch,
      blocks: [...ch.blocks, createDefaultBlock(type, ch.blocks.length)],
    }));
  };

  const updateBlockJson = (idx: number, patch: Record<string, any>) => {
    updateChapter((ch) => ({
      ...ch,
      blocks: ch.blocks.map((b, i) =>
        i === idx ? { ...b, contentJson: { ...b.contentJson, ...patch } } : b
      ),
    }));
  };

  const moveBlock = (from: number, to: number) => {
    if (to < 0 || to >= (currentChapter?.blocks.length || 0)) return;
    updateChapter((ch) => {
      const next = [...ch.blocks];
      const [moved] = next.splice(from, 1);
      next.splice(to, 0, moved);
      return { ...ch, blocks: next.map((b, idx) => ({ ...b, orderIndex: idx })) };
    });
  };

  const removeBlock = (idx: number) => {
    updateChapter((ch) => ({
      ...ch,
      blocks: ch.blocks.filter((_, i) => i !== idx),
    }));
  };

  const handleUpload = async (file: File, target: 'cover' | 'book') => {
    setUploading(true);
    setError('');
    try {
      const res = await uploadFileToServer(file);
      if (target === 'cover') setCoverUrl(res.url);
      else setFileUrl(res.url);
      setStatusMsg(`Berkas "${res.originalName}" berhasil diunggah.`);
    } catch (err: any) {
      setError(err.message);
    } finally {
      setUploading(false);
    }
  };

  const handleSave = async (targetStatus: 'draft' | 'pending' | 'published') => {
    setError('');
    setStatusMsg('');
    if (!title.trim()) {
      setError('Judul E-Book wajib diisi sebelum menyimpan.');
      return;
    }
    setSaving(true);
    try {
      const payload = {
        title: title.trim(),
        description,
        subjectId: subjectId ? Number(subjectId) : null,
        gradeLevel,
        semesterName,
        category,
        format,
        coverUrl,
        fileUrl,
        allowDownload,
        status: targetStatus,
        chapters,
      };
      if (ebookId) {
        await apiRequest(`/ebooks/${ebookId}`, { method: 'PATCH', body: payload });
      } else {
        const created = await apiRequest<{ ebook: { id: number } }>('/ebooks', {
          method: 'POST',
          body: payload,
        });
        setEbookId(created.ebook.id);
      }
      setStatusMsg(
        targetStatus === 'published'
          ? 'E-Book berhasil dipublikasikan!'
          : targetStatus === 'pending'
          ? 'E-Book berhasil diajukan ke Admin untuk persetujuan publikasi!'
          : 'Draft e-book berhasil tersimpan ke database.'
      );
      onSaved();
    } catch (err: any) {
      setError(err.message || 'Gagal menyimpan e-book.');
    } finally {
      setSaving(false);
    }
  };

  const selectedSubjectName =
    academic?.subjects.find((s) => String(s.id) === subjectId)?.name || 'Mata Pelajaran';

  return (
    <div className="space-y-6">
      {/* Top Action Header */}
      <div className="flex flex-wrap items-center justify-between gap-4 border-b border-slate-200 dark:border-slate-800 pb-4">
        <div>
          <h2 className="text-xl font-bold text-slate-900 dark:text-white">
            Editor E-Book Interaktif
          </h2>
          <p className="text-sm text-slate-500 dark:text-slate-400">
            Susun bab, seret blok konten (drag-and-drop), pratinjau langsung, lalu simpan atau ajukan publikasi.
          </p>
        </div>
        <div className="flex flex-wrap items-center gap-2">
          {onOpenAiWithContext && (
            <button
              type="button"
              onClick={() =>
                onOpenAiWithContext(selectedSubjectName, `Judul E-Book: ${title}. Bab: ${currentChapter?.title}`)
              }
              className="inline-flex items-center gap-1.5 rounded-lg border border-emerald-700/30 bg-emerald-50 dark:bg-emerald-950/60 px-3 py-2 text-xs font-semibold text-emerald-800 dark:text-emerald-200"
            >
              <Bot className="h-4 w-4" />
              Bantu Susun dengan AI
            </button>
          )}
          <button
            type="button"
            onClick={() => setShowPreview(true)}
            className="inline-flex items-center gap-1.5 rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900 px-3.5 py-2 text-xs font-semibold hover:bg-slate-50 dark:hover:bg-slate-800"
          >
            <Eye className="h-4 w-4" />
            Pratinjau
          </button>
          <button
            type="button"
            disabled={saving}
            onClick={() => handleSave('draft')}
            className="inline-flex items-center gap-1.5 rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900 px-3.5 py-2 text-xs font-semibold hover:bg-slate-50 dark:hover:bg-slate-800 disabled:opacity-50"
          >
            <Save className="h-4 w-4" />
            Simpan Draft
          </button>
          <button
            type="button"
            disabled={saving}
            onClick={() => handleSave(user.role === 'admin' ? 'published' : 'pending')}
            className="inline-flex items-center gap-1.5 rounded-lg bg-emerald-700 px-4 py-2 text-xs font-semibold text-white hover:bg-emerald-800 disabled:opacity-50"
          >
            <Send className="h-4 w-4" />
            {user.role === 'admin' ? 'Publikasikan' : 'Ajukan Publikasi'}
          </button>
        </div>
      </div>

      {error && (
        <div className="rounded-lg border border-red-200 bg-red-50 dark:border-red-900 dark:bg-red-950/50 px-4 py-3 text-sm text-red-700 dark:text-red-300">
          {error}
        </div>
      )}
      {statusMsg && (
        <div className="rounded-lg border border-emerald-200 bg-emerald-50 dark:border-emerald-800 dark:bg-emerald-950/50 px-4 py-3 text-sm text-emerald-800 dark:text-emerald-200">
          {statusMsg}
        </div>
      )}

      {/* Metadata Panel */}
      <section className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-[#111B18] p-5 grid grid-cols-1 md:grid-cols-2 lg:grid-cols-4 gap-4">
        <div className="md:col-span-2">
          <label className="block text-xs font-semibold text-slate-600 dark:text-slate-300 mb-1">
            Judul E-Book
          </label>
          <input
            type="text"
            value={title}
            onChange={(e) => setTitle(e.target.value)}
            placeholder="Contoh: Akidah Akhlak Kelas XI: Adab Pergaulan Islami"
            className="w-full rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900 px-3.5 py-2 text-sm"
          />
        </div>
        <div>
          <label className="block text-xs font-semibold text-slate-600 dark:text-slate-300 mb-1">
            Mata Pelajaran
          </label>
          <select
            value={subjectId}
            onChange={(e) => setSubjectId(e.target.value)}
            className="w-full rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900 px-3 py-2 text-sm"
          >
            {(academic?.subjects || []).map((s) => (
              <option key={s.id} value={s.id}>
                {s.name}
              </option>
            ))}
          </select>
        </div>
        <div>
          <label className="block text-xs font-semibold text-slate-600 dark:text-slate-300 mb-1">
            Format Buku
          </label>
          <select
            value={format}
            onChange={(e) => setFormat(e.target.value as any)}
            className="w-full rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900 px-3 py-2 text-sm"
          >
            <option value="interactive">Interaktif (Editor Visual)</option>
            <option value="pdf">Upload File PDF</option>
            <option value="epub">Upload File EPUB</option>
          </select>
        </div>

        <div>
          <label className="block text-xs font-semibold text-slate-600 dark:text-slate-300 mb-1">
            Tingkat Kelas
          </label>
          <select
            value={gradeLevel}
            onChange={(e) => setGradeLevel(e.target.value)}
            className="w-full rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900 px-3 py-2 text-sm"
          >
            <option value="X">Kelas X</option>
            <option value="XI">Kelas XI</option>
            <option value="XII">Kelas XII</option>
            <option value="Semua">Semua Kelas</option>
          </select>
        </div>
        <div>
          <label className="block text-xs font-semibold text-slate-600 dark:text-slate-300 mb-1">
            Semester
          </label>
          <select
            value={semesterName}
            onChange={(e) => setSemesterName(e.target.value)}
            className="w-full rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900 px-3 py-2 text-sm"
          >
            <option value="Ganjil">Semester Ganjil</option>
            <option value="Genap">Semester Genap</option>
            <option value="Semua">Semua Semester</option>
          </select>
        </div>
        <div>
          <label className="block text-xs font-semibold text-slate-600 dark:text-slate-300 mb-1">
            Kategori
          </label>
          <input
            type="text"
            value={category}
            onChange={(e) => setCategory(e.target.value)}
            className="w-full rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900 px-3 py-2 text-sm"
          />
        </div>
        <div className="flex items-end gap-3">
          <label className="inline-flex items-center gap-2 text-xs font-medium cursor-pointer pb-2">
            <input
              type="checkbox"
              checked={allowDownload}
              onChange={(e) => setAllowDownload(e.target.checked)}
              className="rounded accent-emerald-700"
            />
            Izinkan siswa mengunduh
          </label>
        </div>

        <div className="md:col-span-2">
          <label className="block text-xs font-semibold text-slate-600 dark:text-slate-300 mb-1">
            Deskripsi Singkat
          </label>
          <textarea
            rows={2}
            value={description}
            onChange={(e) => setDescription(e.target.value)}
            placeholder="Jelaskan cakupan materi e-book ini..."
            className="w-full rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900 px-3.5 py-2 text-sm"
          />
        </div>
        <div className="md:col-span-2 flex flex-wrap items-center gap-3">
          <label className="inline-flex items-center gap-2 rounded-lg border border-slate-300 dark:border-slate-700 px-3 py-2 text-xs font-medium cursor-pointer hover:bg-slate-50 dark:hover:bg-slate-800">
            <Upload className="h-3.5 w-3.5" />
            {uploading ? 'Mengunggah...' : 'Unggah Sampul (JPG/PNG)'}
            <input
              type="file"
              accept="image/*"
              className="hidden"
              onChange={(e) => e.target.files?.[0] && handleUpload(e.target.files[0], 'cover')}
            />
          </label>
          {format !== 'interactive' && (
            <label className="inline-flex items-center gap-2 rounded-lg border border-emerald-600 text-emerald-700 dark:text-emerald-300 px-3 py-2 text-xs font-semibold cursor-pointer hover:bg-emerald-50 dark:hover:bg-emerald-950/50">
              <Upload className="h-3.5 w-3.5" />
              Unggah Berkas {format.toUpperCase()}
              <input
                type="file"
                accept={format === 'pdf' ? '.pdf' : '.epub'}
                className="hidden"
                onChange={(e) => e.target.files?.[0] && handleUpload(e.target.files[0], 'book')}
              />
            </label>
          )}
          {fileUrl && <span className="text-xs text-emerald-700 dark:text-emerald-400">Berkas terlampir</span>}
        </div>
      </section>

      {/* Visual Drag-and-Drop Chapter & Block Workspace */}
      {format === 'interactive' && (
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-6">
          {/* Left: Chapters + Block Palette */}
          <div className="lg:col-span-4 space-y-5">
            <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-[#111B18] p-4 space-y-3">
              <div className="flex items-center justify-between">
                <h3 className="text-sm font-bold">Struktur Bab</h3>
                <button
                  type="button"
                  onClick={() => {
                    const nextIdx = chapters.length;
                    setChapters((prev) => [
                      ...prev,
                      {
                        tempId: `ch-${Date.now()}`,
                        title: `Bab ${nextIdx + 1}: Materi Baru`,
                        orderIndex: nextIdx,
                        summary: '',
                        blocks: [createDefaultBlock('heading', 0)],
                      },
                    ]);
                    setActiveChIdx(nextIdx);
                  }}
                  className="inline-flex items-center gap-1 rounded-md bg-emerald-700 px-2.5 py-1 text-xs font-semibold text-white hover:bg-emerald-800"
                >
                  <Plus className="h-3.5 w-3.5" /> Bab
                </button>
              </div>
              <div className="space-y-1.5">
                {chapters.map((ch, idx) => (
                  <div key={ch.id || ch.tempId || idx} className="flex items-center gap-1.5">
                    <button
                      type="button"
                      onClick={() => setActiveChIdx(idx)}
                      className={`flex-1 text-left rounded-lg px-3 py-2 text-xs font-medium truncate ${
                        idx === activeChIdx
                          ? 'bg-emerald-700 text-white'
                          : 'bg-slate-50 dark:bg-slate-900 hover:bg-slate-100 dark:hover:bg-slate-800'
                      }`}
                    >
                      {ch.title}
                    </button>
                    {chapters.length > 1 && (
                      <button
                        type="button"
                        aria-label={`Hapus ${ch.title}`}
                        onClick={() => {
                          setChapters((prev) => prev.filter((_, i) => i !== idx));
                          setActiveChIdx(0);
                        }}
                        className="p-1.5 text-slate-400 hover:text-red-600"
                      >
                        <Trash2 className="h-3.5 w-3.5" />
                      </button>
                    )}
                  </div>
                ))}
              </div>
            </div>

            <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-[#111B18] p-4 space-y-3">
              <h3 className="text-sm font-bold">Tambah Blok Interaktif</h3>
              <div className="grid grid-cols-2 gap-1.5">
                {BLOCK_PALETTE.map((item) => (
                  <button
                    key={item.type}
                    type="button"
                    onClick={() => addBlock(item.type)}
                    className="rounded-lg border border-slate-200 dark:border-slate-700 px-2.5 py-2 text-left text-xs font-medium hover:border-emerald-600 hover:bg-emerald-50/50 dark:hover:bg-emerald-950/40 transition-colors"
                  >
                    + {item.label}
                  </button>
                ))}
              </div>
            </div>
          </div>

          {/* Right: Active Chapter Canvas */}
          <div className="lg:col-span-8 space-y-4">
            {currentChapter && (
              <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-[#111B18] p-5 space-y-4">
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 pb-3 border-b border-slate-200 dark:border-slate-800">
                  <div>
                    <label className="block text-xs font-semibold text-slate-500 mb-1">Judul Bab</label>
                    <input
                      type="text"
                      value={currentChapter.title}
                      onChange={(e) => updateChapter((c) => ({ ...c, title: e.target.value }))}
                      className="w-full rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900 px-3 py-2 text-sm font-semibold"
                    />
                  </div>
                  <div>
                    <label className="block text-xs font-semibold text-slate-500 mb-1">Ringkasan Bab</label>
                    <input
                      type="text"
                      value={currentChapter.summary}
                      onChange={(e) => updateChapter((c) => ({ ...c, summary: e.target.value }))}
                      className="w-full rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900 px-3 py-2 text-sm"
                    />
                  </div>
                </div>

                <div className="space-y-3">
                  {currentChapter.blocks.length === 0 ? (
                    <div className="rounded-xl border border-dashed border-slate-300 dark:border-slate-700 p-8 text-center text-xs text-slate-500">
                      Pilih salah satu blok interaktif di sebelah kiri untuk mulai menyusun isi bab.
                    </div>
                  ) : (
                    currentChapter.blocks.map((block, bi) => (
                      <div
                        key={block.id || block.tempId || bi}
                        draggable
                        onDragStart={() => setDragIdx(bi)}
                        onDragOver={(e) => e.preventDefault()}
                        onDrop={() => {
                          if (dragIdx !== null && dragIdx !== bi) {
                            moveBlock(dragIdx, bi);
                          }
                          setDragIdx(null);
                        }}
                        className="rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50/60 dark:bg-slate-900/50 p-4 space-y-2.5"
                      >
                        <div className="flex items-center justify-between gap-2">
                          <div className="flex items-center gap-2 text-xs font-bold text-emerald-800 dark:text-emerald-300">
                            <GripVertical className="h-4 w-4 text-slate-400 cursor-grab" />
                            <span>
                              {BLOCK_PALETTE.find((p) => p.type === block.blockType)?.label ||
                                block.blockType}
                            </span>
                          </div>
                          <div className="flex items-center gap-1">
                            <button
                              type="button"
                              aria-label="Pindah blok ke atas"
                              onClick={() => moveBlock(bi, bi - 1)}
                              className="p-1 rounded hover:bg-slate-200 dark:hover:bg-slate-800"
                            >
                              <ArrowUp className="h-3.5 w-3.5" />
                            </button>
                            <button
                              type="button"
                              aria-label="Pindah blok ke bawah"
                              onClick={() => moveBlock(bi, bi + 1)}
                              className="p-1 rounded hover:bg-slate-200 dark:hover:bg-slate-800"
                            >
                              <ArrowDown className="h-3.5 w-3.5" />
                            </button>
                            <button
                              type="button"
                              aria-label="Hapus blok"
                              onClick={() => removeBlock(bi)}
                              className="p-1 rounded text-red-500 hover:bg-red-50 dark:hover:bg-red-950/40"
                            >
                              <Trash2 className="h-3.5 w-3.5" />
                            </button>
                          </div>
                        </div>

                        {/* Contextual Editor Inputs per Block Type */}
                        {['heading', 'subheading', 'paragraph', 'summary'].includes(block.blockType) && (
                          <textarea
                            rows={block.blockType === 'paragraph' || block.blockType === 'summary' ? 3 : 1}
                            value={block.contentJson.text || ''}
                            onChange={(e) => updateBlockJson(bi, { text: e.target.value })}
                            className="w-full rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 px-3 py-2 text-sm"
                          />
                        )}

                        {block.blockType === 'arabic' && (
                          <div className="space-y-2">
                            <textarea
                              dir="rtl"
                              rows={2}
                              value={block.contentJson.arabic || ''}
                              onChange={(e) => updateBlockJson(bi, { arabic: e.target.value })}
                              placeholder="Tulis teks Arab / Ayat Al-Qur'an..."
                              className="w-full rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 px-3 py-2 font-arabic text-xl"
                            />
                            <input
                              type="text"
                              value={block.contentJson.translation || ''}
                              onChange={(e) => updateBlockJson(bi, { translation: e.target.value })}
                              placeholder="Terjemahan Bahasa Indonesia"
                              className="w-full rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 px-3 py-1.5 text-xs"
                            />
                            <input
                              type="text"
                              value={block.contentJson.reference || ''}
                              onChange={(e) => updateBlockJson(bi, { reference: e.target.value })}
                              placeholder="Referensi Surah / Hadis"
                              className="w-full rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 px-3 py-1.5 text-xs"
                            />
                          </div>
                        )}

                        {block.blockType === 'latex' && (
                          <div className="space-y-2">
                            <input
                              type="text"
                              value={block.contentJson.formula || ''}
                              onChange={(e) => updateBlockJson(bi, { formula: e.target.value })}
                              placeholder="Contoh: \\frac{-b \\pm \\sqrt{b^2 - 4ac}}{2a}"
                              className="w-full rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 px-3 py-2 font-mono text-xs"
                            />
                            <input
                              type="text"
                              value={block.contentJson.caption || ''}
                              onChange={(e) => updateBlockJson(bi, { caption: e.target.value })}
                              placeholder="Keterangan rumus"
                              className="w-full rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 px-3 py-1.5 text-xs"
                            />
                          </div>
                        )}

                        {block.blockType === 'flashcard' && (
                          <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
                            <input
                              type="text"
                              value={block.contentJson.front || ''}
                              onChange={(e) => updateBlockJson(bi, { front: e.target.value })}
                              placeholder="Sisi Depan (Pertanyaan)"
                              className="rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 px-3 py-2 text-xs"
                            />
                            <input
                              type="text"
                              value={block.contentJson.back || ''}
                              onChange={(e) => updateBlockJson(bi, { back: e.target.value })}
                              placeholder="Sisi Belakang (Jawaban)"
                              className="rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 px-3 py-2 text-xs"
                            />
                          </div>
                        )}

                        {block.blockType === 'practice' && (
                          <div className="space-y-2">
                            <input
                              type="text"
                              value={block.contentJson.question || ''}
                              onChange={(e) => updateBlockJson(bi, { question: e.target.value })}
                              placeholder="Pertanyaan latihan..."
                              className="w-full rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 px-3 py-2 text-xs font-medium"
                            />
                            <input
                              type="text"
                              value={(block.contentJson.options || []).join(' | ')}
                              onChange={(e) =>
                                updateBlockJson(bi, {
                                  options: e.target.value.split('|').map((s) => s.trim()),
                                })
                              }
                              placeholder="Pilihan jawaban dipisahkan tanda | (contoh: A | B | C | D)"
                              className="w-full rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 px-3 py-1.5 text-xs"
                            />
                            <div className="grid grid-cols-2 gap-2">
                              <input
                                type="text"
                                value={block.contentJson.answer || ''}
                                onChange={(e) => updateBlockJson(bi, { answer: e.target.value })}
                                placeholder="Kunci Jawaban"
                                className="rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 px-3 py-1.5 text-xs"
                              />
                              <input
                                type="text"
                                value={block.contentJson.explanation || ''}
                                onChange={(e) => updateBlockJson(bi, { explanation: e.target.value })}
                                placeholder="Pembahasan singkat"
                                className="rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 px-3 py-1.5 text-xs"
                              />
                            </div>
                          </div>
                        )}

                        {['image', 'video', 'audio', 'button_link'].includes(block.blockType) && (
                          <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
                            <input
                              type="text"
                              value={block.contentJson.url || ''}
                              onChange={(e) => updateBlockJson(bi, { url: e.target.value })}
                              placeholder="URL media atau tautan"
                              className="rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 px-3 py-1.5 text-xs"
                            />
                            <input
                              type="text"
                              value={
                                block.contentJson.caption ||
                                block.contentJson.title ||
                                block.contentJson.label ||
                                ''
                              }
                              onChange={(e) =>
                                updateBlockJson(bi, {
                                  caption: e.target.value,
                                  title: e.target.value,
                                  label: e.target.value,
                                })
                              }
                              placeholder="Judul / Keterangan"
                              className="rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 px-3 py-1.5 text-xs"
                            />
                          </div>
                        )}

                        {block.blockType === 'objectives' && (
                          <div className="space-y-2">
                            <input
                              type="text"
                              value={block.contentJson.title || ''}
                              onChange={(e) => updateBlockJson(bi, { title: e.target.value })}
                              placeholder="Judul Tujuan Pembelajaran"
                              className="w-full rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 px-3 py-1.5 text-xs font-semibold"
                            />
                            <textarea
                              rows={3}
                              value={(block.contentJson.items || []).join('\n')}
                              onChange={(e) =>
                                updateBlockJson(bi, {
                                  items: e.target.value.split('\n').filter((l) => l.trim().length > 0),
                                })
                              }
                              placeholder="Tulis satu tujuan pembelajaran per baris..."
                              className="w-full rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 px-3 py-2 text-xs"
                            />
                          </div>
                        )}

                        {block.blockType === 'glossary' && (
                          <textarea
                            rows={3}
                            value={(block.contentJson.terms || [])
                              .map((t: any) => `${t.term}: ${t.definition}`)
                              .join('\n')}
                            onChange={(e) =>
                              updateBlockJson(bi, {
                                terms: e.target.value
                                  .split('\n')
                                  .filter((l) => l.trim())
                                  .map((line) => {
                                    const [term, ...rest] = line.split(':');
                                    return {
                                      term: (term || '').trim(),
                                      definition: rest.join(':').trim(),
                                    };
                                  }),
                              })
                            }
                            placeholder="Format satu istilah per baris -> Istilah: Definisi singkat"
                            className="w-full rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 px-3 py-2 text-xs"
                          />
                        )}

                        {block.blockType === 'accordion' && (
                          <textarea
                            rows={3}
                            value={(block.contentJson.items || [])
                              .map((it: any) => `${it.title} :: ${it.body}`)
                              .join('\n')}
                            onChange={(e) =>
                              updateBlockJson(bi, {
                                items: e.target.value
                                  .split('\n')
                                  .filter((l) => l.trim())
                                  .map((line) => {
                                    const [t, ...rest] = line.split('::');
                                    return {
                                      title: (t || '').trim(),
                                      body: rest.join('::').trim(),
                                    };
                                  }),
                              })
                            }
                            placeholder="Format per baris -> Judul Bagian :: Isi Penjelasan"
                            className="w-full rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 px-3 py-2 text-xs"
                          />
                        )}

                        {block.blockType === 'table' && (
                          <div className="space-y-2">
                            <input
                              type="text"
                              value={(block.contentJson.headers || []).join(' | ')}
                              onChange={(e) =>
                                updateBlockJson(bi, {
                                  headers: e.target.value.split('|').map((h) => h.trim()),
                                })
                              }
                              placeholder="Header kolom dipisah | (contoh: Istilah | Arti | Contoh)"
                              className="w-full rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 px-3 py-1.5 text-xs font-semibold"
                            />
                            <textarea
                              rows={3}
                              value={(block.contentJson.rows || [])
                                .map((r: string[]) => r.join(' | '))
                                .join('\n')}
                              onChange={(e) =>
                                updateBlockJson(bi, {
                                  rows: e.target.value
                                    .split('\n')
                                    .filter((l) => l.trim())
                                    .map((line) => line.split('|').map((c) => c.trim())),
                                })
                              }
                              placeholder="Baris data dipisah | per kolom, satu baris per entri"
                              className="w-full rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 px-3 py-2 text-xs"
                            />
                          </div>
                        )}

                        {(block.blockType === 'concept_map' || block.blockType === 'diagram') && (
                          <div className="space-y-2">
                            <input
                              type="text"
                              value={block.contentJson.center || block.contentJson.title || ''}
                              onChange={(e) =>
                                updateBlockJson(bi, {
                                  center: e.target.value,
                                  title: e.target.value,
                                })
                              }
                              placeholder="Konsep Utama / Judul Diagram"
                              className="w-full rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 px-3 py-1.5 text-xs font-semibold"
                            />
                            <textarea
                              rows={3}
                              value={(block.contentJson.branches || [])
                                .map((br: any) => `${br.label}: ${br.detail}`)
                                .join('\n')}
                              onChange={(e) =>
                                updateBlockJson(bi, {
                                  branches: e.target.value
                                    .split('\n')
                                    .filter((l) => l.trim())
                                    .map((line) => {
                                      const [label, ...rest] = line.split(':');
                                      return {
                                        label: (label || '').trim(),
                                        detail: rest.join(':').trim(),
                                      };
                                    }),
                                })
                              }
                              placeholder="Format cabang per baris -> Nama Cabang: Penjelasan singkat"
                              className="w-full rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 px-3 py-2 text-xs"
                            />
                          </div>
                        )}

                        {block.blockType === 'simulation' && (
                          <div className="space-y-2">
                            <input
                              type="text"
                              value={block.contentJson.title || ''}
                              onChange={(e) => updateBlockJson(bi, { title: e.target.value })}
                              placeholder="Judul Simulasi Interaktif (contoh: Simulasi Pertumbuhan Eksponensial)"
                              className="w-full rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 px-3 py-1.5 text-xs font-semibold"
                            />
                            <input
                              type="text"
                              value={block.contentJson.description || ''}
                              onChange={(e) => updateBlockJson(bi, { description: e.target.value })}
                              placeholder="Instruksi eksplorasi parameter untuk siswa..."
                              className="w-full rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 px-3 py-1.5 text-xs"
                            />
                          </div>
                        )}
                      </div>
                    ))
                  )}
                </div>
              </div>
            )}
          </div>
        </div>
      )}

      {/* Live Reader Preview Modal */}
      {showPreview && (
        <EbookReader
          previewData={{
            ebook: {
              title: title || 'Pratinjau E-Book',
              subjectName: selectedSubjectName,
              format,
              fileUrl,
              allowDownload,
            },
            chapters,
          }}
          onClose={() => setShowPreview(false)}
        />
      )}
    </div>
  );
};
