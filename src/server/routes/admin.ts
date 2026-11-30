import { Router } from 'express';
import { eq, desc, count } from 'drizzle-orm';
import { db } from '../../db/index.ts';
import {
  users,
  roles,
  profiles,
  teachers,
  students,
  classes,
  classMembers,
  subjects,
  teacherAssignments,
  academicYears,
  semesters,
  ebooks,
  readingProgress,
  grades,
  activityLogs,
  schoolSettings,
  announcements,
  quizzes,
  assignments,
} from '../../db/schema.ts';
import { requireAuth, requireRole, type AuthRequest } from '../../middleware/auth.ts';
import {
  generateTemporaryPassword,
  hashPassword,
  isValidHttpOrLocalUrl,
} from '../security.ts';
import { logActivity } from '../helpers.ts';
import { promoteGradeLevel } from '../../utils/scoring.ts';

export const adminRouter = Router();

// Admin Dashboard KPIs + Charts + Recent Activity
adminRouter.get('/admin/dashboard', requireAuth, requireRole('admin'), async (_req, res) => {
  try {
    const [
      studentCount,
      teacherCount,
      classCount,
      subjectCount,
      ebookCount,
      activeUserCount,
      pendingEbookCount,
    ] = await Promise.all([
      db.select({ total: count() }).from(students),
      db.select({ total: count() }).from(teachers),
      db.select({ total: count() }).from(classes),
      db.select({ total: count() }).from(subjects),
      db.select({ total: count() }).from(ebooks),
      db.select({ total: count() }).from(users).where(eq(users.isActive, true)),
      db.select({ total: count() }).from(ebooks).where(eq(ebooks.status, 'pending')),
    ]);

    const allProgress = await db
      .select({
        percentComplete: readingProgress.percentComplete,
        durationSeconds: readingProgress.durationSeconds,
        ebookId: readingProgress.ebookId,
      })
      .from(readingProgress);

    const allGrades = await db
      .select({
        score: grades.score,
        subjectName: subjects.name,
      })
      .from(grades)
      .leftJoin(subjects, eq(grades.subjectId, subjects.id));

    const allEbooks = await db
      .select({
        id: ebooks.id,
        title: ebooks.title,
        readCount: ebooks.readCount,
        subjectName: subjects.name,
      })
      .from(ebooks)
      .leftJoin(subjects, eq(ebooks.subjectId, subjects.id))
      .orderBy(desc(ebooks.readCount))
      .limit(6);

    const recentLogs = await db
      .select({
        id: activityLogs.id,
        action: activityLogs.action,
        entityType: activityLogs.entityType,
        details: activityLogs.details,
        createdAt: activityLogs.createdAt,
        actorName: profiles.fullName,
      })
      .from(activityLogs)
      .leftJoin(profiles, eq(activityLogs.userId, profiles.userId))
      .orderBy(desc(activityLogs.createdAt))
      .limit(12);

    // Aggregate average score by subject for chart
    const subjectScoreMap = new Map<string, { sum: number; n: number }>();
    for (const g of allGrades) {
      const name = g.subjectName || 'Umum';
      const entry = subjectScoreMap.get(name) || { sum: 0, n: 0 };
      entry.sum += g.score;
      entry.n += 1;
      subjectScoreMap.set(name, entry);
    }

    const learningChart = Array.from(subjectScoreMap.entries()).map(([subject, stat]) => ({
      subject: subject.length > 16 ? subject.slice(0, 15) + '…' : subject,
      rataNilai: Math.round(stat.sum / stat.n),
    }));

    const readingChart = allEbooks.map((e) => ({
      judul: e.title.length > 18 ? e.title.slice(0, 17) + '…' : e.title,
      pembaca: e.readCount,
    }));

    const avgReadPercent =
      allProgress.length > 0
        ? Math.round(allProgress.reduce((a, b) => a + b.percentComplete, 0) / allProgress.length)
        : 0;

    const avgScore =
      allGrades.length > 0
        ? Math.round(allGrades.reduce((a, b) => a + b.score, 0) / allGrades.length)
        : 0;

    return res.json({
      kpis: {
        students: studentCount[0]?.total ?? 0,
        teachers: teacherCount[0]?.total ?? 0,
        classes: classCount[0]?.total ?? 0,
        subjects: subjectCount[0]?.total ?? 0,
        ebooks: ebookCount[0]?.total ?? 0,
        activeUsers: activeUserCount[0]?.total ?? 0,
        pendingApprovals: pendingEbookCount[0]?.total ?? 0,
        avgReadPercent,
        avgScore,
      },
      readingChart,
      learningChart,
      recentLogs,
    });
  } catch (err) {
    console.error('Admin dashboard error:', err);
    return res.status(500).json({ error: 'Gagal memuat statistik dashboard admin.' });
  }
});

// Academic Overview (accessible to all authenticated roles for dropdowns/navigation)
adminRouter.get('/academic/overview', requireAuth, async (_req, res) => {
  try {
    const [ayRows, semRows, clsRows, subjRows, assignRows, teacherRows] = await Promise.all([
      db.select().from(academicYears).orderBy(desc(academicYears.id)),
      db.select().from(semesters),
      db
        .select({
          id: classes.id,
          name: classes.name,
          gradeLevel: classes.gradeLevel,
          rombel: classes.rombel,
          academicYearId: classes.academicYearId,
          homeroomTeacherId: classes.homeroomTeacherId,
          homeroomName: profiles.fullName,
        })
        .from(classes)
        .leftJoin(profiles, eq(classes.homeroomTeacherId, profiles.userId))
        .orderBy(classes.gradeLevel, classes.name),
      db.select().from(subjects).orderBy(subjects.category, subjects.name),
      db
        .select({
          id: teacherAssignments.id,
          teacherId: teacherAssignments.teacherId,
          subjectId: teacherAssignments.subjectId,
          classId: teacherAssignments.classId,
          academicYearId: teacherAssignments.academicYearId,
          subjectName: subjects.name,
          className: classes.name,
          teacherUserId: teachers.userId,
          teacherName: profiles.fullName,
        })
        .from(teacherAssignments)
        .innerJoin(teachers, eq(teacherAssignments.teacherId, teachers.id))
        .innerJoin(subjects, eq(teacherAssignments.subjectId, subjects.id))
        .innerJoin(classes, eq(teacherAssignments.classId, classes.id))
        .leftJoin(profiles, eq(teachers.userId, profiles.userId)),
      db
        .select({
          teacherId: teachers.id,
          userId: teachers.userId,
          nip: teachers.nip,
          specialization: teachers.specialization,
          fullName: profiles.fullName,
        })
        .from(teachers)
        .leftJoin(profiles, eq(teachers.userId, profiles.userId)),
    ]);

    return res.json({
      academicYears: ayRows,
      semesters: semRows,
      classes: clsRows,
      subjects: subjRows,
      teacherAssignments: assignRows,
      teachersList: teacherRows,
    });
  } catch (err) {
    console.error('Academic overview error:', err);
    return res.status(500).json({ error: 'Gagal memuat data akademik.' });
  }
});

// List Users (Teachers or Students)
adminRouter.get('/admin/users', requireAuth, requireRole('admin'), async (req, res) => {
  try {
    const roleFilter = String(req.query.role || 'all');

    const baseRows = await db
      .select({
        id: users.id,
        username: users.username,
        email: users.email,
        isActive: users.isActive,
        lastLoginAt: users.lastLoginAt,
        createdAt: users.createdAt,
        roleName: roles.name,
        fullName: profiles.fullName,
        phone: profiles.phone,
        pseudonym: profiles.pseudonym,
        xp: profiles.xp,
        level: profiles.level,
      })
      .from(users)
      .innerJoin(roles, eq(users.roleId, roles.id))
      .leftJoin(profiles, eq(users.id, profiles.userId))
      .orderBy(desc(users.id));

    const [tRows, sRows] = await Promise.all([
      db.select().from(teachers),
      db
        .select({
          student: students,
          className: classes.name,
          gradeLevel: classes.gradeLevel,
        })
        .from(students)
        .leftJoin(classes, eq(students.classId, classes.id)),
    ]);

    const tMap = new Map(tRows.map((t) => [t.userId, t]));
    const sMap = new Map(sRows.map((s) => [s.student.userId, s]));

    const enriched = baseRows
      .filter((u) => roleFilter === 'all' || u.roleName === roleFilter)
      .map((u) => {
        const t = tMap.get(u.id);
        const s = sMap.get(u.id);
        return {
          ...u,
          nip: t?.nip || '',
          specialization: t?.specialization || '',
          teacherId: t?.id || null,
          studentId: s?.student.id || null,
          nis: s?.student.nis || '',
          nisn: s?.student.nisn || '',
          classId: s?.student.classId || null,
          className: s?.className || '-',
          gradeLevel: s?.gradeLevel || '',
          status: t?.status || s?.student.status || (u.isActive ? 'Aktif' : 'Nonaktif'),
        };
      });

    return res.json({ users: enriched });
  } catch (err) {
    console.error('List users error:', err);
    return res.status(500).json({ error: 'Gagal memuat daftar pengguna.' });
  }
});

// Create User (Teacher or Student or Admin)
adminRouter.post('/admin/users', requireAuth, requireRole('admin'), async (req: AuthRequest, res) => {
  try {
    const roleName = String(req.body?.role || 'siswa');
    const fullName = String(req.body?.fullName || '').trim();
    const username = String(req.body?.username || '').trim();
    const email = String(req.body?.email || '').trim().toLowerCase();
    const rawPassword = String(req.body?.password || '').trim();
    const generatedTemp = !rawPassword;
    const password = rawPassword || generateTemporaryPassword();
    const phone = String(req.body?.phone || '').trim();

    if (!fullName || !username || !email) {
      return res.status(400).json({ error: 'Nama lengkap, username/NIS, dan email wajib diisi.' });
    }
    if (password.length < 8) {
      return res.status(400).json({ error: 'Kata sandi awal minimal 8 karakter.' });
    }

    const [roleRow] = await db.select().from(roles).where(eq(roles.name, roleName)).limit(1);
    if (!roleRow) {
      return res.status(400).json({ error: 'Role tidak valid.' });
    }

    const [created] = await db
      .insert(users)
      .values({
        username,
        email,
        passwordHash: hashPassword(password),
        roleId: roleRow.id,
        isActive: true,
        mustChangePassword: true,
      })
      .returning();

    await db.insert(profiles).values({
      userId: created.id,
      fullName,
      pseudonym: `Santri_${created.id}`,
      phone,
    });

    if (roleName === 'guru') {
      await db.insert(teachers).values({
        userId: created.id,
        nip: String(req.body?.nip || ''),
        specialization: String(req.body?.specialization || 'Guru Madrasah'),
      });
    } else if (roleName === 'siswa') {
      const nis = String(req.body?.nis || username);
      const nisn = String(req.body?.nisn || `00${Date.now().toString().slice(-8)}`);
      const classId = req.body?.classId ? Number(req.body.classId) : null;
      const [stu] = await db
        .insert(students)
        .values({
          userId: created.id,
          nis,
          nisn,
          classId,
          enrollmentYear: new Date().getFullYear(),
        })
        .returning();

      if (classId) {
        const [activeAy] = await db
          .select()
          .from(academicYears)
          .where(eq(academicYears.isActive, true))
          .limit(1);
        if (activeAy) {
          await db
            .insert(classMembers)
            .values({ classId, studentId: stu.id, academicYearId: activeAy.id })
            .onConflictDoNothing();
        }
      }
    }

    await logActivity({
      userId: req.authUser!.id,
      action: 'CREATE_USER',
      entityType: 'user',
      entityId: created.id,
      details: `Menambahkan akun ${roleName}: ${fullName} (${username})`,
    });

    return res.status(201).json({
      id: created.id,
      temporaryPassword: generatedTemp ? password : undefined,
      message: generatedTemp
        ? `Akun berhasil dibuat. Kata sandi sementara (wajib diganti saat masuk): ${password}`
        : 'Akun berhasil dibuat. Pengguna wajib mengganti kata sandi saat masuk pertama kali.',
    });
  } catch (err: unknown) {
    console.error('Create user error:', err);
    const msg =
      err instanceof Error && err.message.includes('unique')
        ? 'Username, email, NIS, atau NISN sudah terdaftar.'
        : 'Gagal membuat akun pengguna.';
    return res.status(400).json({ error: msg });
  }
});

// Update User / Toggle Active / Change Class
adminRouter.patch('/admin/users/:id', requireAuth, requireRole('admin'), async (req: AuthRequest, res) => {
  try {
    const id = Number(req.params.id);
    if (!Number.isFinite(id)) return res.status(400).json({ error: 'ID tidak valid.' });

    const [targetUser] = await db.select().from(users).where(eq(users.id, id)).limit(1);
    if (!targetUser) {
      return res.status(404).json({ error: 'Pengguna tidak ditemukan.' });
    }

    const updates: Partial<typeof users.$inferInsert> = { updatedAt: new Date() };
    if (typeof req.body?.isActive === 'boolean') {
      if (id === req.authUser!.id && req.body.isActive === false) {
        return res.status(400).json({ error: 'Tidak dapat menonaktifkan akun Admin Anda sendiri.' });
      }
      updates.isActive = req.body.isActive;
    }
    if (req.body?.email) updates.email = String(req.body.email).trim().toLowerCase();
    if (req.body?.roleName) {
      const [r] = await db.select().from(roles).where(eq(roles.name, String(req.body.roleName))).limit(1);
      if (!r) return res.status(400).json({ error: 'Role tidak valid.' });
      if (id === req.authUser!.id && r.name !== 'admin') {
        return res.status(400).json({ error: 'Tidak dapat menurunkan role akun Admin Anda sendiri.' });
      }
      updates.roleId = r.id;
    }

    await db.update(users).set(updates).where(eq(users.id, id));

    if (req.body?.fullName || req.body?.phone !== undefined) {
      const profUpdates: Partial<typeof profiles.$inferInsert> = {};
      if (req.body.fullName) profUpdates.fullName = String(req.body.fullName).trim();
      if (req.body.phone !== undefined) profUpdates.phone = String(req.body.phone).trim();
      await db.update(profiles).set(profUpdates).where(eq(profiles.userId, id));
    }

    if (req.body?.nip !== undefined || req.body?.specialization !== undefined) {
      await db
        .update(teachers)
        .set({
          ...(req.body.nip !== undefined ? { nip: String(req.body.nip) } : {}),
          ...(req.body.specialization !== undefined
            ? { specialization: String(req.body.specialization) }
            : {}),
        })
        .where(eq(teachers.userId, id));
    }

    if (req.body?.classId !== undefined || req.body?.nis !== undefined || req.body?.nisn !== undefined) {
      await db
        .update(students)
        .set({
          ...(req.body.classId !== undefined
            ? { classId: req.body.classId ? Number(req.body.classId) : null }
            : {}),
          ...(req.body.nis ? { nis: String(req.body.nis) } : {}),
          ...(req.body.nisn ? { nisn: String(req.body.nisn) } : {}),
        })
        .where(eq(students.userId, id));
    }

    await logActivity({
      userId: req.authUser!.id,
      action: 'UPDATE_USER',
      entityType: 'user',
      entityId: id,
      details: `Memperbarui data pengguna ID #${id}.`,
    });

    return res.json({ message: 'Data pengguna berhasil diperbarui.' });
  } catch (err) {
    console.error('Update user error:', err);
    return res.status(500).json({ error: 'Gagal memperbarui pengguna.' });
  }
});

// Reset User Password (generates a secure temporary password and requires password change)
adminRouter.post(
  '/admin/users/:id/reset-password',
  requireAuth,
  requireRole('admin'),
  async (req: AuthRequest, res) => {
    try {
      const id = Number(req.params.id);
      if (!Number.isFinite(id)) {
        return res.status(400).json({ error: 'ID pengguna tidak valid.' });
      }
      const supplied = String(req.body?.newPassword || '').trim();
      const newPassword = supplied || generateTemporaryPassword();
      if (newPassword.length < 8) {
        return res.status(400).json({ error: 'Kata sandi baru minimal 8 karakter.' });
      }
      await db
        .update(users)
        .set({
          passwordHash: hashPassword(newPassword),
          mustChangePassword: true,
          updatedAt: new Date(),
        })
        .where(eq(users.id, id));

      await logActivity({
        userId: req.authUser!.id,
        action: 'RESET_PASSWORD',
        entityType: 'user',
        entityId: id,
        details: `Mereset kata sandi pengguna ID #${id} (wajib ganti saat login).`,
      });

      return res.json({
        temporaryPassword: newPassword,
        message: `Kata sandi sementara dibuat (wajib diganti saat login): ${newPassword}`,
      });
    } catch (err) {
      console.error('Reset password error:', err);
      return res.status(500).json({ error: 'Gagal mereset kata sandi.' });
    }
  }
);

// Delete User
adminRouter.delete('/admin/users/:id', requireAuth, requireRole('admin'), async (req: AuthRequest, res) => {
  try {
    const id = Number(req.params.id);
    if (id === req.authUser!.id) {
      return res.status(400).json({ error: 'Tidak dapat menghapus akun Anda sendiri.' });
    }
    await db.delete(users).where(eq(users.id, id));
    await logActivity({
      userId: req.authUser!.id,
      action: 'DELETE_USER',
      entityType: 'user',
      entityId: id,
      details: `Menghapus akun pengguna ID #${id}.`,
    });
    return res.json({ message: 'Akun berhasil dihapus.' });
  } catch (err) {
    console.error('Delete user error:', err);
    return res.status(500).json({ error: 'Gagal menghapus pengguna.' });
  }
});

// Bulk Import Users from CSV rows
adminRouter.post(
  '/admin/users/import',
  requireAuth,
  requireRole('admin'),
  async (req: AuthRequest, res) => {
    try {
      const roleName = String(req.body?.role || 'siswa');
      const rows = Array.isArray(req.body?.rows) ? req.body.rows : [];
      if (rows.length === 0) {
        return res.status(400).json({ error: 'Tidak ada baris data yang valid untuk diimpor.' });
      }

      const [roleRow] = await db.select().from(roles).where(eq(roles.name, roleName)).limit(1);
      if (!roleRow) return res.status(400).json({ error: 'Role tidak valid.' });

      const allClasses = await db.select().from(classes);
      let imported = 0;
      let skipped = 0;

      for (const row of rows.slice(0, 200)) {
        const fullName = String(row.nama || row.fullname || row.name || '').trim();
        const username = String(row.username || row.nis || row.nip || '').trim();
        const email =
          String(row.email || '').trim().toLowerCase() ||
          `${username.replace(/[^a-z0-9]/gi, '').toLowerCase()}@mafatihulhuda.sch.id`;
        const rawRowPass = String(row.password || '').trim();
        const password = rawRowPass.length >= 8 ? rawRowPass : generateTemporaryPassword();
        if (!fullName || !username) {
          skipped++;
          continue;
        }
        try {
          const [created] = await db
            .insert(users)
            .values({
              username,
              email,
              passwordHash: hashPassword(password),
              roleId: roleRow.id,
              isActive: true,
              mustChangePassword: true,
            })
            .returning();

          await db.insert(profiles).values({
            userId: created.id,
            fullName,
            pseudonym: `Santri_${created.id}`,
            phone: String(row.telepon || row.phone || ''),
          });

          if (roleName === 'guru') {
            await db.insert(teachers).values({
              userId: created.id,
              nip: String(row.nip || ''),
              specialization: String(row.mapel || row.specialization || 'Guru Madrasah'),
            });
          } else if (roleName === 'siswa') {
            const clsMatch = allClasses.find(
              (c) => c.name.toLowerCase() === String(row.kelas || '').toLowerCase()
            );
            await db.insert(students).values({
              userId: created.id,
              nis: String(row.nis || username),
              nisn: String(row.nisn || `00${Math.floor(10000000 + Math.random() * 89999999)}`),
              classId: clsMatch?.id || allClasses[0]?.id || null,
            });
          }
          imported++;
        } catch {
          skipped++;
        }
      }

      await logActivity({
        userId: req.authUser!.id,
        action: 'IMPORT_USERS',
        entityType: 'user',
        details: `Impor massal ${roleName}: ${imported} berhasil, ${skipped} dilewati.`,
      });

      return res.json({ imported, skipped, message: `${imported} akun berhasil diimpor (${skipped} dilewati).` });
    } catch (err) {
      console.error('Import users error:', err);
      return res.status(500).json({ error: 'Gagal memproses impor data pengguna.' });
    }
  }
);

// Academic Years & Semesters CRUD
adminRouter.post(
  '/admin/academic-years',
  requireAuth,
  requireRole('admin'),
  async (req: AuthRequest, res) => {
    try {
      const name = String(req.body?.name || '').trim();
      const curriculum = String(req.body?.curriculum || 'Kurikulum Merdeka Madrasah').trim();
      if (!name) return res.status(400).json({ error: 'Nama tahun ajaran wajib diisi.' });

      const [ay] = await db
        .insert(academicYears)
        .values({ name, curriculum, isActive: Boolean(req.body?.isActive) })
        .returning();

      await db.insert(semesters).values([
        { academicYearId: ay.id, name: 'Ganjil', isActive: false },
        { academicYearId: ay.id, name: 'Genap', isActive: false },
      ]);

      return res.status(201).json({ academicYear: ay, message: 'Tahun ajaran berhasil ditambahkan.' });
    } catch (err) {
      console.error('Create academic year error:', err);
      return res.status(400).json({ error: 'Tahun ajaran sudah ada atau tidak valid.' });
    }
  }
);

adminRouter.patch(
  '/admin/academic-years/:id/activate',
  requireAuth,
  requireRole('admin'),
  async (req, res) => {
    try {
      const id = Number(req.params.id);
      await db.update(academicYears).set({ isActive: false });
      await db.update(academicYears).set({ isActive: true }).where(eq(academicYears.id, id));
      return res.json({ message: 'Tahun ajaran aktif diperbarui.' });
    } catch (err) {
      console.error('Activate academic year error:', err);
      return res.status(500).json({ error: 'Gagal mengaktifkan tahun ajaran.' });
    }
  }
);

adminRouter.patch(
  '/admin/semesters/:id/activate',
  requireAuth,
  requireRole('admin'),
  async (req, res) => {
    try {
      const id = Number(req.params.id);
      await db.update(semesters).set({ isActive: false });
      await db.update(semesters).set({ isActive: true }).where(eq(semesters.id, id));
      return res.json({ message: 'Semester aktif diperbarui.' });
    } catch (err) {
      console.error('Activate semester error:', err);
      return res.status(500).json({ error: 'Gagal mengaktifkan semester.' });
    }
  }
);

// Classes CRUD & Student Promotion (Kenaikan Kelas)
adminRouter.post('/admin/classes', requireAuth, requireRole('admin'), async (req, res) => {
  try {
    const name = String(req.body?.name || '').trim();
    const gradeLevel = String(req.body?.gradeLevel || 'X');
    const rombel = String(req.body?.rombel || 'IPA 1').trim();
    const homeroomTeacherId = req.body?.homeroomTeacherId ? Number(req.body.homeroomTeacherId) : null;
    const [activeAy] = await db
      .select()
      .from(academicYears)
      .where(eq(academicYears.isActive, true))
      .limit(1);

    if (!name || !activeAy) {
      return res.status(400).json({ error: 'Nama kelas wajib diisi dan tahun ajaran aktif harus tersedia.' });
    }

    const [created] = await db
      .insert(classes)
      .values({
        name,
        gradeLevel,
        rombel,
        academicYearId: activeAy.id,
        homeroomTeacherId,
      })
      .returning();

    return res.status(201).json({ cls: created, message: 'Kelas berhasil ditambahkan.' });
  } catch (err) {
    console.error('Create class error:', err);
    return res.status(500).json({ error: 'Gagal menambahkan kelas.' });
  }
});

adminRouter.delete('/admin/classes/:id', requireAuth, requireRole('admin'), async (req, res) => {
  try {
    await db.delete(classes).where(eq(classes.id, Number(req.params.id)));
    return res.json({ message: 'Kelas berhasil dihapus.' });
  } catch (err) {
    console.error('Delete class error:', err);
    return res.status(500).json({ error: 'Gagal menghapus kelas.' });
  }
});

adminRouter.post('/admin/classes/promote', requireAuth, requireRole('admin'), async (req: AuthRequest, res) => {
  try {
    const fromClassId = Number(req.body?.fromClassId);
    const toClassId = req.body?.toClassId ? Number(req.body.toClassId) : null;

    const [fromCls] = await db.select().from(classes).where(eq(classes.id, fromClassId)).limit(1);
    if (!fromCls) return res.status(404).json({ error: 'Kelas asal tidak ditemukan.' });

    const nextGrade = promoteGradeLevel(fromCls.gradeLevel);
    const classStudents = await db.select().from(students).where(eq(students.classId, fromClassId));

    if (nextGrade === 'Lulus') {
      for (const s of classStudents) {
        await db
          .update(students)
          .set({ status: 'Lulus', classId: null })
          .where(eq(students.id, s.id));
      }
    } else if (toClassId) {
      for (const s of classStudents) {
        await db.update(students).set({ classId: toClassId }).where(eq(students.id, s.id));
      }
    } else {
      return res.status(400).json({ error: 'Pilih kelas tujuan kenaikan kelas.' });
    }

    await logActivity({
      userId: req.authUser!.id,
      action: 'PROMOTE_CLASS',
      entityType: 'class',
      entityId: fromClassId,
      details: `Memproses kenaikan kelas untuk ${classStudents.length} siswa dari ${fromCls.name} ke ${nextGrade}.`,
    });

    return res.json({
      count: classStudents.length,
      message: `${classStudents.length} siswa berhasil diproses naik ke tingkat ${nextGrade}.`,
    });
  } catch (err) {
    console.error('Promote class error:', err);
    return res.status(500).json({ error: 'Gagal memproses kenaikan kelas.' });
  }
});

// Subjects CRUD
adminRouter.post('/admin/subjects', requireAuth, requireRole('admin'), async (req, res) => {
  try {
    const code = String(req.body?.code || '').trim().toUpperCase();
    const name = String(req.body?.name || '').trim();
    const category = String(req.body?.category || 'Umum');
    const color = String(req.body?.color || '#047857');
    const description = String(req.body?.description || '');
    if (!code || !name) return res.status(400).json({ error: 'Kode dan nama mata pelajaran wajib diisi.' });

    const [created] = await db
      .insert(subjects)
      .values({ code, name, category, color, description })
      .returning();
    return res.status(201).json({ subject: created, message: 'Mata pelajaran ditambahkan.' });
  } catch (err) {
    console.error('Create subject error:', err);
    return res.status(400).json({ error: 'Kode atau nama mata pelajaran sudah ada.' });
  }
});

adminRouter.delete('/admin/subjects/:id', requireAuth, requireRole('admin'), async (req, res) => {
  try {
    await db.delete(subjects).where(eq(subjects.id, Number(req.params.id)));
    return res.json({ message: 'Mata pelajaran berhasil dihapus.' });
  } catch (err) {
    console.error('Delete subject error:', err);
    return res.status(500).json({ error: 'Gagal menghapus mata pelajaran.' });
  }
});

// Teacher Assignments (Guru Pengampu)
adminRouter.post(
  '/admin/teacher-assignments',
  requireAuth,
  requireRole('admin'),
  async (req, res) => {
    try {
      const teacherId = Number(req.body?.teacherId);
      const subjectId = Number(req.body?.subjectId);
      const classId = Number(req.body?.classId);
      const [activeAy] = await db
        .select()
        .from(academicYears)
        .where(eq(academicYears.isActive, true))
        .limit(1);

      if (!teacherId || !subjectId || !classId || !activeAy) {
        return res.status(400).json({ error: 'Guru, mata pelajaran, dan kelas wajib dipilih.' });
      }

      const [created] = await db
        .insert(teacherAssignments)
        .values({ teacherId, subjectId, classId, academicYearId: activeAy.id })
        .onConflictDoNothing()
        .returning();

      return res.status(201).json({ assignment: created, message: 'Guru pengampu berhasil ditetapkan.' });
    } catch (err) {
      console.error('Assign teacher error:', err);
      return res.status(500).json({ error: 'Gagal menetapkan guru pengampu.' });
    }
  }
);

adminRouter.delete(
  '/admin/teacher-assignments/:id',
  requireAuth,
  requireRole('admin'),
  async (req, res) => {
    try {
      await db.delete(teacherAssignments).where(eq(teacherAssignments.id, Number(req.params.id)));
      return res.json({ message: 'Penugasan guru pengampu dihapus.' });
    } catch (err) {
      console.error('Delete teacher assignment error:', err);
      return res.status(500).json({ error: 'Gagal menghapus penugasan.' });
    }
  }
);

// School Settings Update
adminRouter.patch('/admin/settings', requireAuth, requireRole('admin'), async (req: AuthRequest, res) => {
  try {
    const existing = await db.select().from(schoolSettings).limit(1);
    const logoUrl = String(req.body?.logoUrl || existing[0]?.logoUrl || '');
    const bannerUrl = String(req.body?.bannerUrl || existing[0]?.bannerUrl || '');

    if (!isValidHttpOrLocalUrl(logoUrl) || !isValidHttpOrLocalUrl(bannerUrl)) {
      return res.status(400).json({ error: 'URL logo atau banner tidak valid.' });
    }

    const payload = {
      schoolName: String(req.body?.schoolName || existing[0]?.schoolName || 'MA Mafatihul Huda Cipari, Cilacap'),
      appName: String(req.body?.appName || existing[0]?.appName || 'E-Book MA Mafatihul Huda'),
      address: String(req.body?.address || existing[0]?.address || ''),
      logoUrl,
      bannerUrl,
      primaryColor: String(req.body?.primaryColor || '#047857'),
      accentColor: String(req.body?.accentColor || '#C99A3E'),
      maxUploadMb: Math.max(1, Math.min(100, Number(req.body?.maxUploadMb) || 25)),
      leaderboardEnabled:
        typeof req.body?.leaderboardEnabled === 'boolean'
          ? req.body.leaderboardEnabled
          : existing[0]?.leaderboardEnabled ?? true,
      demoModeEnabled:
        typeof req.body?.demoModeEnabled === 'boolean'
          ? req.body.demoModeEnabled
          : existing[0]?.demoModeEnabled ?? true,
      aiAssistantEnabled:
        typeof req.body?.aiAssistantEnabled === 'boolean'
          ? req.body.aiAssistantEnabled
          : existing[0]?.aiAssistantEnabled ?? true,
      updatedAt: new Date(),
    };

    let saved;
    if (existing[0]) {
      [saved] = await db
        .update(schoolSettings)
        .set(payload)
        .where(eq(schoolSettings.id, existing[0].id))
        .returning();
    } else {
      [saved] = await db.insert(schoolSettings).values(payload).returning();
    }

    await logActivity({
      userId: req.authUser!.id,
      action: 'UPDATE_SETTINGS',
      entityType: 'settings',
      details: 'Admin memperbarui pengaturan identitas dan konfigurasi aplikasi madrasah.',
    });

    return res.json({ settings: saved, message: 'Pengaturan aplikasi berhasil disimpan.' });
  } catch (err) {
    console.error('Update settings error:', err);
    return res.status(500).json({ error: 'Gagal menyimpan pengaturan.' });
  }
});

// Database Backup (JSON Snapshot) & Restore
adminRouter.get('/admin/backup', requireAuth, requireRole('admin'), async (req: AuthRequest, res) => {
  try {
    const [settingsData, subjectsData, classesData, ebooksData, quizzesData, assignmentsData, announcementsData] =
      await Promise.all([
        db.select().from(schoolSettings),
        db.select().from(subjects),
        db.select().from(classes),
        db.select().from(ebooks),
        db.select().from(quizzes),
        db.select().from(assignments),
        db.select().from(announcements),
      ]);

    await logActivity({
      userId: req.authUser!.id,
      action: 'BACKUP_DATABASE',
      entityType: 'system',
      details: 'Admin mengunduh cadangan (backup) data madrasah.',
    });

    return res.json({
      exportedAt: new Date().toISOString(),
      schoolName: settingsData[0]?.schoolName || 'MA Mafatihul Huda Cipari, Cilacap',
      counts: {
        subjects: subjectsData.length,
        classes: classesData.length,
        ebooks: ebooksData.length,
        quizzes: quizzesData.length,
        assignments: assignmentsData.length,
      },
      data: {
        schoolSettings: settingsData,
        subjects: subjectsData,
        classes: classesData,
        ebooks: ebooksData,
        announcements: announcementsData,
      },
    });
  } catch (err) {
    console.error('Backup error:', err);
    return res.status(500).json({ error: 'Gagal membuat backup database.' });
  }
});

adminRouter.post('/admin/restore', requireAuth, requireRole('admin'), async (req: AuthRequest, res) => {
  try {
    const backup = req.body?.data;
    if (!backup || typeof backup !== 'object') {
      return res.status(400).json({ error: 'Format file backup tidak valid.' });
    }
    if (Array.isArray(backup.schoolSettings) && backup.schoolSettings[0]) {
      const s = backup.schoolSettings[0];
      const existing = await db.select().from(schoolSettings).limit(1);
      if (existing[0]) {
        await db
          .update(schoolSettings)
          .set({
            schoolName: String(s.schoolName || existing[0].schoolName),
            appName: String(s.appName || existing[0].appName),
            address: String(s.address || existing[0].address),
            primaryColor: String(s.primaryColor || existing[0].primaryColor),
            accentColor: String(s.accentColor || existing[0].accentColor),
            updatedAt: new Date(),
          })
          .where(eq(schoolSettings.id, existing[0].id));
      }
    }
    await logActivity({
      userId: req.authUser!.id,
      action: 'RESTORE_DATABASE',
      entityType: 'system',
      details: 'Admin memulihkan konfigurasi dari berkas backup.',
    });
    return res.json({ message: 'Data cadangan berhasil dipulihkan.' });
  } catch (err) {
    console.error('Restore error:', err);
    return res.status(500).json({ error: 'Gagal memulihkan data backup.' });
  }
});

// Activity Logs
adminRouter.get('/admin/logs', requireAuth, requireRole('admin'), async (_req, res) => {
  try {
    const logs = await db
      .select({
        id: activityLogs.id,
        action: activityLogs.action,
        entityType: activityLogs.entityType,
        entityId: activityLogs.entityId,
        details: activityLogs.details,
        createdAt: activityLogs.createdAt,
        actorName: profiles.fullName,
      })
      .from(activityLogs)
      .leftJoin(profiles, eq(activityLogs.userId, profiles.userId))
      .orderBy(desc(activityLogs.createdAt))
      .limit(100);

    return res.json({ logs });
  } catch (err) {
    console.error('Activity logs error:', err);
    return res.status(500).json({ error: 'Gagal memuat log aktivitas.' });
  }
});
