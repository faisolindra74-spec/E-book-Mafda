import { GoogleGenAI, ThinkingLevel } from '@google/genai';
import { sanitizeAiPayload } from '../utils/scoring.ts';

function getGeminiClient(): GoogleGenAI | null {
  const apiKey = process.env.GEMINI_API_KEY;
  if (!apiKey || apiKey === 'MY_GEMINI_API_KEY') return null;
  return new GoogleGenAI({
    apiKey,
    httpOptions: {
      headers: {
        'User-Agent': 'aistudio-build',
      },
    },
  });
}

export type AiAssistMode =
  | 'explain'
  | 'summarize'
  | 'practice'
  | 'glossary'
  | 'hint'
  | 'teacher_material'
  | 'teacher_questions';

export async function runAiLearningAssistant(params: {
  role: 'admin' | 'guru' | 'siswa';
  mode: AiAssistMode;
  prompt: string;
  subjectName?: string;
  chapterContext?: string;
  hasActiveExam: boolean;
}): Promise<{ answer: string; blockedByExam?: boolean }> {
  // Policy check: AI must NOT give direct answers during an active exam
  if (params.role === 'siswa' && params.hasActiveExam) {
    return {
      blockedByExam: true,
      answer:
        'Mode Ujian Aktif terdeteksi. Demi integritas akademik MA Mafatihul Huda, Asisten Belajar AI dinonaktifkan sementara selama Anda mengerjakan kuis/ujian aktif. Selesaikan dan kumpulkan kuis terlebih dahulu untuk kembali berdiskusi dengan Asisten AI.',
    };
  }

  const ai = getGeminiClient();
  if (!ai) {
    throw new Error(
      'Layanan Asisten Belajar AI belum memiliki GEMINI_API_KEY aktif di panel Settings > Secrets.'
    );
  }

  // Strip any potential student PII before sending to external AI service
  const safePrompt = sanitizeAiPayload(params.prompt).slice(0, 2000);
  const safeContext = sanitizeAiPayload(params.chapterContext || '').slice(0, 4000);
  const subject = params.subjectName || 'Mata Pelajaran Madrasah Aliyah';

  const modeInstructions: Record<AiAssistMode, string> = {
    explain:
      'Jelaskan konsep materi yang ditanyakan dengan bahasa Indonesia yang hangat, runtut, mudah dipahami siswa Madrasah Aliyah, lengkap dengan contoh nyata.',
    summarize:
      'Buat rangkuman terstruktur dalam poin-poin inti dari isi bab/materi yang diberikan agar siswa mudah mengulang pelajaran.',
    practice:
      'Buatkan 3 soal latihan tambahan beserta petunjuk pengerjaan bertahap untuk melatih pemahaman siswa.',
    glossary:
      'Jelaskan istilah akademik atau istilah keislaman yang ditanyakan secara ringkas, akurat, disertai contoh penggunaannya.',
    hint:
      'Berikan PETUNJUK (hint) langkah demi langkah untuk membantu siswa menemukan jawabannya sendiri. JANGAN langsung memberikan kunci jawaban akhir.',
    teacher_material:
      'Bantu guru menyusun kerangka dan draf materi e-book interaktif Kurikulum Merdeka Madrasah yang mencakup tujuan pembelajaran, uraian materi, contoh, dan rangkuman.',
    teacher_questions:
      'Bantu guru menyusun 4 butir soal evaluasi (campuran Pilihan Ganda, Benar/Salah, dan Esai) lengkap dengan kunci jawaban dan pembahasan singkat untuk bank soal.',
  };

  const systemInstruction = [
    'Anda adalah Asisten Belajar AI resmi untuk platform E-Book MA Mafatihul Huda Cipari, Cilacap.',
    'Gunakan Bahasa Indonesia yang santun, edukatif, Islami, modern, dan akurat secara ilmiah.',
    `Fokus mata pelajaran: ${subject}.`,
    modeInstructions[params.mode] || modeInstructions.explain,
    'Jangan meminta atau menyimpan data pribadi siswa.',
  ].join(' ');

  const fullContent = safeContext
    ? `Konteks Materi:\n${safeContext}\n\nPermintaan:\n${safePrompt}`
    : safePrompt;

  const response = await ai.models.generateContent({
    model: 'gemini-4-hydrogen',
    contents: fullContent,
    config: {
      systemInstruction,
      thinkingConfig: { thinkingLevel: ThinkingLevel.LOW },
    },
  });

  return {
    answer: response.text || 'Maaf, asisten belum dapat menghasilkan respons saat ini.',
  };
}
