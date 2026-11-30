import React, { useEffect, useState } from 'react';
import { motion } from 'motion/react';
import {
  ArrowDown,
  ArrowUp,
  Award,
  CheckCircle2,
  Clock,
  Download,
  Plus,
  Sparkles,
  Trash2,
  XCircle,
} from 'lucide-react';
import { apiRequest } from '../lib/api';
import { AcademicOverview, AuthUser } from '../types/app';
import { downloadCsvFile } from '../utils/spreadsheet';

const QUESTION_TYPE_LABELS: Record<string, string> = {
  pg: 'Pilihan Ganda',
  pg_kompleks: 'PG Kompleks (Multi Jawaban)',
  benar_salah: 'Benar / Salah',
  isian: 'Isian Singkat',
  esai: 'Esai (Nilai Manual)',
  menjodohkan: 'Menjodohkan',
  drag_drop: 'Urutkan (Drag & Drop)',
  melengkapi: 'Melengkapi Kalimat',
};

interface QuizManagerProps {
  user: AuthUser;
  academic: AcademicOverview | null;
  mode: 'quizzes' | 'question-bank';
  onActiveExamChange?: (active: boolean) => void;
}

export const QuizEngine: React.FC<QuizManagerProps> = ({
  user,
  academic,
  mode,
  onActiveExamChange,
}) => {
  const isStaff = user.role === 'admin' || user.role === 'guru';

  const [quizzes, setQuizzes] = useState<any[]>([]);
  const [bankQuestions, setBankQuestions] = useState<any[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const [info, setInfo] = useState('');

  // Active Quiz Taking State (Student)
  const [activeQuiz, setActiveQuiz] = useState<any | null>(null);
  const [activeQuestions, setActiveQuestions] = useState<any[]>([]);
  const [attemptId, setAttemptId] = useState<number | null>(null);
  const [responses, setResponses] = useState<Record<string, any>>({});
  const [secondsLeft, setSecondsLeft] = useState(0);
  const [quizResult, setQuizResult] = useState<any | null>(null);
  const [submitting, setSubmitting] = useState(false);

  // Create Quiz Form (Staff)
  const [showCreateQuiz, setShowCreateQuiz] = useState(false);
  const [newQuizTitle, setNewQuizTitle] = useState('');
  const [newQuizDesc, setNewQuizDesc] = useState('');
  const [newQuizSubject, setNewQuizSubject] = useState(String(academic?.subjects[0]?.id || ''));
  const [newQuizGrade, setNewQuizGrade] = useState('X');
  const [newQuizTime, setNewQuizTime] = useState(25);
  const [newQuizKkm, setNewQuizKkm] = useState(75);
  const [newQuizShuffle, setNewQuizShuffle] = useState(true);
  const [newQuizRemedial, setNewQuizRemedial] = useState(false);
  const [newQuizEnrichment, setNewQuizEnrichment] = useState(false);
  const [draftQuestions, setDraftQuestions] = useState<any[]>([
    {
      questionType: 'pg',
      prompt: 'Tuliskan pertanyaan pilihan ganda...',
      optionsJson: ['Opsi A', 'Opsi B', 'Opsi C', 'Opsi D'],
      correctAnswerJson: 'Opsi A',
      explanation: 'Pembahasan singkat jawaban benar.',
      points: 20,
      difficulty: 'Sedang',
    },
  ]);

  // Essay Grading Modal (Staff)
  const [gradingQuizId, setGradingQuizId] = useState<number | null>(null);
  const [essays, setEssays] = useState<any[]>([]);

  // Bank Soal creation
  const [bankType, setBankType] = useState('pg');
  const [bankSubject, setBankSubject] = useState(String(academic?.subjects[0]?.id || ''));
  const [bankPrompt, setBankPrompt] = useState('');
  const [bankOptionsText, setBankOptionsText] = useState('Opsi A | Opsi B | Opsi C | Opsi D');
  const [bankAnswer, setBankAnswer] = useState('Opsi A');
  const [bankExplanation, setBankExplanation] = useState('');
  const [bankDifficulty, setBankDifficulty] = useState('Sedang');

  const fetchAll = async () => {
    setLoading(true);
    setError('');
    try {
      const [qRes, bRes] = await Promise.all([
        apiRequest<{ quizzes: any[] }>('/quizzes'),
        isStaff ? apiRequest<{ questions: any[] }>('/questions') : Promise.resolve({ questions: [] }),
      ]);
      setQuizzes(qRes.quizzes || []);
      setBankQuestions(bRes.questions || []);
    } catch (err: any) {
      setError(err.message);
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    fetchAll();
  }, [mode]);

  // Countdown timer during active exam
  useEffect(() => {
    if (!activeQuiz || quizResult || secondsLeft <= 0) return;
    const t = setInterval(() => {
      setSecondsLeft((s) => (s <= 1 ? 0 : s - 1));
    }, 1000);
    return () => clearInterval(t);
  }, [activeQuiz, quizResult, secondsLeft]);

  const startStudentQuiz = async (quizId: number) => {
    setError('');
    setQuizResult(null);
    try {
      const detail = await apiRequest<any>(`/quizzes/${quizId}`);
      const started = await apiRequest<{ attempt: { id: number } }>(`/quizzes/${quizId}/start`, {
        method: 'POST',
      });

      let qs = [...(detail.questions || [])];
      if (detail.quiz.shuffleQuestions) {
        qs = qs.sort(() => Math.random() - 0.5);
      }

      // Initialize drag_drop order & melengkapi blanks
      const initResp: Record<string, any> = {};
      for (const q of qs) {
        if (q.questionType === 'drag_drop' && Array.isArray(q.optionsJson)) {
          initResp[String(q.id)] = [...q.optionsJson];
        } else if (q.questionType === 'pg_kompleks') {
          initResp[String(q.id)] = [];
        } else if (q.questionType === 'menjodohkan') {
          initResp[String(q.id)] = {};
        } else if (q.questionType === 'melengkapi') {
          initResp[String(q.id)] = ['', ''];
        }
      }

      setActiveQuiz(detail.quiz);
      setActiveQuestions(qs);
      setAttemptId(started.attempt.id);
      setResponses(initResp);
      setSecondsLeft((detail.quiz.timeLimitMinutes || 20) * 60);
      onActiveExamChange?.(true);
    } catch (err: any) {
      setError(err.message);
    }
  };

  const handleSubmitQuiz = async () => {
    if (!activeQuiz || submitting) return;
    setSubmitting(true);
    try {
      const res = await apiRequest<any>(`/quizzes/${activeQuiz.id}/submit`, {
        method: 'POST',
        body: { attemptId, responses },
      });
      setQuizResult(res);
      onActiveExamChange?.(false);
      fetchAll();
    } catch (err: any) {
      setError(err.message);
    } finally {
      setSubmitting(false);
    }
  };

  const handleCreateQuiz = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!newQuizTitle.trim()) return;
    try {
      await apiRequest('/quizzes', {
        method: 'POST',
        body: {
          title: newQuizTitle.trim(),
          description: newQuizDesc,
          subjectId: newQuizSubject ? Number(newQuizSubject) : null,
          gradeLevel: newQuizGrade,
          timeLimitMinutes: newQuizTime,
          kkm: newQuizKkm,
          shuffleQuestions: newQuizShuffle,
          isRemedial: newQuizRemedial,
          isEnrichment: newQuizEnrichment,
          questions: draftQuestions,
        },
      });
      setShowCreateQuiz(false);
      setNewQuizTitle('');
      setNewQuizDesc('');
      setInfo('Kuis baru berhasil dipublikasikan.');
      fetchAll();
    } catch (err: any) {
      setError(err.message);
    }
  };

  const handleAddBankQuestion = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!bankPrompt.trim()) return;
    try {
      const opts =
        bankType === 'benar_salah'
          ? ['Benar', 'Salah']
          : ['pg', 'pg_kompleks', 'drag_drop'].includes(bankType)
          ? bankOptionsText.split('|').map((s) => s.trim())
          : [];
      const correct =
        bankType === 'pg_kompleks' || bankType === 'drag_drop' || bankType === 'melengkapi'
          ? bankAnswer.split('|').map((s) => s.trim())
          : bankAnswer.trim();

      await apiRequest('/questions', {
        method: 'POST',
        body: {
          subjectId: bankSubject ? Number(bankSubject) : null,
          questionType: bankType,
          prompt: bankPrompt.trim(),
          optionsJson: opts,
          correctAnswerJson: correct,
          explanation: bankExplanation,
          difficulty: bankDifficulty,
          points: 10,
        },
      });
      setBankPrompt('');
      setBankExplanation('');
      setInfo('Soal berhasil disimpan ke Bank Soal.');
      fetchAll();
    } catch (err: any) {
      setError(err.message);
    }
  };

  const openEssayGrading = async (quizId: number) => {
    setGradingQuizId(quizId);
    try {
      const res = await apiRequest<{ essays: any[] }>(`/quizzes/${quizId}/essays`);
      setEssays(res.essays || []);
    } catch (err: any) {
      setError(err.message);
    }
  };

  const saveEssayGrade = async (answerId: number, points: number, feedback: string) => {
    await apiRequest(`/answers/${answerId}/grade`, {
      method: 'PATCH',
      body: { earnedPoints: points, teacherFeedback: feedback },
    });
    setInfo('Nilai esai siswa berhasil disimpan.');
    if (gradingQuizId) openEssayGrading(gradingQuizId);
  };

  const exportGradesCsv = async () => {
    const res = await apiRequest<{ grades: any[] }>('/grades');
    const rows = (res.grades || []).map((g) => [
      g.studentName || '-',
      g.nis || '-',
      g.className || '-',
      g.subjectName || '-',
      g.title,
      g.score,
      g.kkm,
      g.score >= g.kkm ? 'Tuntas' : 'Remedial',
    ]);
    downloadCsvFile(
      'rekap-nilai-ma-mafatihul-huda.csv',
      ['Nama Siswa', 'NIS', 'Kelas', 'Mata Pelajaran', 'Judul Evaluasi', 'Nilai', 'KKM', 'Status'],
      rows
    );
  };

  // ---------------- STUDENT ACTIVE QUIZ RUNNER ----------------
  if (activeQuiz) {
    const mins = Math.floor(secondsLeft / 60);
    const secs = secondsLeft % 60;

    return (
      <div className="max-w-3xl mx-auto space-y-6">
        <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-[#111B18] p-5 flex flex-wrap items-center justify-between gap-4">
          <div>
            <p className="text-xs font-semibold text-emerald-700 dark:text-emerald-400">
              {activeQuiz.subjectName} · KKTP {activeQuiz.kkm}
            </p>
            <h2 className="text-lg font-bold mt-0.5">{activeQuiz.title}</h2>
          </div>
          {!quizResult && (
            <div className="flex items-center gap-2 rounded-lg border border-amber-300 dark:border-amber-700 bg-amber-50 dark:bg-amber-950/40 px-3.5 py-2 text-sm font-bold font-mono-num text-amber-800 dark:text-amber-300">
              <Clock className="h-4 w-4" />
              {String(mins).padStart(2, '0')}:{String(secs).padStart(2, '0')}
            </div>
          )}
        </div>

        {quizResult ? (
          <motion.div
            initial={{ opacity: 0, scale: 0.96 }}
            animate={{ opacity: 1, scale: 1 }}
            className="space-y-6"
          >
            <div className="rounded-2xl border border-emerald-200 dark:border-emerald-800 bg-white dark:bg-[#111B18] p-8 text-center space-y-3">
              <div className="mx-auto h-14 w-14 rounded-2xl bg-emerald-100 dark:bg-emerald-900/60 text-emerald-700 dark:text-emerald-300 flex items-center justify-center">
                {quizResult.isPassed ? <Sparkles className="h-7 w-7" /> : <Award className="h-7 w-7" />}
              </div>
              <h3 className="text-2xl font-bold">
                {quizResult.isPassed
                  ? 'Alhamdulillah, Evaluasi Tuntas!'
                  : 'Evaluasi Selesai — Tetap Semangat!'}
              </h3>
              <p className="text-4xl font-bold font-mono-num text-emerald-700 dark:text-emerald-400">
                {quizResult.normalizedScore} / 100
              </p>
              <p className="text-sm text-slate-600 dark:text-slate-300">
                +{quizResult.xpEarned} XP ditambahkan · Level {quizResult.level}
                {quizResult.hasEssay
                  ? ' · Jawaban esai menunggu penilaian manual guru.'
                  : ''}
              </p>
              <div className="pt-3">
                <button
                  type="button"
                  onClick={() => {
                    setActiveQuiz(null);
                    setQuizResult(null);
                  }}
                  className="rounded-lg bg-emerald-700 px-5 py-2.5 text-sm font-semibold text-white hover:bg-emerald-800"
                >
                  Kembali ke Daftar Kuis
                </button>
              </div>
            </div>

            {quizResult.showExplanation && (
              <div className="space-y-3">
                <h4 className="text-base font-bold">Pembahasan Jawaban</h4>
                {(quizResult.review || []).map((item: any, idx: number) => (
                  <div
                    key={idx}
                    className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-[#111B18] p-4 space-y-2"
                  >
                    <div className="flex items-start justify-between gap-2">
                      <p className="text-sm font-semibold">
                        {idx + 1}. {item.prompt}
                      </p>
                      <span className="text-xs font-mono-num font-semibold shrink-0">
                        {item.isCorrect === null
                          ? 'Menunggu Guru'
                          : item.isCorrect
                          ? `+${item.earnedPoints} poin`
                          : '0 poin'}
                      </span>
                    </div>
                    <p className="text-xs text-slate-500">
                      Jawaban Anda:{' '}
                      <span className="font-medium text-slate-800 dark:text-slate-200">
                        {typeof item.response === 'object'
                          ? JSON.stringify(item.response)
                          : String(item.response || '-')}
                      </span>
                    </p>
                    {item.explanation && (
                      <p className="text-xs text-emerald-800 dark:text-emerald-300 bg-emerald-50/70 dark:bg-emerald-950/30 rounded-lg p-2.5">
                        Pembahasan: {item.explanation}
                      </p>
                    )}
                  </div>
                ))}
              </div>
            )}
          </motion.div>
        ) : (
          <div className="space-y-4">
            {activeQuestions.map((q, idx) => {
              const val = responses[String(q.id)];
              return (
                <div
                  key={q.id}
                  className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-[#111B18] p-5 space-y-3"
                >
                  <div className="flex items-center justify-between text-xs text-slate-500">
                    <span>
                      Soal {idx + 1} · {QUESTION_TYPE_LABELS[q.questionType] || q.questionType}
                    </span>
                    <span className="font-mono-num">{q.points} poin</span>
                  </div>
                  <p className="text-sm font-semibold leading-relaxed">{q.prompt}</p>

                  {/* 1. PG & 2. Benar/Salah */}
                  {(q.questionType === 'pg' || q.questionType === 'benar_salah') && (
                    <div className="space-y-2">
                      {(Array.isArray(q.optionsJson) ? q.optionsJson : ['Benar', 'Salah']).map(
                        (opt: string, oi: number) => (
                          <label
                            key={oi}
                            className={`flex items-center gap-3 rounded-lg border px-3.5 py-2.5 text-sm cursor-pointer transition-colors ${
                              val === opt
                                ? 'border-emerald-600 bg-emerald-50 dark:bg-emerald-950/40 font-medium'
                                : 'border-slate-200 dark:border-slate-700 hover:bg-slate-50 dark:hover:bg-slate-800/40'
                            }`}
                          >
                            <input
                              type="radio"
                              name={`q-${q.id}`}
                              checked={val === opt}
                              onChange={() => setResponses((p) => ({ ...p, [String(q.id)]: opt }))}
                              className="accent-emerald-700"
                            />
                            <span>{opt}</span>
                          </label>
                        )
                      )}
                    </div>
                  )}

                  {/* 3. PG Kompleks */}
                  {q.questionType === 'pg_kompleks' && (
                    <div className="space-y-2">
                      {(Array.isArray(q.optionsJson) ? q.optionsJson : []).map(
                        (opt: string, oi: number) => {
                          const arr: string[] = Array.isArray(val) ? val : [];
                          const checked = arr.includes(opt);
                          return (
                            <label
                              key={oi}
                              className={`flex items-center gap-3 rounded-lg border px-3.5 py-2.5 text-sm cursor-pointer ${
                                checked
                                  ? 'border-emerald-600 bg-emerald-50 dark:bg-emerald-950/40 font-medium'
                                  : 'border-slate-200 dark:border-slate-700'
                              }`}
                            >
                              <input
                                type="checkbox"
                                checked={checked}
                                onChange={() => {
                                  const next = checked
                                    ? arr.filter((x) => x !== opt)
                                    : [...arr, opt];
                                  setResponses((p) => ({ ...p, [String(q.id)]: next }));
                                }}
                                className="accent-emerald-700"
                              />
                              <span>{opt}</span>
                            </label>
                          );
                        }
                      )}
                    </div>
                  )}

                  {/* 4. Isian Singkat */}
                  {q.questionType === 'isian' && (
                    <input
                      type="text"
                      value={val || ''}
                      onChange={(e) => setResponses((p) => ({ ...p, [String(q.id)]: e.target.value }))}
                      placeholder="Ketik jawaban singkat Anda..."
                      className="w-full rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900 px-3.5 py-2.5 text-sm"
                    />
                  )}

                  {/* 5. Esai */}
                  {q.questionType === 'esai' && (
                    <textarea
                      rows={4}
                      value={val || ''}
                      onChange={(e) => setResponses((p) => ({ ...p, [String(q.id)]: e.target.value }))}
                      placeholder="Tuliskan uraian jawaban esai Anda dengan jelas..."
                      className="w-full rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900 px-3.5 py-2.5 text-sm"
                    />
                  )}

                  {/* 6. Menjodohkan */}
                  {q.questionType === 'menjodohkan' && q.optionsJson?.left && (
                    <div className="space-y-2.5">
                      {(q.optionsJson.left as string[]).map((leftItem: string) => (
                        <div key={leftItem} className="grid grid-cols-1 sm:grid-cols-2 gap-2 items-center">
                          <span className="text-sm font-medium px-3 py-2 rounded-lg bg-slate-50 dark:bg-slate-900">
                            {leftItem}
                          </span>
                          <select
                            value={val?.[leftItem] || ''}
                            onChange={(e) =>
                              setResponses((p) => ({
                                ...p,
                                [String(q.id)]: { ...(p[String(q.id)] || {}), [leftItem]: e.target.value },
                              }))
                            }
                            className="rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900 px-3 py-2 text-sm"
                          >
                            <option value="">-- Pilih pasangan --</option>
                            {(q.optionsJson.right as string[]).map((rightItem: string) => (
                              <option key={rightItem} value={rightItem}>
                                {rightItem}
                              </option>
                            ))}
                          </select>
                        </div>
                      ))}
                    </div>
                  )}

                  {/* 7. Drag & Drop Ordering */}
                  {q.questionType === 'drag_drop' && Array.isArray(val) && (
                    <div className="space-y-1.5">
                      {val.map((item: string, di: number) => (
                        <div
                          key={item}
                          className="flex items-center justify-between rounded-lg border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-900 px-3.5 py-2 text-sm"
                        >
                          <span>
                            <strong className="font-mono-num mr-2 text-emerald-700">{di + 1}.</strong>
                            {item}
                          </span>
                          <div className="flex gap-1">
                            <button
                              type="button"
                              aria-label="Naikkan urutan"
                              disabled={di === 0}
                              onClick={() => {
                                const next = [...val];
                                [next[di - 1], next[di]] = [next[di], next[di - 1]];
                                setResponses((p) => ({ ...p, [String(q.id)]: next }));
                              }}
                              className="p-1 rounded border border-slate-300 dark:border-slate-700 disabled:opacity-30"
                            >
                              <ArrowUp className="h-3.5 w-3.5" />
                            </button>
                            <button
                              type="button"
                              aria-label="Turunkan urutan"
                              disabled={di === val.length - 1}
                              onClick={() => {
                                const next = [...val];
                                [next[di + 1], next[di]] = [next[di], next[di + 1]];
                                setResponses((p) => ({ ...p, [String(q.id)]: next }));
                              }}
                              className="p-1 rounded border border-slate-300 dark:border-slate-700 disabled:opacity-30"
                            >
                              <ArrowDown className="h-3.5 w-3.5" />
                            </button>
                          </div>
                        </div>
                      ))}
                    </div>
                  )}

                  {/* 8. Melengkapi Kalimat */}
                  {q.questionType === 'melengkapi' && (
                    <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                      {[0, 1].map((bi) => (
                        <input
                          key={bi}
                          type="text"
                          value={(Array.isArray(val) ? val[bi] : '') || ''}
                          onChange={(e) => {
                            const next = Array.isArray(val) ? [...val] : ['', ''];
                            next[bi] = e.target.value;
                            setResponses((p) => ({ ...p, [String(q.id)]: next }));
                          }}
                          placeholder={`Isian bagian [${bi + 1}]`}
                          className="rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900 px-3 py-2 text-sm"
                        />
                      ))}
                    </div>
                  )}
                </div>
              );
            })}

            <div className="flex items-center justify-between pt-2">
              <button
                type="button"
                onClick={() => {
                  setActiveQuiz(null);
                  onActiveExamChange?.(false);
                }}
                className="rounded-lg border border-slate-300 dark:border-slate-700 px-4 py-2.5 text-sm font-medium"
              >
                Batalkan
              </button>
              <button
                type="button"
                disabled={submitting}
                onClick={handleSubmitQuiz}
                className="rounded-lg bg-emerald-700 px-6 py-2.5 text-sm font-semibold text-white hover:bg-emerald-800 disabled:opacity-50"
              >
                {submitting ? 'Memeriksa Jawaban...' : 'Kumpulkan Jawaban Kuis'}
              </button>
            </div>
          </div>
        )}
      </div>
    );
  }

  // ---------------- BANK SOAL MODE ----------------
  if (mode === 'question-bank') {
    return (
      <div className="space-y-6">
        <div className="flex flex-wrap items-center justify-between gap-4">
          <div>
            <h2 className="text-xl font-bold">Bank Soal Madrasah</h2>
            <p className="text-sm text-slate-500">
              Kelola koleksi butir soal dari 8 tipe evaluasi untuk dipakai ulang pada kuis maupun remedial.
            </p>
          </div>
        </div>

        {info && (
          <div className="rounded-lg border border-emerald-200 bg-emerald-50 dark:bg-emerald-950/50 px-4 py-3 text-sm text-emerald-800 dark:text-emerald-200">
            {info}
          </div>
        )}

        <form
          onSubmit={handleAddBankQuestion}
          className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-[#111B18] p-5 space-y-4"
        >
          <h3 className="text-sm font-bold">Tambah Soal Baru ke Bank Soal</h3>
          <div className="grid grid-cols-1 md:grid-cols-3 gap-3">
            <select
              value={bankSubject}
              onChange={(e) => setBankSubject(e.target.value)}
              className="rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900 px-3 py-2 text-sm"
            >
              {(academic?.subjects || []).map((s) => (
                <option key={s.id} value={s.id}>
                  {s.name}
                </option>
              ))}
            </select>
            <select
              value={bankType}
              onChange={(e) => setBankType(e.target.value)}
              className="rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900 px-3 py-2 text-sm"
            >
              {Object.entries(QUESTION_TYPE_LABELS).map(([k, v]) => (
                <option key={k} value={k}>
                  {v}
                </option>
              ))}
            </select>
            <select
              value={bankDifficulty}
              onChange={(e) => setBankDifficulty(e.target.value)}
              className="rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900 px-3 py-2 text-sm"
            >
              <option value="Mudah">Tingkat Mudah</option>
              <option value="Sedang">Tingkat Sedang</option>
              <option value="Sulit">Tingkat Sulit</option>
            </select>
          </div>
          <textarea
            rows={2}
            required
            value={bankPrompt}
            onChange={(e) => setBankPrompt(e.target.value)}
            placeholder="Tulis redaksi pertanyaan soal..."
            className="w-full rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900 px-3.5 py-2 text-sm"
          />
          <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
            <input
              type="text"
              value={bankOptionsText}
              onChange={(e) => setBankOptionsText(e.target.value)}
              placeholder="Pilihan dipisah tanda | (untuk PG / PG Kompleks / Drag Drop)"
              className="rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900 px-3 py-2 text-xs"
            />
            <input
              type="text"
              value={bankAnswer}
              onChange={(e) => setBankAnswer(e.target.value)}
              placeholder="Kunci jawaban (pisahkan dengan | jika multi jawaban)"
              className="rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900 px-3 py-2 text-xs"
            />
          </div>
          <div className="flex flex-wrap items-center gap-3">
            <input
              type="text"
              value={bankExplanation}
              onChange={(e) => setBankExplanation(e.target.value)}
              placeholder="Pembahasan jawaban..."
              className="flex-1 rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900 px-3 py-2 text-xs"
            />
            <button
              type="submit"
              className="inline-flex items-center gap-1.5 rounded-lg bg-emerald-700 px-4 py-2 text-xs font-semibold text-white hover:bg-emerald-800"
            >
              <Plus className="h-4 w-4" /> Simpan ke Bank Soal
            </button>
          </div>
        </form>

        <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-[#111B18] overflow-hidden">
          <div className="overflow-x-auto">
            <table className="w-full text-sm text-left">
              <thead className="bg-slate-50 dark:bg-slate-900/70 text-xs text-slate-500 border-b border-slate-200 dark:border-slate-800">
                <tr>
                  <th className="px-4 py-3">Pertanyaan</th>
                  <th className="px-4 py-3">Mapel</th>
                  <th className="px-4 py-3">Tipe</th>
                  <th className="px-4 py-3">Tingkat</th>
                  <th className="px-4 py-3 text-right">Aksi</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100 dark:divide-slate-800">
                {bankQuestions.map((q) => (
                  <tr key={q.id} className="hover:bg-slate-50/70 dark:hover:bg-slate-900/40">
                    <td className="px-4 py-3 max-w-md">
                      <p className="font-medium line-clamp-2">{q.prompt}</p>
                      <p className="text-xs text-slate-500 mt-0.5">{q.quizTitle}</p>
                    </td>
                    <td className="px-4 py-3 text-xs">{q.subjectName}</td>
                    <td className="px-4 py-3 text-xs">{QUESTION_TYPE_LABELS[q.questionType] || q.questionType}</td>
                    <td className="px-4 py-3 text-xs">{q.difficulty}</td>
                    <td className="px-4 py-3 text-right">
                      <button
                        type="button"
                        aria-label="Hapus soal"
                        onClick={async () => {
                          await apiRequest(`/questions/${q.id}`, { method: 'DELETE' });
                          fetchAll();
                        }}
                        className="text-red-600 hover:underline text-xs"
                      >
                        Hapus
                      </button>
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

  // ---------------- QUIZZES LIST & MANAGEMENT ----------------
  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-4">
        <div>
          <h2 className="text-xl font-bold">Kuis & Evaluasi Pembelajaran</h2>
          <p className="text-sm text-slate-500">
            {isStaff
              ? 'Buat kuis multi-tipe, atur KKTP & waktu, nilai esai secara manual, atau ekspor nilai ke Excel/CSV.'
              : 'Kerjakan evaluasi interaktif, pantau ketuntasan KKTP, dan ikuti remedial bila diperlukan.'}
          </p>
        </div>
        {isStaff && (
          <div className="flex items-center gap-2">
            <button
              type="button"
              onClick={exportGradesCsv}
              className="inline-flex items-center gap-1.5 rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900 px-3.5 py-2 text-xs font-semibold hover:bg-slate-50 dark:hover:bg-slate-800"
            >
              <Download className="h-4 w-4" />
              Export Nilai Excel/CSV
            </button>
            <button
              type="button"
              onClick={() => setShowCreateQuiz((v) => !v)}
              className="inline-flex items-center gap-1.5 rounded-lg bg-emerald-700 px-4 py-2 text-xs font-semibold text-white hover:bg-emerald-800"
            >
              <Plus className="h-4 w-4" />
              Buat Kuis Baru
            </button>
          </div>
        )}
      </div>

      {error && (
        <div className="rounded-lg border border-red-200 bg-red-50 px-4 py-3 text-sm text-red-700">
          {error}
        </div>
      )}
      {info && (
        <div className="rounded-lg border border-emerald-200 bg-emerald-50 dark:bg-emerald-950/50 px-4 py-3 text-sm text-emerald-800 dark:text-emerald-200">
          {info}
        </div>
      )}

      {showCreateQuiz && isStaff && (
        <form
          onSubmit={handleCreateQuiz}
          className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-[#111B18] p-5 space-y-4"
        >
          <h3 className="text-base font-bold">Buat Kuis Interaktif Baru</h3>
          <div className="grid grid-cols-1 md:grid-cols-3 gap-3">
            <input
              type="text"
              required
              value={newQuizTitle}
              onChange={(e) => setNewQuizTitle(e.target.value)}
              placeholder="Judul Kuis"
              className="md:col-span-2 rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900 px-3.5 py-2 text-sm"
            />
            <select
              value={newQuizSubject}
              onChange={(e) => setNewQuizSubject(e.target.value)}
              className="rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900 px-3 py-2 text-sm"
            >
              {(academic?.subjects || []).map((s) => (
                <option key={s.id} value={s.id}>
                  {s.name}
                </option>
              ))}
            </select>
            <select
              value={newQuizGrade}
              onChange={(e) => setNewQuizGrade(e.target.value)}
              className="rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900 px-3 py-2 text-sm"
            >
              <option value="X">Kelas X</option>
              <option value="XI">Kelas XI</option>
              <option value="XII">Kelas XII</option>
            </select>
            <input
              type="number"
              min={5}
              value={newQuizTime}
              onChange={(e) => setNewQuizTime(Number(e.target.value))}
              placeholder="Durasi (menit)"
              className="rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900 px-3 py-2 text-sm"
            />
            <input
              type="number"
              min={50}
              max={100}
              value={newQuizKkm}
              onChange={(e) => setNewQuizKkm(Number(e.target.value))}
              placeholder="KKM / KKTP"
              className="rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900 px-3 py-2 text-sm"
            />
          </div>
          <div className="flex flex-wrap gap-4 text-xs">
            <label className="inline-flex items-center gap-1.5">
              <input
                type="checkbox"
                checked={newQuizShuffle}
                onChange={(e) => setNewQuizShuffle(e.target.checked)}
                className="accent-emerald-700"
              />
              Acak Urutan Soal
            </label>
            <label className="inline-flex items-center gap-1.5">
              <input
                type="checkbox"
                checked={newQuizRemedial}
                onChange={(e) => setNewQuizRemedial(e.target.checked)}
                className="accent-emerald-700"
              />
              Mode Remedial
            </label>
            <label className="inline-flex items-center gap-1.5">
              <input
                type="checkbox"
                checked={newQuizEnrichment}
                onChange={(e) => setNewQuizEnrichment(e.target.checked)}
                className="accent-emerald-700"
              />
              Mode Pengayaan
            </label>
          </div>

          <div className="space-y-3 border-t border-slate-200 dark:border-slate-800 pt-3">
            <div className="flex items-center justify-between">
              <p className="text-xs font-bold">Daftar Butir Soal ({draftQuestions.length})</p>
              <button
                type="button"
                onClick={() =>
                  setDraftQuestions((prev) => [
                    ...prev,
                    {
                      questionType: 'pg',
                      prompt: '',
                      optionsJson: ['Opsi A', 'Opsi B', 'Opsi C', 'Opsi D'],
                      correctAnswerJson: 'Opsi A',
                      explanation: '',
                      points: 20,
                    },
                  ])
                }
                className="text-xs font-semibold text-emerald-700 hover:underline"
              >
                + Tambah Butir Soal
              </button>
            </div>
            {draftQuestions.map((dq, idx) => (
              <div key={idx} className="rounded-lg border border-slate-200 dark:border-slate-700 p-3 space-y-2">
                <div className="flex items-center gap-2">
                  <select
                    value={dq.questionType}
                    onChange={(e) =>
                      setDraftQuestions((prev) =>
                        prev.map((x, i) => (i === idx ? { ...x, questionType: e.target.value } : x))
                      )
                    }
                    className="rounded border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900 px-2 py-1 text-xs"
                  >
                    {Object.entries(QUESTION_TYPE_LABELS).map(([k, v]) => (
                      <option key={k} value={k}>
                        {v}
                      </option>
                    ))}
                  </select>
                  <input
                    type="text"
                    value={dq.prompt}
                    onChange={(e) =>
                      setDraftQuestions((prev) =>
                        prev.map((x, i) => (i === idx ? { ...x, prompt: e.target.value } : x))
                      )
                    }
                    placeholder="Pertanyaan..."
                    className="flex-1 rounded border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900 px-2.5 py-1 text-xs"
                  />
                  <input
                    type="text"
                    value={
                      Array.isArray(dq.correctAnswerJson)
                        ? dq.correctAnswerJson.join('|')
                        : dq.correctAnswerJson
                    }
                    onChange={(e) =>
                      setDraftQuestions((prev) =>
                        prev.map((x, i) =>
                          i === idx ? { ...x, correctAnswerJson: e.target.value } : x
                        )
                      )
                    }
                    placeholder="Kunci jawaban"
                    className="w-36 rounded border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900 px-2 py-1 text-xs"
                  />
                </div>
              </div>
            ))}
          </div>

          <div className="flex justify-end gap-2">
            <button
              type="button"
              onClick={() => setShowCreateQuiz(false)}
              className="rounded-lg border border-slate-300 dark:border-slate-700 px-4 py-2 text-xs font-medium"
            >
              Batal
            </button>
            <button
              type="submit"
              className="rounded-lg bg-emerald-700 px-5 py-2 text-xs font-semibold text-white hover:bg-emerald-800"
            >
              Simpan & Publikasikan Kuis
            </button>
          </div>
        </form>
      )}

      {/* Manual Essay Grading Drawer */}
      {gradingQuizId && (
        <div className="rounded-xl border border-amber-300 dark:border-amber-800 bg-white dark:bg-[#111B18] p-5 space-y-4">
          <div className="flex items-center justify-between">
            <h3 className="text-sm font-bold">Penilaian Manual Jawaban Esai</h3>
            <button
              type="button"
              onClick={() => setGradingQuizId(null)}
              className="text-xs text-slate-500 hover:underline"
            >
              Tutup
            </button>
          </div>
          {essays.length === 0 ? (
            <p className="text-xs text-slate-500">Belum ada jawaban esai siswa yang perlu dinilai pada kuis ini.</p>
          ) : (
            essays.map((es) => (
              <EssayGradeRow key={es.answerId} item={es} onSave={saveEssayGrade} />
            ))
          )}
        </div>
      )}

      {/* Quiz Cards Grid */}
      {loading ? (
        <p className="text-sm text-slate-500">Memuat daftar kuis...</p>
      ) : quizzes.length === 0 ? (
        <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-[#111B18] p-10 text-center text-sm text-slate-500">
          Belum ada kuis yang tersedia.
        </div>
      ) : (
        <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-4">
          {quizzes.map((q) => (
            <div
              key={q.id}
              className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-[#111B18] p-5 flex flex-col justify-between gap-4"
            >
              <div className="space-y-2">
                <div className="flex items-center gap-2 text-xs text-slate-500 dark:text-slate-400">
                  <span className="font-semibold text-emerald-700 dark:text-emerald-400">
                    {q.subjectName}
                  </span>
                  <span aria-hidden="true">·</span>
                  <span>{q.className}</span>
                  {q.isRemedial && (
                    <>
                      <span aria-hidden="true">·</span>
                      <span className="font-semibold text-amber-700 dark:text-amber-400">Remedial</span>
                    </>
                  )}
                </div>
                <h3 className="text-base font-bold text-slate-900 dark:text-white leading-snug">
                  {q.title}
                </h3>
                <p className="text-xs text-slate-600 dark:text-slate-300 line-clamp-2">
                  {q.description || 'Evaluasi pemahaman materi madrasah.'}
                </p>
                <div className="flex items-center gap-3 pt-1 text-xs text-slate-500 font-mono-num">
                  <span>{q.questionCount} soal</span>
                  <span>·</span>
                  <span>{q.timeLimitMinutes} menit</span>
                  <span>·</span>
                  <span>KKTP {q.kkm}</span>
                </div>
              </div>

              <div className="pt-3 border-t border-slate-100 dark:border-slate-800 flex items-center justify-between gap-2">
                {user.role === 'siswa' ? (
                  <>
                    {q.latestAttempt && q.latestAttempt.status !== 'in_progress' ? (
                      <span className="inline-flex items-center gap-1 text-xs font-semibold text-emerald-700 dark:text-emerald-400 font-mono-num">
                        {q.latestAttempt.isPassed ? (
                          <CheckCircle2 className="h-3.5 w-3.5" />
                        ) : (
                          <XCircle className="h-3.5 w-3.5 text-amber-600" />
                        )}
                        Skor: {q.latestAttempt.totalScore}
                      </span>
                    ) : (
                      <span className="text-xs text-slate-500">Belum dikerjakan</span>
                    )}
                    <button
                      type="button"
                      onClick={() => startStudentQuiz(q.id)}
                      className="rounded-lg bg-emerald-700 px-3.5 py-2 text-xs font-semibold text-white hover:bg-emerald-800"
                    >
                      {q.latestAttempt ? 'Kerjakan Ulang' : 'Mulai Kuis'}
                    </button>
                  </>
                ) : (
                  <div className="w-full flex items-center justify-between gap-2">
                    <button
                      type="button"
                      onClick={() => openEssayGrading(q.id)}
                      className="text-xs font-semibold text-emerald-700 dark:text-emerald-400 hover:underline"
                    >
                      Nilai Esai ({q.attemptCount} percobaan)
                    </button>
                    <button
                      type="button"
                      aria-label={`Hapus kuis ${q.title}`}
                      onClick={async () => {
                        await apiRequest(`/quizzes/${q.id}`, { method: 'DELETE' });
                        fetchAll();
                      }}
                      className="text-slate-400 hover:text-red-600 p-1"
                    >
                      <Trash2 className="h-4 w-4" />
                    </button>
                  </div>
                )}
              </div>
            </div>
          ))}
        </div>
      )}
    </div>
  );
};

const EssayGradeRow: React.FC<{
  item: any;
  onSave: (id: number, pts: number, fb: string) => void;
}> = ({ item, onSave }) => {
  const [pts, setPts] = useState(item.earnedPoints || 0);
  const [fb, setFb] = useState(item.teacherFeedback || '');
  return (
    <div className="rounded-lg border border-slate-200 dark:border-slate-700 p-3.5 space-y-2 text-xs">
      <div className="flex justify-between">
        <strong>{item.studentName}</strong>
        <span className="font-mono-num text-slate-500">Maks. {item.maxPoints} poin</span>
      </div>
      <p className="text-slate-500">{item.questionPrompt}</p>
      <p className="rounded bg-slate-50 dark:bg-slate-900 p-2.5 text-sm">
        {String(item.responseJson || '-')}
      </p>
      <div className="flex flex-wrap items-center gap-2 pt-1">
        <input
          type="number"
          min={0}
          max={item.maxPoints}
          value={pts}
          onChange={(e) => setPts(Number(e.target.value))}
          className="w-24 rounded border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900 px-2.5 py-1.5"
        />
        <input
          type="text"
          value={fb}
          onChange={(e) => setFb(e.target.value)}
          placeholder="Catatan umpan balik guru..."
          className="flex-1 rounded border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900 px-2.5 py-1.5"
        />
        <button
          type="button"
          onClick={() => onSave(item.answerId, pts, fb)}
          className="rounded-lg bg-emerald-700 px-3 py-1.5 font-semibold text-white hover:bg-emerald-800"
        >
          Simpan Nilai
        </button>
      </div>
    </div>
  );
};
