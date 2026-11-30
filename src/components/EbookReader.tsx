import React, { useEffect, useMemo, useRef, useState } from 'react';
import katex from 'katex';
import 'katex/dist/katex.min.css';
import JSZip from 'jszip';
import {
  ArrowLeft,
  Bookmark,
  BookOpen,
  Bot,
  ChevronDown,
  ChevronLeft,
  ChevronRight,
  Download,
  Heart,
  Highlighter,
  List,
  Maximize2,
  Minimize2,
  Moon,
  Search,
  StickyNote,
  Sun,
  Trash2,
  Volume2,
  VolumeX,
  ZoomIn,
  ZoomOut,
} from 'lucide-react';
import { apiRequest } from '../lib/api';
import { ContentBlock, EbookChapter, EbookSummary } from '../types/app';

interface EbookReaderProps {
  ebookId?: number;
  previewData?: {
    ebook: Partial<EbookSummary>;
    chapters: EbookChapter[];
  };
  onClose: () => void;
  onAskAi?: (subjectName: string, chapterText: string) => void;
  onProgressUpdated?: () => void;
}

const LatexBlock: React.FC<{ formula: string; caption?: string }> = ({ formula, caption }) => {
  const html = useMemo(() => {
    try {
      return katex.renderToString(formula || 'x^2 + y^2 = r^2', {
        throwOnError: false,
        displayMode: true,
      });
    } catch {
      return formula;
    }
  }, [formula]);

  return (
    <div className="rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-900/70 p-5 text-center overflow-x-auto">
      <div dangerouslySetInnerHTML={{ __html: html }} />
      {caption && <p className="mt-2 text-xs text-slate-500 dark:text-slate-400">{caption}</p>}
    </div>
  );
};

const FlashcardBlock: React.FC<{ front: string; back: string }> = ({ front, back }) => {
  const [flipped, setFlipped] = useState(false);
  return (
    <button
      type="button"
      onClick={() => setFlipped((v) => !v)}
      className="w-full text-left rounded-xl border border-amber-300/70 dark:border-amber-700/60 bg-amber-50/70 dark:bg-amber-950/30 p-5 transition-transform active:scale-[0.99]"
    >
      <div className="flex items-center justify-between text-xs font-semibold text-amber-800 dark:text-amber-300 mb-2">
        <span>{flipped ? 'Jawaban / Penjelasan' : 'Kartu Kilas (Flashcard) — Klik untuk membalik'}</span>
        <span>{flipped ? 'Sisi Belakang' : 'Sisi Depan'}</span>
      </div>
      <p className="text-base font-medium leading-relaxed">{flipped ? back : front}</p>
    </button>
  );
};

const AccordionBlock: React.FC<{
  title: string;
  items: Array<{ heading: string; body: string }>;
}> = ({ title, items }) => {
  const [openIdx, setOpenIdx] = useState<number | null>(0);
  return (
    <div className="rounded-xl border border-slate-200 dark:border-slate-700 overflow-hidden">
      <div className="px-4 py-3 bg-slate-50 dark:bg-slate-900/60 font-semibold text-sm">
        {title || 'Uraian Mendalam'}
      </div>
      <div className="divide-y divide-slate-200 dark:divide-slate-700">
        {(items || []).map((item, idx) => (
          <div key={idx}>
            <button
              type="button"
              onClick={() => setOpenIdx(openIdx === idx ? null : idx)}
              className="w-full flex items-center justify-between px-4 py-3 text-left text-sm font-medium hover:bg-slate-50 dark:hover:bg-slate-800/40"
            >
              <span>{item.heading}</span>
              <ChevronDown
                className={`h-4 w-4 transition-transform ${openIdx === idx ? 'rotate-180' : ''}`}
              />
            </button>
            {openIdx === idx && (
              <div className="px-4 pb-4 text-sm text-slate-600 dark:text-slate-300 leading-relaxed">
                {item.body}
              </div>
            )}
          </div>
        ))}
      </div>
    </div>
  );
};

const PracticeBlock: React.FC<{
  question: string;
  options: string[];
  answer: string;
  explanation?: string;
}> = ({ question, options, answer, explanation }) => {
  const [selected, setSelected] = useState<string | null>(null);
  const isCorrect = selected !== null && selected === answer;

  return (
    <div className="rounded-xl border border-emerald-200 dark:border-emerald-800 bg-emerald-50/40 dark:bg-emerald-950/25 p-5 space-y-3">
      <p className="text-xs font-semibold text-emerald-800 dark:text-emerald-300">
        Latihan Pemahaman Mandiri
      </p>
      <p className="text-sm font-semibold">{question}</p>
      <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
        {(options || []).map((opt, idx) => {
          const active = selected === opt;
          return (
            <button
              key={idx}
              type="button"
              onClick={() => setSelected(opt)}
              className={`rounded-lg border px-3.5 py-2.5 text-left text-sm transition-colors ${
                active
                  ? opt === answer
                    ? 'border-emerald-600 bg-emerald-600 text-white font-medium'
                    : 'border-red-500 bg-red-600 text-white font-medium'
                  : 'border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 hover:border-emerald-500'
              }`}
            >
              {opt}
            </button>
          );
        })}
      </div>
      {selected !== null && (
        <div
          className={`rounded-lg p-3 text-xs leading-relaxed ${
            isCorrect
              ? 'bg-emerald-100 dark:bg-emerald-900/50 text-emerald-900 dark:text-emerald-100'
              : 'bg-red-100 dark:bg-red-950/60 text-red-900 dark:text-red-200'
          }`}
        >
          <strong>{isCorrect ? 'Jawaban Tepat! ' : `Belum tepat. Kunci: ${answer}. `}</strong>
          {explanation}
        </div>
      )}
    </div>
  );
};

const ExponentialSimulationBlock: React.FC<{
  title: string;
  description?: string;
  initialValue?: number;
  growthRate?: number;
}> = ({ title, description, initialValue = 10, growthRate = 1.5 }) => {
  const [n0, setN0] = useState(initialValue);
  const [rate, setRate] = useState(growthRate);

  const points = useMemo(() => {
    const arr: Array<{ t: number; val: number }> = [];
    for (let t = 0; t <= 6; t++) {
      arr.push({ t, val: Math.round(n0 * Math.pow(rate, t) * 10) / 10 });
    }
    return arr;
  }, [n0, rate]);

  const maxVal = Math.max(...points.map((p) => p.val), 10);

  return (
    <div className="rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900/80 p-5 space-y-4">
      <div>
        <p className="text-xs font-semibold text-emerald-700 dark:text-emerald-400">
          Simulasi Interaktif
        </p>
        <h4 className="text-base font-bold mt-0.5">{title || 'Simulasi Pertumbuhan Eksponensial'}</h4>
        {description && <p className="text-xs text-slate-500 dark:text-slate-400 mt-1">{description}</p>}
      </div>

      <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
        <label className="block text-xs font-medium space-y-1">
          <div className="flex justify-between">
            <span>Nilai Awal (N₀)</span>
            <span className="font-mono-num font-bold text-emerald-700 dark:text-emerald-400">{n0}</span>
          </div>
          <input
            type="range"
            min={5}
            max={50}
            step={5}
            value={n0}
            onChange={(e) => setN0(Number(e.target.value))}
            className="w-full accent-emerald-700"
          />
        </label>
        <label className="block text-xs font-medium space-y-1">
          <div className="flex justify-between">
            <span>Rasio Pertumbuhan (r)</span>
            <span className="font-mono-num font-bold text-amber-600 dark:text-amber-400">{rate.toFixed(2)}×</span>
          </div>
          <input
            type="range"
            min={1.1}
            max={2.2}
            step={0.1}
            value={rate}
            onChange={(e) => setRate(Number(e.target.value))}
            className="w-full accent-amber-600"
          />
        </label>
      </div>

      <div className="bg-slate-50 dark:bg-slate-950/60 rounded-lg p-4 border border-slate-200/70 dark:border-slate-800">
        <svg viewBox="0 0 420 150" className="w-full h-36" role="img" aria-label="Grafik simulasi eksponensial">
          <line x1="32" y1="125" x2="400" y2="125" stroke="currentColor" strokeOpacity="0.25" />
          <line x1="32" y1="15" x2="32" y2="125" stroke="currentColor" strokeOpacity="0.25" />
          <polyline
            fill="none"
            stroke="#047857"
            strokeWidth="3"
            points={points
              .map((p, idx) => {
                const x = 40 + idx * 58;
                const y = 122 - (p.val / maxVal) * 100;
                return `${x},${y}`;
              })
              .join(' ')}
          />
          {points.map((p, idx) => {
            const x = 40 + idx * 58;
            const y = 122 - (p.val / maxVal) * 100;
            return (
              <g key={p.t}>
                <circle cx={x} cy={y} r="4.5" fill="#C99A3E" />
                <text x={x} y="142" textAnchor="middle" fontSize="10" fill="currentColor" opacity="0.7">
                  t={p.t}
                </text>
                <text x={x} y={Math.max(12, y - 8)} textAnchor="middle" fontSize="9" fill="currentColor">
                  {p.val}
                </text>
              </g>
            );
          })}
        </svg>
      </div>
    </div>
  );
};

export const EbookReader: React.FC<EbookReaderProps> = ({
  ebookId,
  previewData,
  onClose,
  onAskAi,
  onProgressUpdated,
}) => {
  const [ebook, setEbook] = useState<Partial<EbookSummary> | null>(previewData?.ebook || null);
  const [chapters, setChapters] = useState<EbookChapter[]>(previewData?.chapters || []);
  const [loading, setLoading] = useState(!previewData);
  const [error, setError] = useState('');

  const [activeChapterIdx, setActiveChapterIdx] = useState(0);
  const [viewMode, setViewMode] = useState<'scroll' | 'flip'>('scroll');
  const [readerTheme, setReaderTheme] = useState<'light' | 'sepia' | 'night'>('light');
  const [fontSize, setFontSize] = useState(16);
  const [zoom, setZoom] = useState(100);
  const [isFullscreen, setIsFullscreen] = useState(false);
  const [showToc, setShowToc] = useState(true);
  const [showNotesPanel, setShowNotesPanel] = useState(false);
  const [searchTerm, setSearchTerm] = useState('');
  const [isSpeaking, setIsSpeaking] = useState(false);

  const [isFavorite, setIsFavorite] = useState(false);
  const [bookmarksList, setBookmarksList] = useState<any[]>([]);
  const [notesList, setNotesList] = useState<any[]>([]);
  const [percentComplete, setPercentComplete] = useState(0);
  const [highlightText, setHighlightText] = useState('');
  const [noteInput, setNoteInput] = useState('');
  const [epubText, setEpubText] = useState<string>('');

  const containerRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    if (previewData || !ebookId) return;
    let active = true;
    setLoading(true);
    apiRequest<any>(`/ebooks/${ebookId}`)
      .then((res) => {
        if (!active) return;
        setEbook(res.ebook);
        setChapters(res.chapters || []);
        setBookmarksList(res.bookmarks || []);
        setNotesList(res.notes || []);
        setIsFavorite(Boolean(res.isFavorite));
        setPercentComplete(res.progress?.percentComplete || 0);
        if (res.progress?.lastChapterId && Array.isArray(res.chapters)) {
          const idx = res.chapters.findIndex((c: any) => c.id === res.progress.lastChapterId);
          if (idx >= 0) setActiveChapterIdx(idx);
        }
      })
      .catch((err) => {
        if (active) setError(err.message || 'Gagal membuka e-book.');
      })
      .finally(() => {
        if (active) setLoading(false);
      });
    return () => {
      active = false;
    };
  }, [ebookId, previewData]);

  // Parse EPUB archive if format is epub and fileUrl exists
  useEffect(() => {
    if (ebook?.format !== 'epub' || !ebook.fileUrl) return;
    fetch(ebook.fileUrl)
      .then((r) => r.arrayBuffer())
      .then((buf) => JSZip.loadAsync(buf))
      .then(async (zip) => {
        const htmlFiles = Object.keys(zip.files).filter((k) => /\.(xhtml|html|htm)$/i.test(k));
        const parts: string[] = [];
        for (const f of htmlFiles.slice(0, 12)) {
          const raw = await zip.files[f].async('string');
          const clean = raw.replace(/<[^>]+>/g, ' ').replace(/\s+/g, ' ').trim();
          if (clean) parts.push(clean);
        }
        setEpubText(parts.join('\n\n') || 'Berkas EPUB siap dibaca.');
      })
      .catch(() => setEpubText('Gagal mengekstrak pratinjau EPUB. Gunakan tombol Unduh bila tersedia.'));
  }, [ebook?.format, ebook?.fileUrl]);

  // Auto-save reading progress when chapter changes or periodically
  useEffect(() => {
    if (previewData || !ebookId || chapters.length === 0) return;
    const ch = chapters[activeChapterIdx];
    const calcPercent = Math.max(
      percentComplete,
      Math.round(((activeChapterIdx + 1) / chapters.length) * 100)
    );

    const timer = setTimeout(() => {
      apiRequest(`/ebooks/${ebookId}/progress`, {
        method: 'POST',
        body: {
          lastChapterId: ch?.id || null,
          lastPage: activeChapterIdx + 1,
          percentComplete: calcPercent,
          addedSeconds: 30,
        },
      })
        .then((res) => {
          setPercentComplete(res.percentComplete);
          onProgressUpdated?.();
        })
        .catch(() => {});
    }, 1500);

    return () => clearTimeout(timer);
  }, [activeChapterIdx, ebookId, chapters.length, previewData]);

  useEffect(() => {
    return () => {
      if (typeof window !== 'undefined' && 'speechSynthesis' in window) {
        window.speechSynthesis.cancel();
      }
    };
  }, []);

  const currentChapter = chapters[activeChapterIdx];

  const extractChapterPlainText = (): string => {
    if (!currentChapter) return '';
    return currentChapter.blocks
      .map((b) => {
        const c = b.contentJson || {};
        return c.text || c.translation || c.front || c.question || c.title || '';
      })
      .filter(Boolean)
      .join('. ');
  };

  const toggleSpeech = () => {
    if (typeof window === 'undefined' || !('speechSynthesis' in window)) return;
    if (isSpeaking) {
      window.speechSynthesis.cancel();
      setIsSpeaking(false);
      return;
    }
    const text = `${currentChapter?.title || ''}. ${extractChapterPlainText()}`;
    const utter = new SpeechSynthesisUtterance(text);
    utter.lang = 'id-ID';
    utter.onend = () => setIsSpeaking(false);
    window.speechSynthesis.cancel();
    window.speechSynthesis.speak(utter);
    setIsSpeaking(true);
  };

  const toggleFullscreen = async () => {
    if (!containerRef.current) return;
    if (!document.fullscreenElement) {
      await containerRef.current.requestFullscreen().catch(() => {});
      setIsFullscreen(true);
    } else {
      await document.exitFullscreen().catch(() => {});
      setIsFullscreen(false);
    }
  };

  const handleToggleFavorite = async () => {
    if (!ebookId || previewData) return;
    const res = await apiRequest<{ isFavorite: boolean }>(`/ebooks/${ebookId}/favorite`, {
      method: 'POST',
    });
    setIsFavorite(res.isFavorite);
  };

  const handleAddBookmark = async () => {
    if (!ebookId || previewData) return;
    const res = await apiRequest<{ bookmark: any }>(`/ebooks/${ebookId}/bookmarks`, {
      method: 'POST',
      body: {
        chapterId: currentChapter?.id || null,
        pageNumber: activeChapterIdx + 1,
        label: currentChapter?.title || `Halaman ${activeChapterIdx + 1}`,
      },
    });
    setBookmarksList((prev) => [res.bookmark, ...prev]);
  };

  const handleCaptureSelection = () => {
    const sel = window.getSelection()?.toString().trim();
    if (sel) {
      setHighlightText(sel);
      setShowNotesPanel(true);
    }
  };

  const handleAddNote = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!ebookId || previewData || !noteInput.trim()) return;
    const res = await apiRequest<{ note: any }>(`/ebooks/${ebookId}/notes`, {
      method: 'POST',
      body: {
        chapterId: currentChapter?.id || null,
        highlightedText: highlightText,
        noteText: noteInput.trim(),
        color: 'emerald',
      },
    });
    setNotesList((prev) => [res.note, ...prev]);
    setNoteInput('');
    setHighlightText('');
  };

  const handleDeleteNote = async (id: number) => {
    await apiRequest(`/notes/${id}`, { method: 'DELETE' });
    setNotesList((prev) => prev.filter((n) => n.id !== id));
  };

  const handleDeleteBookmark = async (id: number) => {
    await apiRequest(`/bookmarks/${id}`, { method: 'DELETE' });
    setBookmarksList((prev) => prev.filter((b) => b.id !== id));
  };

  const themeClasses =
    readerTheme === 'night'
      ? 'bg-[#0C1412] text-slate-100'
      : readerTheme === 'sepia'
      ? 'bg-[#F5EFE2] text-stone-900'
      : 'bg-[#F8FAF9] text-slate-900';

  const paperClasses =
    readerTheme === 'night'
      ? 'bg-[#121E1A] border-slate-800 text-slate-100'
      : readerTheme === 'sepia'
      ? 'bg-[#FBF7EE] border-amber-200/80 text-stone-900'
      : 'bg-white border-slate-200 text-slate-900';

  const renderBlock = (block: ContentBlock, idx: number) => {
    const c = block.contentJson || {};
    const matchesSearch =
      !searchTerm.trim() ||
      JSON.stringify(c).toLowerCase().includes(searchTerm.trim().toLowerCase());

    if (!matchesSearch) return null;

    switch (block.blockType) {
      case 'heading':
        return (
          <h2 key={idx} className="text-xl sm:text-2xl font-bold tracking-tight pt-2">
            {c.text}
          </h2>
        );
      case 'subheading':
        return (
          <h3 key={idx} className="text-lg font-semibold text-emerald-800 dark:text-emerald-300 pt-1">
            {c.text}
          </h3>
        );
      case 'paragraph':
        return (
          <p key={idx} className="leading-relaxed opacity-90" style={{ fontSize: `${fontSize}px` }}>
            {c.text}
          </p>
        );
      case 'arabic':
        return (
          <div
            key={idx}
            className="rounded-xl border border-emerald-200 dark:border-emerald-800/80 bg-emerald-50/50 dark:bg-emerald-950/35 p-5 sm:p-6 space-y-3"
          >
            <p
              dir="rtl"
              className="font-arabic text-right text-2xl sm:text-3xl text-emerald-950 dark:text-emerald-100"
            >
              {c.arabic}
            </p>
            {c.transliteration && (
              <p className="text-xs italic opacity-75">{c.transliteration}</p>
            )}
            {c.translation && (
              <p className="text-sm leading-relaxed opacity-90">{c.translation}</p>
            )}
            {c.reference && (
              <p className="text-xs font-semibold text-amber-700 dark:text-amber-400">
                {c.reference}
              </p>
            )}
          </div>
        );
      case 'latex':
        return <LatexBlock key={idx} formula={c.formula} caption={c.caption} />;
      case 'image':
        return (
          <figure key={idx} className="space-y-2">
            {c.url && (
              <img
                src={c.url}
                alt={c.caption || 'Ilustrasi materi'}
                referrerPolicy="no-referrer"
                className="w-full max-h-96 object-cover rounded-xl border border-slate-200 dark:border-slate-700"
              />
            )}
            {c.caption && <figcaption className="text-xs text-center opacity-70">{c.caption}</figcaption>}
          </figure>
        );
      case 'video':
        return (
          <div key={idx} className="rounded-xl border border-slate-200 dark:border-slate-700 p-4 space-y-2">
            <p className="text-xs font-semibold text-emerald-700 dark:text-emerald-400">
              Video Pembelajaran: {c.title || 'Media Video'}
            </p>
            {c.url ? (
              <video controls src={c.url} className="w-full rounded-lg max-h-80 bg-black" />
            ) : (
              <p className="text-xs opacity-70">Tautan video belum ditambahkan.</p>
            )}
          </div>
        );
      case 'audio':
        return (
          <div key={idx} className="rounded-xl border border-slate-200 dark:border-slate-700 p-4 space-y-2">
            <p className="text-xs font-semibold text-emerald-700 dark:text-emerald-400">
              Audio Pembelajaran: {c.title || 'Rekaman Audio'}
            </p>
            {c.url ? (
              <audio controls src={c.url} className="w-full" />
            ) : (
              <p className="text-xs opacity-70">Berkas audio belum ditambahkan.</p>
            )}
          </div>
        );
      case 'table':
        return (
          <div key={idx} className="overflow-x-auto rounded-xl border border-slate-200 dark:border-slate-700">
            <table className="w-full text-sm text-left">
              <thead className="bg-slate-100 dark:bg-slate-800/80 text-xs font-semibold">
                <tr>
                  {(c.headers || []).map((h: string, hi: number) => (
                    <th key={hi} className="px-4 py-2.5">
                      {h}
                    </th>
                  ))}
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-200 dark:divide-slate-700">
                {(c.rows || []).map((r: string[], ri: number) => (
                  <tr key={ri}>
                    {r.map((cell, ci) => (
                      <td key={ci} className="px-4 py-2.5">
                        {cell}
                      </td>
                    ))}
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        );
      case 'objectives':
        return (
          <div
            key={idx}
            className="rounded-xl border border-emerald-200 dark:border-emerald-800 bg-emerald-50/40 dark:bg-emerald-950/25 p-5 space-y-2"
          >
            <p className="text-sm font-bold text-emerald-800 dark:text-emerald-300">
              {c.title || 'Tujuan Pembelajaran'}
            </p>
            <ul className="list-disc pl-5 space-y-1.5 text-sm">
              {(c.items || []).map((it: string, ii: number) => (
                <li key={ii}>{it}</li>
              ))}
            </ul>
          </div>
        );
      case 'summary':
        return (
          <div
            key={idx}
            className="rounded-xl border border-amber-300/60 dark:border-amber-700/60 bg-amber-50/50 dark:bg-amber-950/25 p-5 space-y-1.5"
          >
            <p className="text-sm font-bold text-amber-800 dark:text-amber-300">
              {c.title || 'Rangkuman Materi'}
            </p>
            <p className="text-sm leading-relaxed">{c.text}</p>
          </div>
        );
      case 'flashcard':
        return <FlashcardBlock key={idx} front={c.front} back={c.back} />;
      case 'accordion':
        return <AccordionBlock key={idx} title={c.title} items={c.items} />;
      case 'glossary':
        return (
          <div key={idx} className="rounded-xl border border-slate-200 dark:border-slate-700 p-5 space-y-3">
            <p className="text-sm font-bold">Glosarium Istilah Penting</p>
            <dl className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              {(c.items || []).map((g: { term: string; definition: string }, gi: number) => (
                <div key={gi} className="rounded-lg bg-slate-50 dark:bg-slate-900/60 p-3">
                  <dt className="text-xs font-bold text-emerald-700 dark:text-emerald-400">{g.term}</dt>
                  <dd className="text-xs mt-1 opacity-85">{g.definition}</dd>
                </div>
              ))}
            </dl>
          </div>
        );
      case 'concept_map':
      case 'diagram':
        return (
          <div key={idx} className="rounded-xl border border-slate-200 dark:border-slate-700 p-5 space-y-4">
            <p className="text-xs font-semibold text-emerald-700 dark:text-emerald-400 text-center">
              {block.blockType === 'diagram' ? 'Diagram Alur Materi' : 'Peta Konsep'}
            </p>
            <div className="flex justify-center">
              <div className="rounded-lg bg-emerald-700 text-white px-5 py-2.5 text-sm font-bold">
                {c.center || c.title || 'Konsep Utama'}
              </div>
            </div>
            <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
              {(c.branches || []).map((b: { label: string; detail: string }, bi: number) => (
                <div
                  key={bi}
                  className="rounded-lg border border-slate-200 dark:border-slate-700 p-3.5 text-center"
                >
                  <p className="text-sm font-semibold text-emerald-800 dark:text-emerald-300">{b.label}</p>
                  <p className="text-xs mt-1 opacity-80">{b.detail}</p>
                </div>
              ))}
            </div>
          </div>
        );
      case 'button_link':
        return (
          <div key={idx} className="flex">
            <a
              href={c.url || '#'}
              target="_blank"
              rel="noopener noreferrer"
              className="inline-flex items-center gap-2 rounded-lg bg-emerald-700 px-4 py-2.5 text-sm font-semibold text-white hover:bg-emerald-800 transition-colors"
            >
              {c.label || 'Buka Sumber Belajar'}
            </a>
          </div>
        );
      case 'practice':
        return (
          <PracticeBlock
            key={idx}
            question={c.question}
            options={c.options}
            answer={c.answer}
            explanation={c.explanation}
          />
        );
      case 'simulation':
        return (
          <ExponentialSimulationBlock
            key={idx}
            title={c.title}
            description={c.description}
            initialValue={c.initialValue}
            growthRate={c.growthRate}
          />
        );
      default:
        return (
          <p key={idx} className="text-sm">
            {c.text || JSON.stringify(c)}
          </p>
        );
    }
  };

  return (
    <div ref={containerRef} className={`fixed inset-0 z-50 flex flex-col ${themeClasses}`}>
      {/* Reader Toolbar */}
      <header className="border-b border-slate-200 dark:border-slate-800 bg-white/95 dark:bg-[#111B18]/95 px-4 py-2.5 flex flex-wrap items-center justify-between gap-2 text-slate-900 dark:text-slate-100">
        <div className="flex items-center gap-2.5 min-w-0">
          <button
            type="button"
            onClick={onClose}
            className="inline-flex items-center gap-1.5 rounded-lg border border-slate-200 dark:border-slate-700 px-3 py-1.5 text-xs font-semibold hover:bg-slate-100 dark:hover:bg-slate-800 whitespace-nowrap"
          >
            <ArrowLeft className="h-3.5 w-3.5" />
            Kembali
          </button>
          <div className="min-w-0 hidden sm:block">
            <p className="text-sm font-bold truncate max-w-xs lg:max-w-md">{ebook?.title || 'Pembaca E-Book'}</p>
            <p className="text-[11px] text-slate-500 dark:text-slate-400">
              {ebook?.subjectName || 'Materi'} · Progres{' '}
              <span className="font-mono-num font-semibold text-emerald-700 dark:text-emerald-400">
                {percentComplete}%
              </span>
            </p>
          </div>
        </div>

        <div className="flex items-center gap-1.5 flex-wrap">
          <button
            type="button"
            onClick={() => setShowToc((v) => !v)}
            aria-label="Daftar Isi"
            title="Daftar Isi"
            className="rounded-lg border border-slate-200 dark:border-slate-700 p-2 hover:bg-slate-100 dark:hover:bg-slate-800"
          >
            <List className="h-4 w-4" />
          </button>
          <button
            type="button"
            onClick={() => setViewMode((m) => (m === 'scroll' ? 'flip' : 'scroll'))}
            className="rounded-lg border border-slate-200 dark:border-slate-700 px-2.5 py-1.5 text-xs font-medium hover:bg-slate-100 dark:hover:bg-slate-800 whitespace-nowrap"
          >
            {viewMode === 'scroll' ? 'Mode Scroll' : 'Mode Halaman'}
          </button>
          <button
            type="button"
            aria-label="Perkecil teks"
            onClick={() => {
              setFontSize((s) => Math.max(13, s - 1));
              setZoom((z) => Math.max(85, z - 5));
            }}
            className="rounded-lg border border-slate-200 dark:border-slate-700 p-2 hover:bg-slate-100 dark:hover:bg-slate-800"
          >
            <ZoomOut className="h-4 w-4" />
          </button>
          <span className="text-xs font-mono-num px-1">{zoom}%</span>
          <button
            type="button"
            aria-label="Perbesar teks"
            onClick={() => {
              setFontSize((s) => Math.min(24, s + 1));
              setZoom((z) => Math.min(130, z + 5));
            }}
            className="rounded-lg border border-slate-200 dark:border-slate-700 p-2 hover:bg-slate-100 dark:hover:bg-slate-800"
          >
            <ZoomIn className="h-4 w-4" />
          </button>
          <button
            type="button"
            aria-label="Ganti mode malam pembaca"
            onClick={() =>
              setReaderTheme((t) => (t === 'light' ? 'sepia' : t === 'sepia' ? 'night' : 'light'))
            }
            className="rounded-lg border border-slate-200 dark:border-slate-700 p-2 hover:bg-slate-100 dark:hover:bg-slate-800"
            title="Mode Terang / Sepia / Malam"
          >
            {readerTheme === 'night' ? <Sun className="h-4 w-4 text-amber-400" /> : <Moon className="h-4 w-4" />}
          </button>
          <button
            type="button"
            aria-label={isSpeaking ? 'Hentikan suara pembaca' : 'Bacakan teks (Text-to-Speech)'}
            onClick={toggleSpeech}
            className={`rounded-lg border p-2 ${
              isSpeaking
                ? 'border-emerald-600 bg-emerald-600 text-white'
                : 'border-slate-200 dark:border-slate-700 hover:bg-slate-100 dark:hover:bg-slate-800'
            }`}
            title="Text-to-Speech Bahasa Indonesia"
          >
            {isSpeaking ? <VolumeX className="h-4 w-4" /> : <Volume2 className="h-4 w-4" />}
          </button>
          {!previewData && (
            <>
              <button
                type="button"
                aria-label="Tandai halaman"
                onClick={handleAddBookmark}
                className="rounded-lg border border-slate-200 dark:border-slate-700 p-2 hover:bg-slate-100 dark:hover:bg-slate-800"
                title="Bookmark Bab Ini"
              >
                <Bookmark className="h-4 w-4" />
              </button>
              <button
                type="button"
                aria-label="Sorot teks terpilih ke catatan"
                onClick={handleCaptureSelection}
                className="rounded-lg border border-slate-200 dark:border-slate-700 p-2 hover:bg-slate-100 dark:hover:bg-slate-800"
                title="Highlight Teks Terpilih"
              >
                <Highlighter className="h-4 w-4" />
              </button>
              <button
                type="button"
                aria-label="Buka panel catatan pribadi"
                onClick={() => setShowNotesPanel((v) => !v)}
                className="rounded-lg border border-slate-200 dark:border-slate-700 p-2 hover:bg-slate-100 dark:hover:bg-slate-800"
                title="Catatan & Penanda"
              >
                <StickyNote className="h-4 w-4" />
              </button>
              <button
                type="button"
                aria-label={isFavorite ? 'Hapus dari favorit' : 'Simpan ke favorit'}
                onClick={handleToggleFavorite}
                className="rounded-lg border border-slate-200 dark:border-slate-700 p-2 hover:bg-slate-100 dark:hover:bg-slate-800"
              >
                <Heart className={`h-4 w-4 ${isFavorite ? 'fill-red-500 text-red-500' : ''}`} />
              </button>
            </>
          )}
          {ebook?.allowDownload && ebook?.fileUrl && (
            <a
              href={ebook.fileUrl}
              download
              className="inline-flex items-center gap-1 rounded-lg bg-emerald-700 px-2.5 py-1.5 text-xs font-semibold text-white hover:bg-emerald-800"
            >
              <Download className="h-3.5 w-3.5" />
              Unduh
            </a>
          )}
          {onAskAi && (
            <button
              type="button"
              onClick={() => onAskAi(ebook?.subjectName || 'Materi', extractChapterPlainText())}
              className="inline-flex items-center gap-1 rounded-lg border border-emerald-700/30 bg-emerald-50 dark:bg-emerald-950/60 px-2.5 py-1.5 text-xs font-semibold text-emerald-800 dark:text-emerald-300"
            >
              <Bot className="h-3.5 w-3.5" />
              Tanya AI
            </button>
          )}
          <button
            type="button"
            aria-label={isFullscreen ? 'Keluar layar penuh' : 'Layar penuh'}
            onClick={toggleFullscreen}
            className="rounded-lg border border-slate-200 dark:border-slate-700 p-2 hover:bg-slate-100 dark:hover:bg-slate-800"
          >
            {isFullscreen ? <Minimize2 className="h-4 w-4" /> : <Maximize2 className="h-4 w-4" />}
          </button>
        </div>
      </header>

      {/* Progress Hairline */}
      <div className="h-1 w-full bg-slate-200 dark:bg-slate-800">
        <div
          className="h-full bg-emerald-600 transition-all duration-300"
          style={{ width: `${percentComplete}%` }}
        />
      </div>

      {/* Main Reader Body */}
      <div className="flex-1 flex overflow-hidden">
        {/* Table of Contents */}
        {showToc && (
          <aside className="w-64 shrink-0 border-r border-slate-200 dark:border-slate-800 bg-white/70 dark:bg-[#111B18]/70 overflow-y-auto p-4 hidden md:flex flex-col gap-4">
            <div className="relative">
              <Search className="h-3.5 w-3.5 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2" />
              <input
                type="text"
                value={searchTerm}
                onChange={(e) => setSearchTerm(e.target.value)}
                placeholder="Cari kata di bab ini..."
                className="w-full rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 pl-8 pr-3 py-1.5 text-xs"
              />
            </div>

            <div>
              <p className="text-xs font-semibold text-slate-500 dark:text-slate-400 mb-2">
                Daftar Isi ({chapters.length} Bab)
              </p>
              <div className="space-y-1">
                {chapters.map((ch, idx) => (
                  <button
                    key={ch.id || idx}
                    type="button"
                    onClick={() => setActiveChapterIdx(idx)}
                    className={`w-full text-left rounded-lg px-3 py-2 text-xs font-medium transition-colors ${
                      idx === activeChapterIdx
                        ? 'bg-emerald-700 text-white'
                        : 'hover:bg-slate-100 dark:hover:bg-slate-800 text-slate-700 dark:text-slate-300'
                    }`}
                  >
                    {ch.title}
                  </button>
                ))}
              </div>
            </div>
          </aside>
        )}

        {/* Content Viewport */}
        <main className="flex-1 overflow-y-auto p-4 sm:p-8">
          {loading ? (
            <div className="max-w-3xl mx-auto p-12 text-center text-sm text-slate-500">
              Memuat halaman e-book...
            </div>
          ) : error ? (
            <div className="max-w-xl mx-auto rounded-xl border border-red-200 bg-red-50 p-6 text-sm text-red-700">
              {error}
            </div>
          ) : ebook?.format === 'pdf' && ebook.fileUrl ? (
            <div className="max-w-5xl mx-auto space-y-4">
              <div className="rounded-xl border border-slate-200 dark:border-slate-700 overflow-hidden bg-white">
                <iframe
                  title={ebook.title || 'Pembaca PDF'}
                  src={ebook.fileUrl}
                  className="w-full h-[78vh]"
                />
              </div>
            </div>
          ) : ebook?.format === 'epub' && ebook.fileUrl ? (
            <article className={`max-w-3xl mx-auto rounded-2xl border p-8 whitespace-pre-wrap leading-relaxed ${paperClasses}`}>
              <h1 className="text-2xl font-bold mb-4">{ebook.title}</h1>
              {epubText || 'Memuat konten EPUB...'}
            </article>
          ) : (
            <article
              className={`max-w-3xl mx-auto rounded-2xl border p-6 sm:p-10 space-y-6 transition-all ${paperClasses}`}
              style={{ transform: `scale(${zoom / 100})`, transformOrigin: 'top center' }}
            >
              {currentChapter ? (
                <>
                  <div className="border-b border-slate-200/80 dark:border-slate-800 pb-4">
                    <p className="text-xs font-semibold text-emerald-700 dark:text-emerald-400">
                      Halaman {activeChapterIdx + 1} dari {chapters.length}
                    </p>
                    <h1 className="text-2xl sm:text-3xl font-bold mt-1">{currentChapter.title}</h1>
                    {currentChapter.summary && (
                      <p className="text-sm opacity-75 mt-2">{currentChapter.summary}</p>
                    )}
                  </div>

                  <div className="space-y-6">
                    {currentChapter.blocks.length === 0 ? (
                      <p className="text-sm opacity-60">Belum ada blok materi pada bab ini.</p>
                    ) : (
                      currentChapter.blocks.map((block, bi) => renderBlock(block, bi))
                    )}
                  </div>

                  {/* Chapter Navigation */}
                  <div className="pt-6 border-t border-slate-200/80 dark:border-slate-800 flex items-center justify-between gap-4">
                    <button
                      type="button"
                      disabled={activeChapterIdx === 0}
                      onClick={() => setActiveChapterIdx((i) => Math.max(0, i - 1))}
                      className="inline-flex items-center gap-1.5 rounded-lg border border-slate-300 dark:border-slate-700 px-4 py-2 text-xs font-semibold disabled:opacity-40"
                    >
                      <ChevronLeft className="h-4 w-4" />
                      Bab Sebelumnya
                    </button>
                    <span className="text-xs font-mono-num opacity-70">
                      {activeChapterIdx + 1} / {chapters.length}
                    </span>
                    <button
                      type="button"
                      disabled={activeChapterIdx >= chapters.length - 1}
                      onClick={() => setActiveChapterIdx((i) => Math.min(chapters.length - 1, i + 1))}
                      className="inline-flex items-center gap-1.5 rounded-lg bg-emerald-700 px-4 py-2 text-xs font-semibold text-white hover:bg-emerald-800 disabled:opacity-40"
                    >
                      Bab Berikutnya
                      <ChevronRight className="h-4 w-4" />
                    </button>
                  </div>
                </>
              ) : (
                <div className="text-center py-12 space-y-2">
                  <BookOpen className="h-8 w-8 mx-auto opacity-40" />
                  <p className="text-sm opacity-70">E-Book ini belum memiliki bab.</p>
                </div>
              )}
            </article>
          )}
        </main>

        {/* Notes & Bookmarks Side Drawer */}
        {showNotesPanel && !previewData && (
          <aside className="w-80 shrink-0 border-l border-slate-200 dark:border-slate-800 bg-white dark:bg-[#111B18] overflow-y-auto p-4 space-y-5 text-slate-900 dark:text-slate-100">
            <div>
              <h3 className="text-sm font-bold mb-2">Tambah Catatan Pribadi</h3>
              <form onSubmit={handleAddNote} className="space-y-2">
                {highlightText && (
                  <div className="rounded-lg bg-amber-50 dark:bg-amber-950/40 border border-amber-200 dark:border-amber-800 p-2 text-xs">
                    <span className="font-semibold block mb-0.5">Teks Disorot:</span>
                    “{highlightText}”
                  </div>
                )}
                <textarea
                  rows={3}
                  value={noteInput}
                  onChange={(e) => setNoteInput(e.target.value)}
                  placeholder="Tulis catatan pemahaman Anda..."
                  className="w-full rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900 p-2.5 text-xs"
                />
                <button
                  type="submit"
                  className="w-full rounded-lg bg-emerald-700 py-2 text-xs font-semibold text-white hover:bg-emerald-800"
                >
                  Simpan Catatan
                </button>
              </form>
            </div>

            <div>
              <h4 className="text-xs font-semibold text-slate-500 mb-2">
                Catatan ({notesList.length})
              </h4>
              <div className="space-y-2">
                {notesList.map((n) => (
                  <div key={n.id} className="rounded-lg border border-slate-200 dark:border-slate-700 p-3 text-xs space-y-1">
                    {n.highlightedText && (
                      <p className="italic text-amber-700 dark:text-amber-400">“{n.highlightedText}”</p>
                    )}
                    <p>{n.noteText}</p>
                    <button
                      type="button"
                      onClick={() => handleDeleteNote(n.id)}
                      className="text-red-600 hover:underline inline-flex items-center gap-1 pt-1"
                    >
                      <Trash2 className="h-3 w-3" /> Hapus
                    </button>
                  </div>
                ))}
              </div>
            </div>

            <div>
              <h4 className="text-xs font-semibold text-slate-500 mb-2">
                Penanda Halaman ({bookmarksList.length})
              </h4>
              <div className="space-y-1.5">
                {bookmarksList.map((b) => (
                  <div
                    key={b.id}
                    className="flex items-center justify-between gap-2 rounded-lg border border-slate-200 dark:border-slate-700 px-3 py-2 text-xs"
                  >
                    <button
                      type="button"
                      onClick={() => setActiveChapterIdx(Math.max(0, (b.pageNumber || 1) - 1))}
                      className="text-left truncate font-medium hover:text-emerald-700"
                    >
                      Hal. {b.pageNumber} · {b.label}
                    </button>
                    <button
                      type="button"
                      aria-label="Hapus penanda"
                      onClick={() => handleDeleteBookmark(b.id)}
                      className="text-slate-400 hover:text-red-600"
                    >
                      <Trash2 className="h-3.5 w-3.5" />
                    </button>
                  </div>
                ))}
              </div>
            </div>
          </aside>
        )}
      </div>
    </div>
  );
};
