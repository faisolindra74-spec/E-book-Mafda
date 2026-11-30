import { Router } from 'express';
import { eq, and, desc, asc, isNull } from 'drizzle-orm';
import { db } from '../../db/index.ts';
import {
  users,
  profiles,
  students,
  classes,
  subjects,
  teacherAssignments,
  ebooks,
  readingProgress,
  quizzes,
  questions,
  quizAttempts,
  answers,
  assignments,
  submissions,
  grades,
  notifications,
  announcements,
  discussions,
  achievements,
  schoolSettings,
} from '../../db/schema.ts';
import { requireAuth, requireRole, type AuthRequest } from '../../middleware/auth.ts';
import {
  evaluateQuestionAnswer,
  calculateNormalizedScore,
  calculateLevelFromXp,
  type QuestionType,
} from '../../utils/scoring.ts';
import { logActivity, notifyUser, notifyRole, awardXp, grantAchievementIfNew } from '../helpers.ts';
import { runAiLearningAssistant, type AiAssistMode } from '../ai.ts';
import { resignStoredFileUrl } from '../security.ts';

export const learningRouter = Router();

// ---------------- TEACHER DASHBOARD & MONITORING ----------------

learningRouter.get(
  '/teacher/dashboard',
  requireAuth,
  requireRole('guru', 'admin'),
  async (req: AuthRequest, res) => {
    try {
      const user = req.authUser!;
      const [allAssign, allEbooks, allQuizzes, allAssignments, allSubmissions, allStudents, allGrades, allProg] =
        await Promise.all([
          user.teacherId
            ? db
                .select({
                  classId: teacherAssignments.classId,
                  subjectId: teacherAssignments.subjectId,
                  className: classes.name,
                  subjectName: subjects.name,
                })
                .from(teacherAssignments)
                .innerJoin(classes, eq(teacherAssignments.classId, classes.id))
                .innerJoin(subjects, eq(teacherAssignments.subjectId, subjects.id))
                .where(eq(teacherAssignments.teacherId, user.teacherId))
            : db
                .select({
                  classId: teacherAssignments.classId,
                  subjectId: teacherAssignments.subjectId,
                  className: classes.name,
                  subjectName: subjects.name,
                })
                .from(teacherAssignments)
                .innerJoin(classes, eq(teacherAssignments.classId, classes.id))
                .innerJoin(subjects, eq(teacherAssignments.subjectId, subjects.id)),
          user.role === 'guru'
            ? db.select().from(ebooks).where(eq(ebooks.authorId, user.id))
            : db.select().from(ebooks),
          user.role === 'guru'
            ? db.select().from(quizzes).where(eq(quizzes.teacherId, user.id))
            : db.select().from(quizzes),
          user.role === 'guru'
            ? db.select().from(assignments).where(eq(assignments.teacherId, user.id))
            : db.select().from(assignments),
          db
            .select({
              id: submissions.id,
              assignmentId: submissions.assignmentId,
              studentId: submissions.studentId,
              status: submissions.status,
              submittedAt: submissions.submittedAt,
              studentName: profiles.fullName,
              assignmentTitle: assignments.title,
            })
            .from(submissions)
            .innerJoin(assignments, eq(submissions.assignmentId, assignments.id))
            .leftJoin(profiles, eq(submissions.studentId, profiles.userId))
            .orderBy(desc(submissions.submittedAt)),
          db
            .select({
              userId: students.userId,
              nis: students.nis,
              classId: students.classId,
              className: classes.name,
              fullName: profiles.fullName,
              xp: profiles.xp,
            })
            .from(students)
            .leftJoin(classes, eq(students.classId, classes.id))
            .leftJoin(profiles, eq(students.userId, profiles.userId)),
          db
            .select({
              studentId: grades.studentId,
              score: grades.score,
              subjectName: subjects.name,
              title: grades.title,
            })
            .from(grades)
            .leftJoin(subjects, eq(grades.subjectId, subjects.id)),
          db
            .select({
              userId: readingProgress.userId,
              ebookId: readingProgress.ebookId,
              ebookTitle: ebooks.title,
              percentComplete: readingProgress.percentComplete,
              durationSeconds: readingProgress.durationSeconds,
              updatedAt: readingProgress.updatedAt,
            })
            .from(readingProgress)
            .leftJoin(ebooks, eq(readingProgress.ebookId, ebooks.id)),
        ]);

      const classIds = new Set(allAssign.map((a) => a.classId));
      const myStudents =
        user.role === 'guru' && classIds.size > 0
          ? allStudents.filter((s) => s.classId && classIds.has(s.classId))
          : allStudents;

      const myAssignmentIds = new Set(allAssignments.map((a) => a.id));
      const ungradedSubmissions = allSubmissions.filter(
        (s) =>
          s.status === 'submitted' &&
          (user.role === 'admin' || myAssignmentIds.has(s.assignmentId))
      );

      const monitoring = myStudents.map((stu) => {
        const stuProg = allProg.filter((p) => p.userId === stu.userId);
        const stuGrades = allGrades.filter((g) => g.studentId === stu.userId);
        const avgRead =
          stuProg.length > 0
            ? Math.round(stuProg.reduce((a, b) => a + b.percentComplete, 0) / stuProg.length)
            : 0;
        const totalReadMin = Math.round(
          stuProg.reduce((a, b) => a + b.durationSeconds, 0) / 60
        );
        const avgScore =
          stuGrades.length > 0
            ? Math.round(stuGrades.reduce((a, b) => a + b.score, 0) / stuGrades.length)
            : 0;
        return {
          ...stu,
          booksStarted: stuProg.length,
          avgReadPercent: avgRead,
          totalReadMinutes: totalReadMin,
          avgScore,
          isBehind: avgRead < 50,
          recentBooks: stuProg.slice(0, 3),
        };
      });

      return res.json({
        kpis: {
          classesCount: classIds.size || 1,
          studentsCount: myStudents.length,
          ebooksCount: allEbooks.length,
          assignmentsCount: allAssignments.length,
          quizzesCount: allQuizzes.length,
          ungradedCount: ungradedSubmissions.length,
        },
        assignedClasses: allAssign,
        ungradedSubmissions: ungradedSubmissions.slice(0, 8),
        monitoring,
      });
    } catch (err) {
      console.error('Teacher dashboard error:', err);
      return res.status(500).json({ error: 'Gagal memuat dashboard guru.' });
    }
  }
);

// ---------------- STUDENT DASHBOARD & GAMIFICATION ----------------

learningRouter.get('/student/dashboard', requireAuth, async (req: AuthRequest, res) => {
  try {
    const user = req.authUser!;
    const [profileRow] = await db
      .select()
      .from(profiles)
      .where(eq(profiles.userId, user.id))
      .limit(1);

    const [settingsRow] = await db.select().from(schoolSettings).limit(1);

    const [progRows, myAssignments, mySubmissions, myGrades, myAchievements, allAnnouncements, allQuizzes] =
      await Promise.all([
        db
          .select({
            id: readingProgress.id,
            ebookId: readingProgress.ebookId,
            percentComplete: readingProgress.percentComplete,
            durationSeconds: readingProgress.durationSeconds,
            lastPage: readingProgress.lastPage,
            updatedAt: readingProgress.updatedAt,
            title: ebooks.title,
            coverUrl: ebooks.coverUrl,
            authorName: ebooks.authorName,
            subjectName: subjects.name,
          })
          .from(readingProgress)
          .innerJoin(ebooks, eq(readingProgress.ebookId, ebooks.id))
          .leftJoin(subjects, eq(ebooks.subjectId, subjects.id))
          .where(eq(readingProgress.userId, user.id))
          .orderBy(desc(readingProgress.updatedAt)),
        db
          .select({
            id: assignments.id,
            title: assignments.title,
            dueAt: assignments.dueAt,
            gradeLevel: assignments.gradeLevel,
            classId: assignments.classId,
            subjectName: subjects.name,
          })
          .from(assignments)
          .leftJoin(subjects, eq(assignments.subjectId, subjects.id))
          .orderBy(asc(assignments.dueAt)),
        db.select().from(submissions).where(eq(submissions.studentId, user.id)),
        db
          .select({
            id: grades.id,
            title: grades.title,
            score: grades.score,
            kkm: grades.kkm,
            sourceType: grades.sourceType,
            notes: grades.notes,
            createdAt: grades.createdAt,
            subjectName: subjects.name,
          })
          .from(grades)
          .leftJoin(subjects, eq(grades.subjectId, subjects.id))
          .where(eq(grades.studentId, user.id))
          .orderBy(desc(grades.createdAt)),
        db
          .select()
          .from(achievements)
          .where(eq(achievements.userId, user.id))
          .orderBy(desc(achievements.earnedAt)),
        db
          .select({
            id: announcements.id,
            title: announcements.title,
            content: announcements.content,
            targetRole: announcements.targetRole,
            isPinned: announcements.isPinned,
            createdAt: announcements.createdAt,
            authorName: profiles.fullName,
          })
          .from(announcements)
          .leftJoin(profiles, eq(announcements.authorId, profiles.userId))
          .orderBy(desc(announcements.isPinned), desc(announcements.createdAt))
          .limit(6),
        db
          .select({
            id: quizzes.id,
            title: quizzes.title,
            kkm: quizzes.kkm,
            isRemedial: quizzes.isRemedial,
            dueAt: quizzes.dueAt,
            subjectName: subjects.name,
          })
          .from(quizzes)
          .leftJoin(subjects, eq(quizzes.subjectId, subjects.id))
          .where(eq(quizzes.status, 'published'))
          .orderBy(desc(quizzes.createdAt))
          .limit(6),
      ]);

    const submittedIds = new Set(mySubmissions.map((s) => s.assignmentId));
    const pendingAssignments = myAssignments.filter((a) => !submittedIds.has(a.id));

    // Optional Pseudonym Leaderboard (respects Admin setting)
    let leaderboard: Array<{ rank: number; pseudonym: string; xp: number; level: number; isMe: boolean }> = [];
    if (settingsRow?.leaderboardEnabled !== false) {
      const topStudents = await db
        .select({
          userId: students.userId,
          pseudonym: profiles.pseudonym,
          xp: profiles.xp,
          level: profiles.level,
        })
        .from(students)
        .innerJoin(profiles, eq(students.userId, profiles.userId))
        .orderBy(desc(profiles.xp))
        .limit(10);

      leaderboard = topStudents.map((row, idx) => ({
        rank: idx + 1,
        pseudonym: row.pseudonym || `Santri_${row.userId}`,
        xp: row.xp,
        level: row.level,
        isMe: row.userId === user.id,
      }));
    }

    const levelInfo = calculateLevelFromXp(profileRow?.xp || 0);
    const avgProgress =
      progRows.length > 0
        ? Math.round(progRows.reduce((a, b) => a + b.percentComplete, 0) / progRows.length)
        : 0;

    const signedProgRows = progRows.map((p) => ({
      ...p,
      coverUrl: resignStoredFileUrl(p.coverUrl),
    }));

    return res.json({
      profile: {
        ...profileRow,
        ...levelInfo,
      },
      lastRead: signedProgRows[0] || null,
      readingHistory: signedProgRows,
      avgProgress,
      pendingAssignments,
      recentGrades: myGrades,
      upcomingQuizzes: allQuizzes,
      announcements: allAnnouncements.filter(
        (a) => a.targetRole === 'all' || a.targetRole === 'siswa'
      ),
      achievements: myAchievements,
      leaderboardEnabled: settingsRow?.leaderboardEnabled !== false,
      leaderboard,
    });
  } catch (err) {
    console.error('Student dashboard error:', err);
    return res.status(500).json({ error: 'Gagal memuat dashboard siswa.' });
  }
});

// ---------------- QUIZZES & QUESTION BANK ----------------

learningRouter.get('/quizzes', requireAuth, async (req: AuthRequest, res) => {
  try {
    const user = req.authUser!;
    const rows = await db
      .select({
        quiz: quizzes,
        subjectName: subjects.name,
        className: classes.name,
        teacherName: profiles.fullName,
      })
      .from(quizzes)
      .leftJoin(subjects, eq(quizzes.subjectId, subjects.id))
      .leftJoin(classes, eq(quizzes.classId, classes.id))
      .leftJoin(profiles, eq(quizzes.teacherId, profiles.userId))
      .orderBy(desc(quizzes.createdAt));

    const allQuestions = await db.select().from(questions);
    const myAttempts =
      user.role === 'siswa'
        ? await db.select().from(quizAttempts).where(eq(quizAttempts.studentId, user.id))
        : await db.select().from(quizAttempts);

    const filtered = rows
      .filter(({ quiz }) => {
        if (user.role === 'admin') return true;
        if (user.role === 'guru') return quiz.teacherId === user.id || quiz.status === 'published';
        return quiz.status === 'published';
      })
      .map(({ quiz, subjectName, className, teacherName }) => {
        const qList = allQuestions.filter((q) => q.quizId === quiz.id);
        const attempts = myAttempts.filter((a) => a.quizId === quiz.id);
        const latestAttempt = attempts.sort(
          (a, b) => new Date(b.startedAt).getTime() - new Date(a.startedAt).getTime()
        )[0];
        return {
          ...quiz,
          subjectName: subjectName || 'Umum',
          className: className || `Kelas ${quiz.gradeLevel}`,
          teacherName: teacherName || 'Guru Madrasah',
          questionCount: qList.length,
          attemptCount: attempts.length,
          latestAttempt: latestAttempt || null,
        };
      });

    return res.json({ quizzes: filtered });
  } catch (err) {
    console.error('List quizzes error:', err);
    return res.status(500).json({ error: 'Gagal memuat daftar kuis.' });
  }
});

learningRouter.get('/quizzes/:id', requireAuth, async (req: AuthRequest, res) => {
  try {
    const quizId = Number(req.params.id);
    const user = req.authUser!;
    const [row] = await db
      .select({
        quiz: quizzes,
        subjectName: subjects.name,
      })
      .from(quizzes)
      .leftJoin(subjects, eq(quizzes.subjectId, subjects.id))
      .where(eq(quizzes.id, quizId))
      .limit(1);

    if (!row) return res.status(404).json({ error: 'Kuis tidak ditemukan.' });

    const qRows = await db
      .select()
      .from(questions)
      .where(eq(questions.quizId, quizId))
      .orderBy(asc(questions.orderIndex), asc(questions.id));

    // Hide correct answers from student while taking quiz unless already completed & showExplanation enabled
    const sanitizedQuestions = qRows.map((q) => {
      if (user.role === 'siswa') {
        return {
          id: q.id,
          questionType: q.questionType,
          prompt: q.prompt,
          optionsJson: q.optionsJson,
          points: q.points,
          difficulty: q.difficulty,
        };
      }
      return q;
    });

    const attempts =
      user.role === 'siswa'
        ? await db
            .select()
            .from(quizAttempts)
            .where(and(eq(quizAttempts.quizId, quizId), eq(quizAttempts.studentId, user.id)))
            .orderBy(desc(quizAttempts.startedAt))
        : await db
            .select({
              attempt: quizAttempts,
              studentName: profiles.fullName,
            })
            .from(quizAttempts)
            .leftJoin(profiles, eq(quizAttempts.studentId, profiles.userId))
            .where(eq(quizAttempts.quizId, quizId))
            .orderBy(desc(quizAttempts.startedAt));

    return res.json({
      quiz: { ...row.quiz, subjectName: row.subjectName || 'Umum' },
      questions: sanitizedQuestions,
      attempts,
    });
  } catch (err) {
    console.error('Get quiz detail error:', err);
    return res.status(500).json({ error: 'Gagal memuat detail kuis.' });
  }
});

learningRouter.post(
  '/quizzes',
  requireAuth,
  requireRole('admin', 'guru'),
  async (req: AuthRequest, res) => {
    try {
      const title = String(req.body?.title || '').trim();
      if (!title) return res.status(400).json({ error: 'Judul kuis wajib diisi.' });

      const [created] = await db
        .insert(quizzes)
        .values({
          title,
          description: String(req.body?.description || ''),
          subjectId: req.body?.subjectId ? Number(req.body.subjectId) : null,
          classId: req.body?.classId ? Number(req.body.classId) : null,
          gradeLevel: String(req.body?.gradeLevel || 'X'),
          ebookId: req.body?.ebookId ? Number(req.body.ebookId) : null,
          teacherId: req.authUser!.id,
          timeLimitMinutes: Math.max(5, Number(req.body?.timeLimitMinutes) || 25),
          kkm: Math.max(50, Math.min(100, Number(req.body?.kkm) || 75)),
          shuffleQuestions: Boolean(req.body?.shuffleQuestions),
          shuffleOptions: Boolean(req.body?.shuffleOptions),
          showExplanation: req.body?.showExplanation !== false,
          isRemedial: Boolean(req.body?.isRemedial),
          isEnrichment: Boolean(req.body?.isEnrichment),
          status: String(req.body?.status || 'published'),
          dueAt: req.body?.dueAt ? new Date(req.body.dueAt) : null,
        })
        .returning();

      const incomingQuestions = Array.isArray(req.body?.questions) ? req.body.questions : [];
      for (let i = 0; i < incomingQuestions.length; i++) {
        const q = incomingQuestions[i];
        await db.insert(questions).values({
          quizId: created.id,
          subjectId: created.subjectId,
          teacherId: req.authUser!.id,
          questionType: String(q.questionType || 'pg'),
          prompt: String(q.prompt || '').trim(),
          optionsJson: q.optionsJson ?? [],
          correctAnswerJson: q.correctAnswerJson ?? '',
          explanation: String(q.explanation || ''),
          points: Math.max(1, Number(q.points) || 10),
          difficulty: String(q.difficulty || 'Sedang'),
          orderIndex: i,
        });
      }

      if (created.status === 'published') {
        await notifyRole({
          roleName: 'siswa',
          type: 'quiz',
          title: 'Kuis Baru Tersedia',
          message: `Kuis "${title}" telah dijadwalkan dengan KKTP ${created.kkm}.`,
          linkTarget: 'quizzes',
        });
      }

      await logActivity({
        userId: req.authUser!.id,
        action: 'CREATE_QUIZ',
        entityType: 'quiz',
        entityId: created.id,
        details: `Membuat kuis "${title}" dengan ${incomingQuestions.length} butir soal.`,
      });

      return res.status(201).json({ quiz: created, message: 'Kuis berhasil dibuat.' });
    } catch (err) {
      console.error('Create quiz error:', err);
      return res.status(500).json({ error: 'Gagal membuat kuis.' });
    }
  }
);

learningRouter.delete(
  '/quizzes/:id',
  requireAuth,
  requireRole('admin', 'guru'),
  async (req: AuthRequest, res) => {
    try {
      await db.delete(quizzes).where(eq(quizzes.id, Number(req.params.id)));
      return res.json({ message: 'Kuis dihapus.' });
    } catch (err) {
      console.error('Delete quiz error:', err);
      return res.status(500).json({ error: 'Gagal menghapus kuis.' });
    }
  }
);

// Start Quiz Attempt (enables Active Exam Lock on AI Assistant!)
learningRouter.post('/quizzes/:id/start', requireAuth, async (req: AuthRequest, res) => {
  try {
    const quizId = Number(req.params.id);
    const [quiz] = await db.select().from(quizzes).where(eq(quizzes.id, quizId)).limit(1);
    if (!quiz) return res.status(404).json({ error: 'Kuis tidak ditemukan.' });

    const qRows = await db
      .select()
      .from(questions)
      .where(eq(questions.quizId, quizId))
      .orderBy(asc(questions.orderIndex));

    const maxScore = qRows.reduce((acc, q) => acc + q.points, 0) || 100;

    const [attempt] = await db
      .insert(quizAttempts)
      .values({
        quizId,
        studentId: req.authUser!.id,
        maxScore,
        status: 'in_progress',
      })
      .returning();

    return res.status(201).json({ attempt });
  } catch (err) {
    console.error('Start quiz error:', err);
    return res.status(500).json({ error: 'Gagal memulai sesi kuis.' });
  }
});

// Submit Quiz Attempt (Auto-grades objective types, flags essay for manual grading)
learningRouter.post('/quizzes/:id/submit', requireAuth, async (req: AuthRequest, res) => {
  try {
    const quizId = Number(req.params.id);
    const attemptId = Number(req.body?.attemptId);
    const responses = req.body?.responses && typeof req.body.responses === 'object' ? req.body.responses : {};

    const [quiz] = await db.select().from(quizzes).where(eq(quizzes.id, quizId)).limit(1);
    if (!quiz) return res.status(404).json({ error: 'Kuis tidak ditemukan.' });

    const qRows = await db
      .select()
      .from(questions)
      .where(eq(questions.quizId, quizId))
      .orderBy(asc(questions.orderIndex));

    let attemptRow = attemptId
      ? (await db.select().from(quizAttempts).where(eq(quizAttempts.id, attemptId)).limit(1))[0]
      : null;

    const maxPoints = qRows.reduce((sum, q) => sum + q.points, 0) || 100;

    if (!attemptRow) {
      [attemptRow] = await db
        .insert(quizAttempts)
        .values({
          quizId,
          studentId: req.authUser!.id,
          maxScore: maxPoints,
          status: 'in_progress',
        })
        .returning();
    }

    let earnedAuto = 0;
    let hasEssay = false;
    const reviewItems: Array<{
      questionId: number;
      prompt: string;
      questionType: string;
      response: unknown;
      correctAnswer: unknown;
      explanation: string;
      isCorrect: boolean | null;
      earnedPoints: number;
      maxPoints: number;
    }> = [];

    for (const q of qRows) {
      const userResp = responses[String(q.id)] ?? responses[q.id] ?? '';
      const evaluation = evaluateQuestionAnswer(
        {
          id: q.id,
          questionType: q.questionType as QuestionType,
          correctAnswerJson: q.correctAnswerJson,
          points: q.points,
        },
        userResp
      );

      if (evaluation.requiresManual) {
        hasEssay = true;
      } else {
        earnedAuto += evaluation.earnedPoints;
      }

      await db.insert(answers).values({
        attemptId: attemptRow.id,
        questionId: q.id,
        responseJson: userResp ?? '',
        isCorrect: evaluation.isCorrect,
        earnedPoints: evaluation.earnedPoints,
      });

      reviewItems.push({
        questionId: q.id,
        prompt: q.prompt,
        questionType: q.questionType,
        response: userResp,
        correctAnswer: quiz.showExplanation ? q.correctAnswerJson : null,
        explanation: quiz.showExplanation ? q.explanation : '',
        isCorrect: evaluation.isCorrect,
        earnedPoints: evaluation.earnedPoints,
        maxPoints: q.points,
      });
    }

    const normalizedTotal = calculateNormalizedScore(earnedAuto, maxPoints);
    const isPassed = normalizedTotal >= quiz.kkm;
    const finalStatus = hasEssay ? 'submitted' : 'graded';

    const [updatedAttempt] = await db
      .update(quizAttempts)
      .set({
        submittedAt: new Date(),
        autoScore: earnedAuto,
        totalScore: normalizedTotal,
        maxScore: maxPoints,
        status: finalStatus,
        isPassed,
      })
      .where(eq(quizAttempts.id, attemptRow.id))
      .returning();

    // Save to grades table
    await db.insert(grades).values({
      studentId: req.authUser!.id,
      subjectId: quiz.subjectId,
      sourceType: 'quiz',
      sourceId: updatedAttempt.id,
      title: quiz.title,
      score: normalizedTotal,
      kkm: quiz.kkm,
      notes: hasEssay
        ? 'Nilai sementara dari soal objektif; menunggu penilaian esai guru.'
        : isPassed
        ? 'Tuntas melampaui KKTP.'
        : 'Perlu mengikuti program remedial.',
      gradedBy: quiz.teacherId,
    });

    const xpEarned = isPassed ? 80 : 35;
    const xpRes = await awardXp(req.authUser!.id, xpEarned);

    if (normalizedTotal >= 90) {
      await grantAchievementIfNew({
        userId: req.authUser!.id,
        code: 'quiz_excellence',
        title: 'Bintang Evaluasi Madrasah',
        description: 'Meraih nilai 90 atau lebih pada kuis interaktif.',
        icon: 'trophy',
        xpReward: 100,
      });
    }

    await notifyUser({
      userId: req.authUser!.id,
      type: 'grade',
      title: `Hasil Kuis: ${quiz.title}`,
      message: `Skor Anda ${normalizedTotal}/100 (${isPassed ? 'Tuntas KKTP' : 'Disarankan Remedial'}). +${xpEarned} XP!`,
      linkTarget: 'grades',
    });

    await logActivity({
      userId: req.authUser!.id,
      action: 'SUBMIT_QUIZ',
      entityType: 'quiz',
      entityId: quizId,
      details: `Menyelesaikan kuis "${quiz.title}" dengan skor ${normalizedTotal}.`,
    });

    return res.json({
      attempt: updatedAttempt,
      normalizedScore: normalizedTotal,
      isPassed,
      hasEssay,
      xpEarned,
      xp: xpRes.xp,
      level: xpRes.level,
      showExplanation: quiz.showExplanation,
      review: reviewItems,
    });
  } catch (err) {
    console.error('Submit quiz error:', err);
    return res.status(500).json({ error: 'Gagal menyimpan hasil kuis.' });
  }
});

// Teacher Manual Grading for Essay Answers
learningRouter.get(
  '/quizzes/:id/essays',
  requireAuth,
  requireRole('admin', 'guru'),
  async (req, res) => {
    try {
      const quizId = Number(req.params.id);
      const rows = await db
        .select({
          answerId: answers.id,
          attemptId: answers.attemptId,
          responseJson: answers.responseJson,
          earnedPoints: answers.earnedPoints,
          teacherFeedback: answers.teacherFeedback,
          questionPrompt: questions.prompt,
          maxPoints: questions.points,
          questionType: questions.questionType,
          studentName: profiles.fullName,
          attemptTotal: quizAttempts.totalScore,
        })
        .from(answers)
        .innerJoin(questions, eq(answers.questionId, questions.id))
        .innerJoin(quizAttempts, eq(answers.attemptId, quizAttempts.id))
        .leftJoin(profiles, eq(quizAttempts.studentId, profiles.userId))
        .where(and(eq(quizAttempts.quizId, quizId), eq(questions.questionType, 'esai')));

      return res.json({ essays: rows });
    } catch (err) {
      console.error('Fetch essays error:', err);
      return res.status(500).json({ error: 'Gagal memuat jawaban esai.' });
    }
  }
);

learningRouter.patch(
  '/answers/:id/grade',
  requireAuth,
  requireRole('admin', 'guru'),
  async (req, res) => {
    try {
      const answerId = Number(req.params.id);
      const earnedPoints = Math.max(0, Number(req.body?.earnedPoints) || 0);
      const teacherFeedback = String(req.body?.teacherFeedback || '');

      const [updatedAns] = await db
        .update(answers)
        .set({ earnedPoints, teacherFeedback, isCorrect: earnedPoints > 0 })
        .where(eq(answers.id, answerId))
        .returning();

      if (!updatedAns) return res.status(404).json({ error: 'Jawaban tidak ditemukan.' });

      // Recalculate attempt total score
      const allAns = await db
        .select()
        .from(answers)
        .where(eq(answers.attemptId, updatedAns.attemptId));
      const [attempt] = await db
        .select()
        .from(quizAttempts)
        .where(eq(quizAttempts.id, updatedAns.attemptId))
        .limit(1);

      if (attempt) {
        const [quiz] = await db.select().from(quizzes).where(eq(quizzes.id, attempt.quizId)).limit(1);
        const rawSum = allAns.reduce((s, a) => s + a.earnedPoints, 0);
        const normalized = calculateNormalizedScore(rawSum, attempt.maxScore);
        const isPassed = normalized >= (quiz?.kkm || 75);

        await db
          .update(quizAttempts)
          .set({
            manualScore: earnedPoints,
            totalScore: normalized,
            status: 'graded',
            isPassed,
          })
          .where(eq(quizAttempts.id, attempt.id));

        await db
          .update(grades)
          .set({ score: normalized, notes: teacherFeedback || 'Nilai esai telah diperiksa guru.' })
          .where(and(eq(grades.sourceType, 'quiz'), eq(grades.sourceId, attempt.id)));

        await notifyUser({
          userId: attempt.studentId,
          type: 'grade',
          title: 'Penilaian Esai Selesai',
          message: `Guru telah menilai esai Anda. Nilai akhir kuis diperbarui menjadi ${normalized}.`,
          linkTarget: 'grades',
        });
      }

      return res.json({ message: 'Nilai esai berhasil disimpan.' });
    } catch (err) {
      console.error('Grade essay error:', err);
      return res.status(500).json({ error: 'Gagal menyimpan nilai esai.' });
    }
  }
);

// Bank Soal (Question Bank)
learningRouter.get('/questions', requireAuth, requireRole('admin', 'guru'), async (_req, res) => {
  try {
    const rows = await db
      .select({
        question: questions,
        subjectName: subjects.name,
        quizTitle: quizzes.title,
      })
      .from(questions)
      .leftJoin(subjects, eq(questions.subjectId, subjects.id))
      .leftJoin(quizzes, eq(questions.quizId, quizzes.id))
      .orderBy(desc(questions.createdAt));

    return res.json({
      questions: rows.map((r) => ({
        ...r.question,
        subjectName: r.subjectName || 'Umum',
        quizTitle: r.quizTitle || 'Bank Soal Mandiri',
      })),
    });
  } catch (err) {
    console.error('List bank soal error:', err);
    return res.status(500).json({ error: 'Gagal memuat bank soal.' });
  }
});

learningRouter.post('/questions', requireAuth, requireRole('admin', 'guru'), async (req: AuthRequest, res) => {
  try {
    const prompt = String(req.body?.prompt || '').trim();
    if (!prompt) return res.status(400).json({ error: 'Pertanyaan soal wajib diisi.' });

    const [created] = await db
      .insert(questions)
      .values({
        quizId: req.body?.quizId ? Number(req.body.quizId) : null,
        subjectId: req.body?.subjectId ? Number(req.body.subjectId) : null,
        teacherId: req.authUser!.id,
        questionType: String(req.body?.questionType || 'pg'),
        prompt,
        optionsJson: req.body?.optionsJson ?? [],
        correctAnswerJson: req.body?.correctAnswerJson ?? '',
        explanation: String(req.body?.explanation || ''),
        points: Math.max(1, Number(req.body?.points) || 10),
        difficulty: String(req.body?.difficulty || 'Sedang'),
      })
      .returning();

    return res.status(201).json({ question: created, message: 'Butir soal ditambahkan ke Bank Soal.' });
  } catch (err) {
    console.error('Create question error:', err);
    return res.status(500).json({ error: 'Gagal menambah soal.' });
  }
});

learningRouter.delete(
  '/questions/:id',
  requireAuth,
  requireRole('admin', 'guru'),
  async (req, res) => {
    try {
      await db.delete(questions).where(eq(questions.id, Number(req.params.id)));
      return res.json({ message: 'Soal dihapus dari bank soal.' });
    } catch (err) {
      console.error('Delete question error:', err);
      return res.status(500).json({ error: 'Gagal menghapus soal.' });
    }
  }
);

// ---------------- ASSIGNMENTS & SUBMISSIONS ----------------

learningRouter.get('/assignments', requireAuth, async (req: AuthRequest, res) => {
  try {
    const user = req.authUser!;
    const rows = await db
      .select({
        assignment: assignments,
        subjectName: subjects.name,
        className: classes.name,
        teacherName: profiles.fullName,
      })
      .from(assignments)
      .leftJoin(subjects, eq(assignments.subjectId, subjects.id))
      .leftJoin(classes, eq(assignments.classId, classes.id))
      .leftJoin(profiles, eq(assignments.teacherId, profiles.userId))
      .orderBy(desc(assignments.createdAt));

    const allSubs = await db
      .select({
        submission: submissions,
        studentName: profiles.fullName,
        nis: students.nis,
      })
      .from(submissions)
      .leftJoin(profiles, eq(submissions.studentId, profiles.userId))
      .leftJoin(students, eq(submissions.studentId, students.userId))
      .orderBy(desc(submissions.submittedAt));

    const data = rows.map(({ assignment, subjectName, className, teacherName }) => {
      const relatedSubs = allSubs.filter((s) => s.submission.assignmentId === assignment.id);
      const mySub = relatedSubs.find((s) => s.submission.studentId === user.id);
      return {
        ...assignment,
        attachmentUrl: resignStoredFileUrl(assignment.attachmentUrl),
        subjectName: subjectName || 'Umum',
        className: className || `Kelas ${assignment.gradeLevel}`,
        teacherName: teacherName || 'Guru Madrasah',
        mySubmission: mySub
          ? { ...mySub.submission, fileUrl: resignStoredFileUrl(mySub.submission.fileUrl) }
          : null,
        submissionsCount: relatedSubs.length,
        submissions:
          user.role === 'siswa'
            ? []
            : relatedSubs.map((s) => ({
                ...s.submission,
                fileUrl: resignStoredFileUrl(s.submission.fileUrl),
                studentName: s.studentName || 'Siswa',
                nis: s.nis || '-',
              })),
      };
    });

    return res.json({ assignments: data });
  } catch (err) {
    console.error('List assignments error:', err);
    return res.status(500).json({ error: 'Gagal memuat daftar tugas.' });
  }
});

learningRouter.post(
  '/assignments',
  requireAuth,
  requireRole('admin', 'guru'),
  async (req: AuthRequest, res) => {
    try {
      const title = String(req.body?.title || '').trim();
      if (!title) return res.status(400).json({ error: 'Judul tugas wajib diisi.' });

      const [created] = await db
        .insert(assignments)
        .values({
          title,
          description: String(req.body?.description || ''),
          subjectId: req.body?.subjectId ? Number(req.body.subjectId) : null,
          classId: req.body?.classId ? Number(req.body.classId) : null,
          gradeLevel: String(req.body?.gradeLevel || 'X'),
          teacherId: req.authUser!.id,
          dueAt: req.body?.dueAt ? new Date(req.body.dueAt) : new Date(Date.now() + 7 * 86400000),
          maxScore: Math.max(10, Number(req.body?.maxScore) || 100),
          attachmentUrl: String(req.body?.attachmentUrl || ''),
        })
        .returning();

      await notifyRole({
        roleName: 'siswa',
        type: 'assignment',
        title: `Tugas Baru: ${title}`,
        message: 'Periksa rincian tugas dan kumpulkan sebelum batas waktu.',
        linkTarget: 'assignments',
      });

      return res.status(201).json({ assignment: created, message: 'Tugas berhasil dipublikasikan.' });
    } catch (err) {
      console.error('Create assignment error:', err);
      return res.status(500).json({ error: 'Gagal membuat tugas.' });
    }
  }
);

learningRouter.delete(
  '/assignments/:id',
  requireAuth,
  requireRole('admin', 'guru'),
  async (req, res) => {
    try {
      await db.delete(assignments).where(eq(assignments.id, Number(req.params.id)));
      return res.json({ message: 'Tugas berhasil dihapus.' });
    } catch (err) {
      console.error('Delete assignment error:', err);
      return res.status(500).json({ error: 'Gagal menghapus tugas.' });
    }
  }
);

learningRouter.post('/assignments/:id/submit', requireAuth, async (req: AuthRequest, res) => {
  try {
    const assignmentId = Number(req.params.id);
    const contentText = String(req.body?.contentText || '').trim();
    const fileUrl = String(req.body?.fileUrl || '').trim();
    const fileName = String(req.body?.fileName || '').trim();

    if (!contentText && !fileUrl) {
      return res.status(400).json({ error: 'Isi jawaban atau unggah berkas/foto terlebih dahulu.' });
    }

    const existing = await db
      .select()
      .from(submissions)
      .where(
        and(eq(submissions.assignmentId, assignmentId), eq(submissions.studentId, req.authUser!.id))
      )
      .limit(1);

    let saved;
    if (existing[0]) {
      [saved] = await db
        .update(submissions)
        .set({ contentText, fileUrl, fileName, submittedAt: new Date(), status: 'submitted' })
        .where(eq(submissions.id, existing[0].id))
        .returning();
    } else {
      [saved] = await db
        .insert(submissions)
        .values({
          assignmentId,
          studentId: req.authUser!.id,
          contentText,
          fileUrl,
          fileName,
          status: 'submitted',
        })
        .returning();
    }

    await awardXp(req.authUser!.id, 40);

    const [asg] = await db.select().from(assignments).where(eq(assignments.id, assignmentId)).limit(1);
    if (asg?.teacherId) {
      await notifyUser({
        userId: asg.teacherId,
        type: 'assignment',
        title: 'Pengumpulan Tugas Baru',
        message: `${req.authUser!.fullName} mengumpulkan tugas "${asg.title}".`,
        linkTarget: 'assignments',
      });
    }

    return res.status(201).json({ submission: saved, message: 'Tugas berhasil dikumpulkan! (+40 XP)' });
  } catch (err) {
    console.error('Submit assignment error:', err);
    return res.status(500).json({ error: 'Gagal mengumpulkan tugas.' });
  }
});

learningRouter.patch(
  '/submissions/:id/grade',
  requireAuth,
  requireRole('admin', 'guru'),
  async (req: AuthRequest, res) => {
    try {
      const subId = Number(req.params.id);
      const score = Math.max(0, Math.min(100, Number(req.body?.score) || 0));
      const feedback = String(req.body?.feedback || '').trim();

      const [updated] = await db
        .update(submissions)
        .set({ score, feedback, status: 'graded' })
        .where(eq(submissions.id, subId))
        .returning();

      if (!updated) return res.status(404).json({ error: 'Pengumpulan tidak ditemukan.' });

      const [asg] = await db
        .select()
        .from(assignments)
        .where(eq(assignments.id, updated.assignmentId))
        .limit(1);

      await db.insert(grades).values({
        studentId: updated.studentId,
        subjectId: asg?.subjectId ?? null,
        sourceType: 'assignment',
        sourceId: updated.id,
        title: asg?.title || 'Tugas Pembelajaran',
        score,
        kkm: 75,
        notes: feedback,
        gradedBy: req.authUser!.id,
      });

      await notifyUser({
        userId: updated.studentId,
        type: 'comment',
        title: `Tugas Dinilai: ${asg?.title || 'Tugas'}`,
        message: `Nilai Anda: ${score}. Umpan balik guru: ${feedback || 'Bagus, lanjutkan!'}`,
        linkTarget: 'grades',
      });

      return res.json({ submission: updated, message: 'Nilai dan umpan balik tugas tersimpan.' });
    } catch (err) {
      console.error('Grade submission error:', err);
      return res.status(500).json({ error: 'Gagal menyimpan nilai tugas.' });
    }
  }
);

// ---------------- GRADES & CERTIFICATES ----------------

learningRouter.get('/grades', requireAuth, async (req: AuthRequest, res) => {
  try {
    const user = req.authUser!;
    const rows = await db
      .select({
        id: grades.id,
        studentId: grades.studentId,
        studentName: profiles.fullName,
        nis: students.nis,
        className: classes.name,
        subjectId: grades.subjectId,
        subjectName: subjects.name,
        sourceType: grades.sourceType,
        title: grades.title,
        score: grades.score,
        kkm: grades.kkm,
        notes: grades.notes,
        createdAt: grades.createdAt,
      })
      .from(grades)
      .leftJoin(profiles, eq(grades.studentId, profiles.userId))
      .leftJoin(students, eq(grades.studentId, students.userId))
      .leftJoin(classes, eq(students.classId, classes.id))
      .leftJoin(subjects, eq(grades.subjectId, subjects.id))
      .orderBy(desc(grades.createdAt));

    const scoped = user.role === 'siswa' ? rows.filter((r) => r.studentId === user.id) : rows;
    return res.json({ grades: scoped });
  } catch (err) {
    console.error('List grades error:', err);
    return res.status(500).json({ error: 'Gagal memuat data nilai.' });
  }
});

// ---------------- ANNOUNCEMENTS ----------------

learningRouter.get('/announcements', requireAuth, async (req: AuthRequest, res) => {
  try {
    const user = req.authUser!;
    const rows = await db
      .select({
        id: announcements.id,
        title: announcements.title,
        content: announcements.content,
        targetRole: announcements.targetRole,
        classId: announcements.classId,
        className: classes.name,
        isPinned: announcements.isPinned,
        createdAt: announcements.createdAt,
        authorName: profiles.fullName,
      })
      .from(announcements)
      .leftJoin(classes, eq(announcements.classId, classes.id))
      .leftJoin(profiles, eq(announcements.authorId, profiles.userId))
      .orderBy(desc(announcements.isPinned), desc(announcements.createdAt));

    const scoped =
      user.role === 'admin'
        ? rows
        : rows.filter((a) => a.targetRole === 'all' || a.targetRole === user.role);

    return res.json({ announcements: scoped });
  } catch (err) {
    console.error('List announcements error:', err);
    return res.status(500).json({ error: 'Gagal memuat pengumuman.' });
  }
});

learningRouter.post(
  '/announcements',
  requireAuth,
  requireRole('admin', 'guru'),
  async (req: AuthRequest, res) => {
    try {
      const title = String(req.body?.title || '').trim();
      const content = String(req.body?.content || '').trim();
      if (!title || !content) {
        return res.status(400).json({ error: 'Judul dan isi pengumuman wajib diisi.' });
      }
      const targetRole = String(req.body?.targetRole || 'all');

      const [created] = await db
        .insert(announcements)
        .values({
          title,
          content,
          targetRole,
          classId: req.body?.classId ? Number(req.body.classId) : null,
          authorId: req.authUser!.id,
          isPinned: Boolean(req.body?.isPinned),
        })
        .returning();

      if (targetRole === 'all' || targetRole === 'siswa') {
        await notifyRole({
          roleName: 'siswa',
          type: 'announcement',
          title: `Pengumuman: ${title}`,
          message: content.slice(0, 140),
          linkTarget: 'dashboard',
        });
      }

      return res.status(201).json({ announcement: created, message: 'Pengumuman berhasil diterbitkan.' });
    } catch (err) {
      console.error('Create announcement error:', err);
      return res.status(500).json({ error: 'Gagal membuat pengumuman.' });
    }
  }
);

learningRouter.delete(
  '/announcements/:id',
  requireAuth,
  requireRole('admin', 'guru'),
  async (req, res) => {
    try {
      await db.delete(announcements).where(eq(announcements.id, Number(req.params.id)));
      return res.json({ message: 'Pengumuman dihapus.' });
    } catch (err) {
      console.error('Delete announcement error:', err);
      return res.status(500).json({ error: 'Gagal menghapus pengumuman.' });
    }
  }
);

// ---------------- DISCUSSIONS (FORUM) ----------------

learningRouter.get('/discussions', requireAuth, async (_req, res) => {
  try {
    const rows = await db
      .select({
        id: discussions.id,
        subjectId: discussions.subjectId,
        subjectName: subjects.name,
        classId: discussions.classId,
        className: classes.name,
        parentId: discussions.parentId,
        authorId: discussions.authorId,
        authorName: profiles.fullName,
        title: discussions.title,
        content: discussions.content,
        createdAt: discussions.createdAt,
      })
      .from(discussions)
      .leftJoin(subjects, eq(discussions.subjectId, subjects.id))
      .leftJoin(classes, eq(discussions.classId, classes.id))
      .leftJoin(profiles, eq(discussions.authorId, profiles.userId))
      .orderBy(desc(discussions.createdAt));

    const threads = rows
      .filter((r) => !r.parentId)
      .map((t) => ({
        ...t,
        replies: rows
          .filter((r) => r.parentId === t.id)
          .sort((a, b) => new Date(a.createdAt).getTime() - new Date(b.createdAt).getTime()),
      }));

    return res.json({ threads });
  } catch (err) {
    console.error('List discussions error:', err);
    return res.status(500).json({ error: 'Gagal memuat forum diskusi.' });
  }
});

learningRouter.post('/discussions', requireAuth, async (req: AuthRequest, res) => {
  try {
    const content = String(req.body?.content || '').trim();
    const title = String(req.body?.title || '').trim();
    const parentId = req.body?.parentId ? Number(req.body.parentId) : null;

    if (!content) return res.status(400).json({ error: 'Isi pesan diskusi wajib diisi.' });
    if (!parentId && !title) return res.status(400).json({ error: 'Judul topik diskusi wajib diisi.' });

    const [created] = await db
      .insert(discussions)
      .values({
        subjectId: req.body?.subjectId ? Number(req.body.subjectId) : null,
        classId: req.body?.classId ? Number(req.body.classId) : req.authUser!.classId ?? null,
        parentId,
        authorId: req.authUser!.id,
        title,
        content,
      })
      .returning();

    if (parentId) {
      const [parent] = await db
        .select()
        .from(discussions)
        .where(and(eq(discussions.id, parentId), isNull(discussions.parentId)))
        .limit(1);
      if (parent && parent.authorId !== req.authUser!.id) {
        await notifyUser({
          userId: parent.authorId,
          type: 'comment',
          title: 'Balasan Baru di Forum Diskusi',
          message: `${req.authUser!.fullName} membalas topik "${parent.title}".`,
          linkTarget: 'discussions',
        });
      }
    }

    return res.status(201).json({ discussion: created, message: 'Pesan diskusi terkirim.' });
  } catch (err) {
    console.error('Create discussion error:', err);
    return res.status(500).json({ error: 'Gagal mengirim pesan diskusi.' });
  }
});

// ---------------- NOTIFICATIONS ----------------

learningRouter.get('/notifications', requireAuth, async (req: AuthRequest, res) => {
  try {
    const rows = await db
      .select()
      .from(notifications)
      .where(eq(notifications.userId, req.authUser!.id))
      .orderBy(desc(notifications.createdAt))
      .limit(30);

    const unreadCount = rows.filter((n) => !n.isRead).length;
    return res.json({ notifications: rows, unreadCount });
  } catch (err) {
    console.error('List notifications error:', err);
    return res.status(500).json({ error: 'Gagal memuat notifikasi.' });
  }
});

learningRouter.patch('/notifications/:id/read', requireAuth, async (req: AuthRequest, res) => {
  try {
    await db
      .update(notifications)
      .set({ isRead: true })
      .where(and(eq(notifications.id, Number(req.params.id)), eq(notifications.userId, req.authUser!.id)));
    return res.json({ ok: true });
  } catch (err) {
    console.error('Read notification error:', err);
    return res.status(500).json({ error: 'Gagal menandai notifikasi.' });
  }
});

learningRouter.post('/notifications/read-all', requireAuth, async (req: AuthRequest, res) => {
  try {
    await db
      .update(notifications)
      .set({ isRead: true })
      .where(eq(notifications.userId, req.authUser!.id));
    return res.json({ ok: true });
  } catch (err) {
    console.error('Read all notifications error:', err);
    return res.status(500).json({ error: 'Gagal menandai semua notifikasi.' });
  }
});

// ---------------- AI LEARNING ASSISTANT (GEMINI) ----------------

learningRouter.post('/ai/assist', requireAuth, async (req: AuthRequest, res) => {
  try {
    const user = req.authUser!;
    const [settings] = await db.select().from(schoolSettings).limit(1);
    if (settings && !settings.aiAssistantEnabled) {
      return res.status(403).json({
        error: 'Asisten Belajar AI sedang dinonaktifkan oleh Admin Madrasah.',
      });
    }

    const prompt = String(req.body?.prompt || '').trim();
    const mode = String(req.body?.mode || 'explain') as AiAssistMode;
    const subjectName = String(req.body?.subjectName || '');
    const chapterContext = String(req.body?.chapterContext || '');
    const clientReportsExam = Boolean(req.body?.activeExam);

    if (!prompt) {
      return res.status(400).json({ error: 'Tuliskan pertanyaan atau topik yang ingin dipelajari.' });
    }

    // Server-side active exam check: verify if student has an in_progress quiz attempt started within last 2 hours
    let hasActiveExam = clientReportsExam;
    if (user.role === 'siswa' && !hasActiveExam) {
      const inProgress = await db
        .select()
        .from(quizAttempts)
        .where(and(eq(quizAttempts.studentId, user.id), eq(quizAttempts.status, 'in_progress')))
        .orderBy(desc(quizAttempts.startedAt))
        .limit(1);
      if (inProgress[0]) {
        const elapsedMs = Date.now() - new Date(inProgress[0].startedAt).getTime();
        if (elapsedMs < 2 * 60 * 60 * 1000) {
          hasActiveExam = true;
        }
      }
    }

    const result = await runAiLearningAssistant({
      role: user.role,
      mode,
      prompt,
      subjectName,
      chapterContext,
      hasActiveExam,
    });

    return res.json(result);
  } catch (err: unknown) {
    console.error('AI assistant error:', err);
    const message =
      err instanceof Error ? err.message : 'Terjadi kendala saat menghubungi Asisten Belajar AI.';
    return res.status(500).json({ error: message });
  }
});
