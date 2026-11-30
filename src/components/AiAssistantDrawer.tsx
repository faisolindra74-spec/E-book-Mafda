import React, { useState } from 'react';
import { Bot, Lock, Send, ShieldAlert, X } from 'lucide-react';
import { apiRequest } from '../lib/api';
import { AuthUser } from '../types/app';

interface AiAssistantDrawerProps {
  isOpen: boolean;
  onClose: () => void;
  user: AuthUser;
  activeExam: boolean;
  contextSubject?: string;
  contextChapterText?: string;
}

interface ChatEntry {
  id: string;
  sender: 'user' | 'ai';
  text: string;
  blocked?: boolean;
}

export const AiAssistantDrawer: React.FC<AiAssistantDrawerProps> = ({
  isOpen,
  onClose,
  user,
  activeExam,
  contextSubject,
  contextChapterText,
}) => {
  const isTeacherOrAdmin = user.role === 'guru' || user.role === 'admin';

  const modes = isTeacherOrAdmin
    ? [
        { id: 'teacher_material', label: 'Draf Materi E-Book' },
        { id: 'teacher_questions', label: 'Buat Bank Soal' },
        { id: 'summarize', label: 'Rangkum Bab' },
        { id: 'explain', label: 'Jelaskan Konsep' },
      ]
    : [
        { id: 'explain', label: 'Jelaskan Materi' },
        { id: 'summarize', label: 'Rangkum Bab' },
        { id: 'practice', label: 'Latihan Tambahan' },
        { id: 'glossary', label: 'Arti Istilah' },
        { id: 'hint', label: 'Petunjuk Soal' },
      ];

  const [mode, setMode] = useState(modes[0].id);
  const [prompt, setPrompt] = useState('');
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState('');
  const [messages, setMessages] = useState<ChatEntry[]>([
    {
      id: 'welcome',
      sender: 'ai',
      text: isTeacherOrAdmin
        ? 'Assalamu’alaikum Bapak/Ibu Guru. Saya siap membantu menyusun kerangka materi e-book interaktif, rangkuman bab, atau draf bank soal sesuai Kurikulum Merdeka Madrasah.'
        : 'Assalamu’alaikum! Saya Asisten Belajar AI MA Mafatihul Huda. Pilih mode belajar di atas untuk memahami materi sulit, merangkum bab, mencari arti istilah, atau berlatih soal tambahan.',
    },
  ]);

  if (!isOpen) return null;

  const handleSend = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!prompt.trim() || loading) return;

    const userText = prompt.trim();
    setMessages((prev) => [...prev, { id: String(Date.now()), sender: 'user', text: userText }]);
    setPrompt('');
    setError('');
    setLoading(true);

    try {
      const res = await apiRequest<{ answer: string; blockedByExam?: boolean }>('/ai/assist', {
        method: 'POST',
        body: {
          mode,
          prompt: userText,
          subjectName: contextSubject || '',
          chapterContext: contextChapterText || '',
          activeExam,
        },
      });
      setMessages((prev) => [
        ...prev,
        {
          id: String(Date.now() + 1),
          sender: 'ai',
          text: res.answer,
          blocked: res.blockedByExam,
        },
      ]);
    } catch (err: any) {
      setError(err.message || 'Gagal terhubung dengan Asisten Belajar AI.');
    } finally {
      setLoading(false);
    }
  };

  return (
    <div className="fixed inset-0 z-50 flex justify-end">
      <div className="fixed inset-0 bg-black/40" onClick={onClose} aria-hidden="true" />
      <aside className="relative w-full max-w-md bg-white dark:bg-[#111B18] h-full flex flex-col border-l border-slate-200 dark:border-slate-800 shadow-2xl">
        <div className="flex items-center justify-between px-5 py-4 border-b border-slate-200 dark:border-slate-800">
          <div className="flex items-center gap-2.5">
            <div className="h-8 w-8 rounded-lg bg-emerald-700 text-white flex items-center justify-center">
              <Bot className="h-4 w-4" />
            </div>
            <div>
              <h2 className="text-sm font-bold text-slate-900 dark:text-white">
                Asisten Belajar AI
              </h2>
              <p className="text-[11px] text-slate-500 dark:text-slate-400">
                {contextSubject ? `Konteks: ${contextSubject}` : 'MA Mafatihul Huda Cipari'}
              </p>
            </div>
          </div>
          <button
            type="button"
            aria-label="Tutup Asisten Belajar AI"
            onClick={onClose}
            className="rounded-lg p-1.5 text-slate-500 hover:bg-slate-100 dark:hover:bg-slate-800"
          >
            <X className="h-4 w-4" />
          </button>
        </div>

        {/* Privacy & Active Exam Guard Notice */}
        <div className="px-5 py-2.5 bg-slate-50 dark:bg-slate-900/70 border-b border-slate-200 dark:border-slate-800 space-y-1.5">
          {activeExam && user.role === 'siswa' ? (
            <div className="flex items-start gap-2 text-xs text-amber-800 dark:text-amber-300">
              <Lock className="h-4 w-4 shrink-0 mt-0.5" />
              <span>
                Mode Ujian Aktif: Asisten AI terkunci sementara agar tidak memberikan jawaban langsung selama ujian berlangsung.
              </span>
            </div>
          ) : (
            <div className="flex items-start gap-2 text-[11px] text-slate-500 dark:text-slate-400">
              <ShieldAlert className="h-3.5 w-3.5 shrink-0 mt-0.5 text-emerald-700 dark:text-emerald-400" />
              <span>
                Privasi terjaga: Data pribadi siswa (nama, NISN, email) tidak dikirimkan ke layanan AI.
              </span>
            </div>
          )}
        </div>

        {/* Mode Selector */}
        <div className="px-5 py-3 border-b border-slate-200 dark:border-slate-800 flex flex-wrap gap-1.5">
          {modes.map((m) => (
            <button
              key={m.id}
              type="button"
              onClick={() => setMode(m.id)}
              className={`rounded-md px-2.5 py-1.5 text-xs font-medium transition-colors whitespace-nowrap ${
                mode === m.id
                  ? 'bg-emerald-700 text-white'
                  : 'bg-slate-100 dark:bg-slate-800 text-slate-700 dark:text-slate-300 hover:bg-slate-200 dark:hover:bg-slate-700'
              }`}
            >
              {m.label}
            </button>
          ))}
        </div>

        {/* Chat Messages */}
        <div className="flex-1 overflow-y-auto p-5 space-y-4">
          {messages.map((msg) => (
            <div
              key={msg.id}
              className={`flex ${msg.sender === 'user' ? 'justify-end' : 'justify-start'}`}
            >
              <div
                className={`max-w-[88%] rounded-xl px-4 py-3 text-sm leading-relaxed whitespace-pre-wrap ${
                  msg.sender === 'user'
                    ? 'bg-emerald-700 text-white'
                    : msg.blocked
                    ? 'bg-amber-50 dark:bg-amber-950/50 border border-amber-300 dark:border-amber-800 text-amber-900 dark:text-amber-200'
                    : 'bg-slate-100 dark:bg-slate-800/80 text-slate-800 dark:text-slate-100'
                }`}
              >
                {msg.text}
              </div>
            </div>
          ))}
          {loading && (
            <div className="text-xs text-slate-500 animate-pulse">
              Asisten AI sedang menyusun penjelasan...
            </div>
          )}
          {error && (
            <div className="rounded-lg border border-red-200 bg-red-50 dark:border-red-900 dark:bg-red-950/50 p-3 text-xs text-red-700 dark:text-red-300">
              {error}
            </div>
          )}
        </div>

        <form
          onSubmit={handleSend}
          className="p-4 border-t border-slate-200 dark:border-slate-800 flex items-center gap-2"
        >
          <input
            type="text"
            value={prompt}
            onChange={(e) => setPrompt(e.target.value)}
            disabled={loading || (activeExam && user.role === 'siswa')}
            placeholder={
              activeExam && user.role === 'siswa'
                ? 'Terkunci selama ujian aktif...'
                : 'Tulis pertanyaan atau topik materi...'
            }
            className="flex-1 rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900 px-3.5 py-2.5 text-sm focus:border-emerald-600 focus:outline-none disabled:opacity-50"
          />
          <button
            type="submit"
            disabled={loading || !prompt.trim() || (activeExam && user.role === 'siswa')}
            aria-label="Kirim pesan ke Asisten AI"
            className="inline-flex h-10 w-10 items-center justify-center rounded-lg bg-emerald-700 text-white hover:bg-emerald-800 disabled:opacity-50 transition-colors shrink-0"
          >
            <Send className="h-4 w-4" />
          </button>
        </form>
      </aside>
    </div>
  );
};
