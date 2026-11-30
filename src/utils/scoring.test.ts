import test from 'node:test';
import assert from 'node:assert/strict';
import {
  evaluateQuestionAnswer,
  calculateNormalizedScore,
  calculateLevelFromXp,
  promoteGradeLevel,
  sanitizeAiPayload,
} from './scoring';
import { generateCsv, parseCsv } from './spreadsheet';

test('evaluates multiple choice and true/false questions accurately', () => {
  const pg = evaluateQuestionAnswer(
    { id: 1, questionType: 'pg', correctAnswerJson: 'B', points: 10 },
    'b'
  );
  assert.equal(pg.isCorrect, true);
  assert.equal(pg.earnedPoints, 10);

  const bs = evaluateQuestionAnswer(
    { id: 2, questionType: 'benar_salah', correctAnswerJson: 'Benar', points: 5 },
    'Salah'
  );
  assert.equal(bs.isCorrect, false);
  assert.equal(bs.earnedPoints, 0);
});

test('evaluates complex multiple choice, matching, drag-drop, fill-in, and essay', () => {
  const pgk = evaluateQuestionAnswer(
    { id: 3, questionType: 'pg_kompleks', correctAnswerJson: ['A', 'C'], points: 20 },
    ['c', 'a']
  );
  assert.equal(pgk.isCorrect, true);
  assert.equal(pgk.earnedPoints, 20);

  const match = evaluateQuestionAnswer(
    {
      id: 4,
      questionType: 'menjodohkan',
      correctAnswerJson: { 'Al-Fatihah': 'Pembukaan', 'Al-Baqarah': 'Sapi Betina' },
      points: 20,
    },
    { 'Al-Fatihah': 'Pembukaan', 'Al-Baqarah': 'Salah' }
  );
  assert.equal(match.isCorrect, false);
  assert.equal(match.earnedPoints, 10);

  const drag = evaluateQuestionAnswer(
    {
      id: 5,
      questionType: 'drag_drop',
      correctAnswerJson: ['Niat', 'Takbiratul Ihram', 'Al-Fatihah'],
      points: 15,
    },
    ['Niat', 'Takbiratul Ihram', 'Al-Fatihah']
  );
  assert.equal(drag.isCorrect, true);
  assert.equal(drag.earnedPoints, 15);

  const essay = evaluateQuestionAnswer(
    { id: 6, questionType: 'esai', correctAnswerJson: 'rubrik', points: 25 },
    'Jawaban panjang siswa'
  );
  assert.equal(essay.requiresManual, true);
  assert.equal(essay.isCorrect, null);
});

test('calculates normalized score, XP level, grade promotion, and AI PII redaction', () => {
  assert.equal(calculateNormalizedScore(85, 100), 85);
  assert.equal(calculateNormalizedScore(15, 20), 75);
  assert.equal(calculateLevelFromXp(520).level, 3);
  assert.equal(calculateLevelFromXp(520).title, 'Santri Cendekia');
  assert.equal(promoteGradeLevel('X'), 'XI');
  assert.equal(promoteGradeLevel('XI'), 'XII');
  assert.equal(promoteGradeLevel('XII'), 'Lulus');

  const redacted = sanitizeAiPayload('Halo email saya budi@madrasah.sch.id NISN 0081234561 HP 081234567890');
  assert.ok(!redacted.includes('budi@madrasah.sch.id'));
  assert.ok(!redacted.includes('0081234561'));
  assert.ok(!redacted.includes('081234567890'));
});

test('generates and parses CSV cleanly with quoted commas', () => {
  const csv = generateCsv(
    ['nama', 'nis', 'kelas'],
    [
      ['Ahmad Fauzan, S.', '2025001', 'X IPA 1'],
      ['Siti Aisyah', '2025002', 'X IPA 1'],
    ]
  );
  const parsed = parseCsv(csv);
  assert.equal(parsed.length, 2);
  assert.equal(parsed[0].nama, 'Ahmad Fauzan, S.');
  assert.equal(parsed[1].nis, '2025002');
});
