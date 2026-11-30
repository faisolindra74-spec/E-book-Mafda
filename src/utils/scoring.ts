// Pure evaluation, grading, gamification, and academic progression rules.
// Kept free of I/O so it can be unit-tested deterministically with node:test.

export type QuestionType =
  | 'pg'
  | 'pg_kompleks'
  | 'benar_salah'
  | 'isian'
  | 'esai'
  | 'menjodohkan'
  | 'drag_drop'
  | 'melengkapi';

export interface EvaluatableQuestion {
  id: number;
  questionType: QuestionType;
  correctAnswerJson: unknown;
  points: number;
}

export interface AnswerEvaluation {
  isCorrect: boolean | null; // null = requires manual teacher grading (essay)
  earnedPoints: number;
  requiresManual: boolean;
}

function normalizeText(value: unknown): string {
  return String(value ?? '')
    .trim()
    .toLowerCase()
    .replace(/\s+/g, ' ');
}

export function evaluateQuestionAnswer(
  question: EvaluatableQuestion,
  response: unknown
): AnswerEvaluation {
  const maxPoints = Math.max(0, Number(question.points) || 0);

  switch (question.questionType) {
    case 'esai': {
      return { isCorrect: null, earnedPoints: 0, requiresManual: true };
    }
    case 'pg':
    case 'benar_salah': {
      const ok = normalizeText(response) === normalizeText(question.correctAnswerJson);
      return { isCorrect: ok, earnedPoints: ok ? maxPoints : 0, requiresManual: false };
    }
    case 'isian': {
      const expected = question.correctAnswerJson;
      const actual = normalizeText(response);
      if (Array.isArray(expected)) {
        const ok = expected.some((item) => normalizeText(item) === actual);
        return { isCorrect: ok, earnedPoints: ok ? maxPoints : 0, requiresManual: false };
      }
      const ok = actual.length > 0 && actual === normalizeText(expected);
      return { isCorrect: ok, earnedPoints: ok ? maxPoints : 0, requiresManual: false };
    }
    case 'pg_kompleks': {
      const expectedArr = Array.isArray(question.correctAnswerJson)
        ? question.correctAnswerJson.map(normalizeText).sort()
        : [];
      const actualArr = Array.isArray(response)
        ? response.map(normalizeText).sort()
        : [];
      const ok =
        expectedArr.length > 0 &&
        expectedArr.length === actualArr.length &&
        expectedArr.every((val, i) => val === actualArr[i]);
      return { isCorrect: ok, earnedPoints: ok ? maxPoints : 0, requiresManual: false };
    }
    case 'menjodohkan': {
      const expectedMap =
        question.correctAnswerJson && typeof question.correctAnswerJson === 'object'
          ? (question.correctAnswerJson as Record<string, unknown>)
          : {};
      const actualMap =
        response && typeof response === 'object' ? (response as Record<string, unknown>) : {};
      const keys = Object.keys(expectedMap);
      if (keys.length === 0) {
        return { isCorrect: false, earnedPoints: 0, requiresManual: false };
      }
      let matched = 0;
      for (const key of keys) {
        if (normalizeText(actualMap[key]) === normalizeText(expectedMap[key])) {
          matched++;
        }
      }
      const earned = Math.round((matched / keys.length) * maxPoints);
      return {
        isCorrect: matched === keys.length,
        earnedPoints: earned,
        requiresManual: false,
      };
    }
    case 'drag_drop':
    case 'melengkapi': {
      const expectedArr = Array.isArray(question.correctAnswerJson)
        ? question.correctAnswerJson.map(normalizeText)
        : [];
      const actualArr = Array.isArray(response) ? response.map(normalizeText) : [];
      if (expectedArr.length === 0) {
        return { isCorrect: false, earnedPoints: 0, requiresManual: false };
      }
      let matched = 0;
      for (let i = 0; i < expectedArr.length; i++) {
        if (actualArr[i] === expectedArr[i]) {
          matched++;
        }
      }
      const earned = Math.round((matched / expectedArr.length) * maxPoints);
      return {
        isCorrect: matched === expectedArr.length,
        earnedPoints: earned,
        requiresManual: false,
      };
    }
    default:
      return { isCorrect: false, earnedPoints: 0, requiresManual: false };
  }
}

export function calculateNormalizedScore(earnedPoints: number, maxPoints: number): number {
  if (maxPoints <= 0) return 0;
  return Math.max(0, Math.min(100, Math.round((earnedPoints / maxPoints) * 100)));
}

export function calculateLevelFromXp(xp: number): {
  level: number;
  title: string;
  currentLevelXp: number;
  nextLevelXp: number;
  progressPercent: number;
} {
  const safeXp = Math.max(0, Math.floor(xp));
  const level = Math.floor(safeXp / 250) + 1;
  const currentLevelXp = safeXp % 250;
  const nextLevelXp = 250;
  const progressPercent = Math.round((currentLevelXp / nextLevelXp) * 100);

  const titles = [
    'Pembelajar Muda',
    'Penuntut Ilmu',
    'Santri Cendekia',
    'Ahli Literasi',
    'Cendekiawan Madrasah',
    'Mujahid Ilmu',
  ];
  const title = titles[Math.min(level - 1, titles.length - 1)];

  return { level, title, currentLevelXp, nextLevelXp, progressPercent };
}

export function promoteGradeLevel(currentGrade: string): string {
  if (currentGrade === 'X') return 'XI';
  if (currentGrade === 'XI') return 'XII';
  return 'Lulus';
}

export function sanitizeAiPayload(text: string): string {
  // Remove potential email addresses, 10-digit NISN numbers, and phone numbers before sending to AI
  return text
    .replace(/[A-Z0-9._%+-]+@[A-Z0-9.-]+\.[A-Z]{2,}/gi, '[redacted-email]')
    .replace(/\b08\d{8,12}\b/g, '[redacted-phone]')
    .replace(/\b\d{10,16}\b/g, '[redacted-id]');
}
