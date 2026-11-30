import { Router } from 'express';
import multer from 'multer';
import path from 'node:path';
import fs from 'node:fs';
import crypto from 'node:crypto';
import { eq, and, desc, asc, sql } from 'drizzle-orm';
import { db } from '../../db/index.ts';
import {
  ebooks,
  ebookChapters,
  ebookContents,
  subjects,
  readingProgress,
  bookmarks,
  studentNotes,
  favorites,
  schoolSettings,
} from '../../db/schema.ts';
import { requireAuth, requireRole, type AuthRequest } from '../../middleware/auth.ts';
import {
  UPLOAD_DIR,
  signFileUrl,
  resignStoredFileUrl,
  verifyFileSignature,
  safeResolveUploadPath,
} from '../security.ts';
import { logActivity, notifyRole, notifyUser, awardXp, grantAchievementIfNew } from '../helpers.ts';

export const ebooksRouter = Router();

const ALLOWED_EXTENSIONS = new Set([
  '.pdf',
  '.epub',
  '.jpg',
  '.jpeg',
  '.png',
  '.webp',
  '.mp3',
  '.mp4',
  '.doc',
  '.docx',
]);

const storage = multer.diskStorage({
  destination: (_req, _file, cb) => cb(null, UPLOAD_DIR),
  filename: (_req, file, cb) => {
    const ext = path.extname(file.originalname).toLowerCase();
    const safeExt = ALLOWED_EXTENSIONS.has(ext) ? ext : '.bin';
    const unique = `${Date.now()}-${crypto.randomBytes(6).toString('hex')}${safeExt}`;
    cb(null, unique);
  },
});

const upload = multer({
  storage,
  limits: { fileSize: 50 * 1024 * 1024 },
  fileFilter: (_req, file, cb) => {
    const ext = path.extname(file.originalname).toLowerCase();
    if (!ALLOWED_EXTENSIONS.has(ext)) {
      return cb(new Error('Format file tidak didukung. Gunakan PDF, EPUB, gambar, audio/video, atau dokumen.'));
    }
    cb(null, true);
  },
});

// Secure file upload endpoint (validates dynamic maxUploadMb from school_settings)
ebooksRouter.post('/uploads', requireAuth, (req: AuthRequest, res) => {
  upload.single('file')(req, res, async (err) => {
    if (err) {
      return res.status(400).json({ error: err.message || 'Gagal mengunggah berkas.' });
    }
    if (!req.file) {
      return res.status(400).json({ error: 'Tidak ada berkas yang dipilih.' });
    }
    try {
      const [settings] = await db.select().from(schoolSettings).limit(1);
      const maxMb = settings?.maxUploadMb || 25;
      if (req.file.size > maxMb * 1024 * 1024) {
        fs.unlinkSync(req.file.path);
        return res.status(400).json({ error: `Ukuran berkas melebihi batas maksimal ${maxMb} MB.` });
      }
      const signedUrl = signFileUrl(req.file.filename, 60 * 60 * 24 * 7);
      await logActivity({
        userId: req.authUser!.id,
        action: 'UPLOAD_FILE',
        entityType: 'file',
        details: `Mengunggah berkas: ${req.file.originalname} (${Math.round(req.file.size / 1024)} KB)`,
      });
      return res.status(201).json({
        filename: req.file.filename,
        originalName: req.file.originalname,
        size: req.file.size,
        url: signedUrl,
      });
    } catch (e) {
      console.error('Upload error:', e);
      return res.status(500).json({ error: 'Terjadi kesalahan saat menyimpan berkas.' });
    }
  });
});

// Private file serving with signed URL verification & path confinement
ebooksRouter.get('/files/:filename', (req, res) => {
  const filename = String(req.params.filename || '');
  const exp = String(req.query.exp || '');
  const sig = String(req.query.sig || '');

  if (!verifyFileSignature(filename, exp, sig)) {
    return res.status(403).json({ error: 'Tautan berkas tidak valid atau sudah kedaluwarsa.' });
  }

  const resolved = safeResolveUploadPath(filename);
  if (!resolved || !fs.existsSync(resolved)) {
    return res.status(404).json({ error: 'Berkas tidak ditemukan.' });
  }

  res.setHeader('X-Content-Type-Options', 'nosniff');
  return res.sendFile(resolved);
});

// List E-Books (RBAC scoped)
ebooksRouter.get('/ebooks', requireAuth, async (req: AuthRequest, res) => {
  try {
    const user = req.authUser!;
    const rows = await db
      .select({
        ebook: ebooks,
        subjectName: subjects.name,
        subjectColor: subjects.color,
        subjectCategory: subjects.category,
      })
      .from(ebooks)
      .leftJoin(subjects, eq(ebooks.subjectId, subjects.id))
      .orderBy(desc(ebooks.createdAt));

    const userProgress = await db
      .select()
      .from(readingProgress)
      .where(eq(readingProgress.userId, user.id));
    const userFavs = await db.select().from(favorites).where(eq(favorites.userId, user.id));

    const progMap = new Map(userProgress.map((p) => [p.ebookId, p]));
    const favSet = new Set(userFavs.map((f) => f.ebookId));

    const filtered = rows
      .filter(({ ebook }) => {
        if (user.role === 'admin') return true;
        if (user.role === 'guru') {
          return ebook.status === 'published' || ebook.authorId === user.id;
        }
        // Siswa: only published and matching grade/class or 'Semua'
        if (ebook.status !== 'published') return false;
        if (ebook.accessScope === 'class' && ebook.classId && user.classId && ebook.classId !== user.classId) {
          return false;
        }
        return true;
      })
      .map(({ ebook, subjectName, subjectColor, subjectCategory }) => {
        const prog = progMap.get(ebook.id);
        return {
          ...ebook,
          coverUrl: resignStoredFileUrl(ebook.coverUrl),
          fileUrl: resignStoredFileUrl(ebook.fileUrl),
          subjectName: subjectName || 'Umum',
          subjectColor: subjectColor || '#047857',
          subjectCategory: subjectCategory || 'Umum',
          isFavorite: favSet.has(ebook.id),
          progressPercent: prog?.percentComplete || 0,
          lastChapterId: prog?.lastChapterId || null,
          lastPage: prog?.lastPage || 1,
          durationSeconds: prog?.durationSeconds || 0,
        };
      });

    return res.json({ ebooks: filtered });
  } catch (err) {
    console.error('List ebooks error:', err);
    return res.status(500).json({ error: 'Gagal memuat daftar e-book.' });
  }
});

// Get E-Book Full Detail (Chapters, Interactive Blocks, User Bookmarks, Notes)
ebooksRouter.get('/ebooks/:id', requireAuth, async (req: AuthRequest, res) => {
  try {
    const ebookId = Number(req.params.id);
    if (!Number.isFinite(ebookId)) return res.status(400).json({ error: 'ID e-book tidak valid.' });

    const [row] = await db
      .select({
        ebook: ebooks,
        subjectName: subjects.name,
        subjectColor: subjects.color,
      })
      .from(ebooks)
      .leftJoin(subjects, eq(ebooks.subjectId, subjects.id))
      .where(eq(ebooks.id, ebookId))
      .limit(1);

    if (!row) return res.status(404).json({ error: 'E-Book tidak ditemukan.' });

    const user = req.authUser!;
    if (user.role === 'siswa' && row.ebook.status !== 'published') {
      return res.status(403).json({ error: 'E-Book ini belum dipublikasikan.' });
    }

    const chapterRows = await db
      .select()
      .from(ebookChapters)
      .where(eq(ebookChapters.ebookId, ebookId))
      .orderBy(asc(ebookChapters.orderIndex), asc(ebookChapters.id));

    const chapterIds = chapterRows.map((c) => c.id);
    const contentRows =
      chapterIds.length > 0
        ? await db.select().from(ebookContents).orderBy(asc(ebookContents.orderIndex), asc(ebookContents.id))
        : [];

    const chaptersWithBlocks = chapterRows.map((ch) => ({
      ...ch,
      blocks: contentRows.filter((b) => b.chapterId === ch.id),
    }));

    const [progRows, bmRows, noteRows, favRows] = await Promise.all([
      db
        .select()
        .from(readingProgress)
        .where(and(eq(readingProgress.userId, user.id), eq(readingProgress.ebookId, ebookId)))
        .limit(1),
      db
        .select()
        .from(bookmarks)
        .where(and(eq(bookmarks.userId, user.id), eq(bookmarks.ebookId, ebookId)))
        .orderBy(desc(bookmarks.createdAt)),
      db
        .select()
        .from(studentNotes)
        .where(and(eq(studentNotes.userId, user.id), eq(studentNotes.ebookId, ebookId)))
        .orderBy(desc(studentNotes.createdAt)),
      db
        .select()
        .from(favorites)
        .where(and(eq(favorites.userId, user.id), eq(favorites.ebookId, ebookId)))
        .limit(1),
    ]);

    // Increment read count softly
    await db
      .update(ebooks)
      .set({ readCount: sql`${ebooks.readCount} + 1` })
      .where(eq(ebooks.id, ebookId));

    return res.json({
      ebook: {
        ...row.ebook,
        coverUrl: resignStoredFileUrl(row.ebook.coverUrl),
        fileUrl: resignStoredFileUrl(row.ebook.fileUrl),
        subjectName: row.subjectName || 'Umum',
        subjectColor: row.subjectColor || '#047857',
      },
      chapters: chaptersWithBlocks,
      progress: progRows[0] || null,
      bookmarks: bmRows,
      notes: noteRows,
      isFavorite: favRows.length > 0,
    });
  } catch (err) {
    console.error('Get ebook detail error:', err);
    return res.status(500).json({ error: 'Gagal memuat detail e-book.' });
  }
});

// Create E-Book (Admin & Guru)
ebooksRouter.post(
  '/ebooks',
  requireAuth,
  requireRole('admin', 'guru'),
  async (req: AuthRequest, res) => {
    try {
      const user = req.authUser!;
      const title = String(req.body?.title || '').trim();
      if (!title) return res.status(400).json({ error: 'Judul e-book wajib diisi.' });

      const slug = `${title
        .toLowerCase()
        .replace(/[^a-z0-9]+/g, '-')
        .replace(/^-|-$/g, '')
        .slice(0, 48)}-${Date.now().toString().slice(-5)}`;

      const requestedStatus = String(req.body?.status || 'draft');
      // Only Admin can directly publish; Guru creates draft or submits pending for Admin approval
      const status =
        user.role === 'admin'
          ? requestedStatus
          : requestedStatus === 'pending'
          ? 'pending'
          : 'draft';

      const [created] = await db
        .insert(ebooks)
        .values({
          title,
          slug,
          description: String(req.body?.description || ''),
          authorName: String(req.body?.authorName || user.fullName),
          authorId: user.id,
          subjectId: req.body?.subjectId ? Number(req.body.subjectId) : null,
          gradeLevel: String(req.body?.gradeLevel || 'X'),
          classId: req.body?.classId ? Number(req.body.classId) : null,
          semesterName: String(req.body?.semesterName || 'Ganjil'),
          category: String(req.body?.category || 'Modul Interaktif'),
          format: String(req.body?.format || 'interactive'),
          fileUrl: String(req.body?.fileUrl || ''),
          coverUrl: String(req.body?.coverUrl || ''),
          status,
          allowDownload: req.body?.allowDownload !== false,
          accessScope: String(req.body?.accessScope || 'all'),
        })
        .returning();

      // Save chapters & content blocks if provided
      const incomingChapters = Array.isArray(req.body?.chapters) ? req.body.chapters : [];
      if (incomingChapters.length > 0) {
        for (let ci = 0; ci < incomingChapters.length; ci++) {
          const ch = incomingChapters[ci];
          const [savedCh] = await db
            .insert(ebookChapters)
            .values({
              ebookId: created.id,
              title: String(ch.title || `Bab ${ci + 1}`),
              orderIndex: ci,
              summary: String(ch.summary || ''),
            })
            .returning();

          const blocks = Array.isArray(ch.blocks) ? ch.blocks : [];
          for (let bi = 0; bi < blocks.length; bi++) {
            const bl = blocks[bi];
            await db.insert(ebookContents).values({
              chapterId: savedCh.id,
              blockType: String(bl.blockType || 'paragraph'),
              orderIndex: bi,
              contentJson: bl.contentJson || {},
            });
          }
        }
      } else if (created.format === 'interactive') {
        await db.insert(ebookChapters).values({
          ebookId: created.id,
          title: 'Bab 1: Pendahuluan',
          orderIndex: 0,
          summary: 'Pengantar materi pembelajaran.',
        });
      }

      if (status === 'pending') {
        await notifyRole({
          roleName: 'admin',
          type: 'approval',
          title: 'Pengajuan Publikasi E-Book',
          message: `${user.fullName} mengajukan e-book "${title}" untuk ditinjau.`,
          linkTarget: 'approvals',
        });
      } else if (status === 'published') {
        await notifyRole({
          roleName: 'siswa',
          type: 'ebook',
          title: 'E-Book Baru Tersedia',
          message: `E-Book "${title}" kini tersedia di Perpustakaan Digital.`,
          linkTarget: 'library',
        });
      }

      await logActivity({
        userId: user.id,
        action: 'CREATE_EBOOK',
        entityType: 'ebook',
        entityId: created.id,
        details: `Membuat e-book "${title}" (status: ${status}).`,
      });

      return res.status(201).json({ ebook: created, message: 'E-Book berhasil disimpan.' });
    } catch (err) {
      console.error('Create ebook error:', err);
      return res.status(500).json({ error: 'Gagal menyimpan e-book baru.' });
    }
  }
);

// Update E-Book, Autosave Chapters/Blocks, Approve/Reject/Archive
ebooksRouter.patch(
  '/ebooks/:id',
  requireAuth,
  requireRole('admin', 'guru'),
  async (req: AuthRequest, res) => {
    try {
      const ebookId = Number(req.params.id);
      const user = req.authUser!;
      const [existing] = await db.select().from(ebooks).where(eq(ebooks.id, ebookId)).limit(1);
      if (!existing) return res.status(404).json({ error: 'E-Book tidak ditemukan.' });

      if (user.role === 'guru' && existing.authorId !== user.id) {
        return res.status(403).json({ error: 'Anda hanya dapat mengubah e-book yang Anda buat.' });
      }

      const updates: Partial<typeof ebooks.$inferInsert> = { updatedAt: new Date() };
      if (req.body?.title) updates.title = String(req.body.title).trim();
      if (req.body?.description !== undefined) updates.description = String(req.body.description);
      if (req.body?.authorName) updates.authorName = String(req.body.authorName).trim();
      if (req.body?.subjectId !== undefined)
        updates.subjectId = req.body.subjectId ? Number(req.body.subjectId) : null;
      if (req.body?.gradeLevel) updates.gradeLevel = String(req.body.gradeLevel);
      if (req.body?.semesterName) updates.semesterName = String(req.body.semesterName);
      if (req.body?.category) updates.category = String(req.body.category);
      if (req.body?.coverUrl !== undefined) updates.coverUrl = String(req.body.coverUrl);
      if (req.body?.fileUrl !== undefined) updates.fileUrl = String(req.body.fileUrl);
      if (typeof req.body?.allowDownload === 'boolean') updates.allowDownload = req.body.allowDownload;
      if (req.body?.accessScope) updates.accessScope = String(req.body.accessScope);
      if (req.body?.reviewNotes !== undefined) updates.reviewNotes = String(req.body.reviewNotes);

      if (req.body?.status) {
        const nextStatus = String(req.body.status);
        if (user.role === 'guru' && nextStatus === 'published') {
          updates.status = 'pending';
        } else {
          updates.status = nextStatus;
        }
      }

      const [updated] = await db
        .update(ebooks)
        .set(updates)
        .where(eq(ebooks.id, ebookId))
        .returning();

      // Replace chapters & blocks when editor saves structured content
      if (Array.isArray(req.body?.chapters)) {
        await db.delete(ebookChapters).where(eq(ebookChapters.ebookId, ebookId));
        for (let ci = 0; ci < req.body.chapters.length; ci++) {
          const ch = req.body.chapters[ci];
          const [savedCh] = await db
            .insert(ebookChapters)
            .values({
              ebookId,
              title: String(ch.title || `Bab ${ci + 1}`),
              orderIndex: ci,
              summary: String(ch.summary || ''),
            })
            .returning();
          const blocks = Array.isArray(ch.blocks) ? ch.blocks : [];
          for (let bi = 0; bi < blocks.length; bi++) {
            const bl = blocks[bi];
            await db.insert(ebookContents).values({
              chapterId: savedCh.id,
              blockType: String(bl.blockType || 'paragraph'),
              orderIndex: bi,
              contentJson: bl.contentJson || {},
            });
          }
        }
      }

      // Send notifications on approval/rejection/submission
      if (updates.status === 'published' && existing.status !== 'published') {
        if (existing.authorId && existing.authorId !== user.id) {
          await notifyUser({
            userId: existing.authorId,
            type: 'approval',
            title: 'E-Book Disetujui & Dipublikasikan',
            message: `E-Book "${updated.title}" telah disetujui oleh Admin dan kini dapat dibaca siswa.`,
            linkTarget: 'my-ebooks',
          });
        }
        await notifyRole({
          roleName: 'siswa',
          type: 'ebook',
          title: 'E-Book Baru Dipublikasikan',
          message: `"${updated.title}" kini tersedia di Perpustakaan Digital.`,
          linkTarget: 'library',
        });
      } else if (updates.status === 'rejected' && existing.authorId) {
        await notifyUser({
          userId: existing.authorId,
          type: 'approval',
          title: 'E-Book Perlu Revisi',
          message: `Admin memberikan catatan revisi pada "${updated.title}": ${updated.reviewNotes || 'Silakan periksa kembali isi materi.'}`,
          linkTarget: 'my-ebooks',
        });
      } else if (updates.status === 'pending' && existing.status !== 'pending') {
        await notifyRole({
          roleName: 'admin',
          type: 'approval',
          title: 'Pengajuan Publikasi E-Book',
          message: `${user.fullName} mengajukan "${updated.title}" untuk persetujuan publikasi.`,
          linkTarget: 'approvals',
        });
      }

      await logActivity({
        userId: user.id,
        action: 'UPDATE_EBOOK',
        entityType: 'ebook',
        entityId: ebookId,
        details: `Memperbarui e-book "${updated.title}" (status: ${updated.status}).`,
      });

      return res.json({ ebook: updated, message: 'Perubahan e-book berhasil disimpan.' });
    } catch (err) {
      console.error('Update ebook error:', err);
      return res.status(500).json({ error: 'Gagal memperbarui e-book.' });
    }
  }
);

// Delete E-Book
ebooksRouter.delete(
  '/ebooks/:id',
  requireAuth,
  requireRole('admin', 'guru'),
  async (req: AuthRequest, res) => {
    try {
      const ebookId = Number(req.params.id);
      const user = req.authUser!;
      const [existing] = await db.select().from(ebooks).where(eq(ebooks.id, ebookId)).limit(1);
      if (!existing) return res.status(404).json({ error: 'E-Book tidak ditemukan.' });

      if (user.role === 'guru' && existing.authorId !== user.id) {
        return res.status(403).json({ error: 'Anda tidak berwenang menghapus e-book ini.' });
      }

      await db.delete(ebooks).where(eq(ebooks.id, ebookId));
      await logActivity({
        userId: user.id,
        action: 'DELETE_EBOOK',
        entityType: 'ebook',
        entityId: ebookId,
        details: `Menghapus e-book "${existing.title}".`,
      });
      return res.json({ message: 'E-Book berhasil dihapus.' });
    } catch (err) {
      console.error('Delete ebook error:', err);
      return res.status(500).json({ error: 'Gagal menghapus e-book.' });
    }
  }
);

// Save Reading Progress + Gamification XP
ebooksRouter.post('/ebooks/:id/progress', requireAuth, async (req: AuthRequest, res) => {
  try {
    const ebookId = Number(req.params.id);
    const userId = req.authUser!.id;
    const lastChapterId = req.body?.lastChapterId ? Number(req.body.lastChapterId) : null;
    const lastPage = Math.max(1, Number(req.body?.lastPage) || 1);
    const percentComplete = Math.max(0, Math.min(100, Math.round(Number(req.body?.percentComplete) || 0)));
    const addedSeconds = Math.max(0, Math.min(600, Math.round(Number(req.body?.addedSeconds) || 30)));

    const existing = await db
      .select()
      .from(readingProgress)
      .where(and(eq(readingProgress.userId, userId), eq(readingProgress.ebookId, ebookId)))
      .limit(1);

    const prevPercent = existing[0]?.percentComplete || 0;
    const newPercent = Math.max(prevPercent, percentComplete);
    const newDuration = (existing[0]?.durationSeconds || 0) + addedSeconds;

    if (existing[0]) {
      await db
        .update(readingProgress)
        .set({
          lastChapterId,
          lastPage,
          percentComplete: newPercent,
          durationSeconds: newDuration,
          updatedAt: new Date(),
        })
        .where(eq(readingProgress.id, existing[0].id));
    } else {
      await db.insert(readingProgress).values({
        userId,
        ebookId,
        lastChapterId,
        lastPage,
        percentComplete: newPercent,
        durationSeconds: newDuration,
      });
    }

    // Award XP for reading progress delta
    let xpEarned = 0;
    if (newPercent > prevPercent) {
      xpEarned += Math.min(30, Math.ceil((newPercent - prevPercent) / 3));
    }
    const addedMinutes = addedSeconds >= 45 ? 1 : 0;
    const xpResult = await awardXp(userId, xpEarned, addedMinutes);

    let unlockedBadge = false;
    if (newPercent >= 100 && prevPercent < 100) {
      unlockedBadge = await grantAchievementIfNew({
        userId,
        code: `finish_ebook_${ebookId}`,
        title: 'Khatam Modul Digital',
        description: 'Menyelesaikan 100% bacaan pada satu modul e-book interaktif.',
        icon: 'award',
        xpReward: 100,
      });
    }

    return res.json({
      percentComplete: newPercent,
      durationSeconds: newDuration,
      xpEarned,
      xp: xpResult.xp,
      level: xpResult.level,
      unlockedBadge,
    });
  } catch (err) {
    console.error('Save progress error:', err);
    return res.status(500).json({ error: 'Gagal menyimpan progres membaca.' });
  }
});

// Toggle Favorite
ebooksRouter.post('/ebooks/:id/favorite', requireAuth, async (req: AuthRequest, res) => {
  try {
    const ebookId = Number(req.params.id);
    const userId = req.authUser!.id;
    const existing = await db
      .select()
      .from(favorites)
      .where(and(eq(favorites.userId, userId), eq(favorites.ebookId, ebookId)))
      .limit(1);

    if (existing[0]) {
      await db.delete(favorites).where(eq(favorites.id, existing[0].id));
      return res.json({ isFavorite: false });
    }
    await db.insert(favorites).values({ userId, ebookId });
    return res.json({ isFavorite: true });
  } catch (err) {
    console.error('Toggle favorite error:', err);
    return res.status(500).json({ error: 'Gagal mengubah status favorit.' });
  }
});

// Bookmarks CRUD
ebooksRouter.post('/ebooks/:id/bookmarks', requireAuth, async (req: AuthRequest, res) => {
  try {
    const ebookId = Number(req.params.id);
    const [created] = await db
      .insert(bookmarks)
      .values({
        userId: req.authUser!.id,
        ebookId,
        chapterId: req.body?.chapterId ? Number(req.body.chapterId) : null,
        pageNumber: Math.max(1, Number(req.body?.pageNumber) || 1),
        label: String(req.body?.label || 'Penanda Halaman').trim(),
      })
      .returning();
    return res.status(201).json({ bookmark: created });
  } catch (err) {
    console.error('Create bookmark error:', err);
    return res.status(500).json({ error: 'Gagal menyimpan penanda halaman.' });
  }
});

ebooksRouter.delete('/bookmarks/:id', requireAuth, async (req: AuthRequest, res) => {
  try {
    await db
      .delete(bookmarks)
      .where(and(eq(bookmarks.id, Number(req.params.id)), eq(bookmarks.userId, req.authUser!.id)));
    return res.json({ message: 'Penanda dihapus.' });
  } catch (err) {
    console.error('Delete bookmark error:', err);
    return res.status(500).json({ error: 'Gagal menghapus penanda.' });
  }
});

// Student Notes & Highlights CRUD
ebooksRouter.post('/ebooks/:id/notes', requireAuth, async (req: AuthRequest, res) => {
  try {
    const ebookId = Number(req.params.id);
    const noteText = String(req.body?.noteText || '').trim();
    if (!noteText) return res.status(400).json({ error: 'Isi catatan wajib ditulis.' });

    const [created] = await db
      .insert(studentNotes)
      .values({
        userId: req.authUser!.id,
        ebookId,
        chapterId: req.body?.chapterId ? Number(req.body.chapterId) : null,
        highlightedText: String(req.body?.highlightedText || '').trim(),
        noteText,
        color: String(req.body?.color || 'emerald'),
      })
      .returning();

    return res.status(201).json({ note: created });
  } catch (err) {
    console.error('Create note error:', err);
    return res.status(500).json({ error: 'Gagal menyimpan catatan.' });
  }
});

ebooksRouter.delete('/notes/:id', requireAuth, async (req: AuthRequest, res) => {
  try {
    await db
      .delete(studentNotes)
      .where(and(eq(studentNotes.id, Number(req.params.id)), eq(studentNotes.userId, req.authUser!.id)));
    return res.json({ message: 'Catatan dihapus.' });
  } catch (err) {
    console.error('Delete note error:', err);
    return res.status(500).json({ error: 'Gagal menghapus catatan.' });
  }
});

// Student Personal Notes & Bookmarks Hub
ebooksRouter.get('/student/notes-hub', requireAuth, async (req: AuthRequest, res) => {
  try {
    const userId = req.authUser!.id;
    const [noteRows, bmRows] = await Promise.all([
      db
        .select({
          id: studentNotes.id,
          ebookId: studentNotes.ebookId,
          ebookTitle: ebooks.title,
          highlightedText: studentNotes.highlightedText,
          noteText: studentNotes.noteText,
          color: studentNotes.color,
          createdAt: studentNotes.createdAt,
        })
        .from(studentNotes)
        .leftJoin(ebooks, eq(studentNotes.ebookId, ebooks.id))
        .where(eq(studentNotes.userId, userId))
        .orderBy(desc(studentNotes.createdAt)),
      db
        .select({
          id: bookmarks.id,
          ebookId: bookmarks.ebookId,
          ebookTitle: ebooks.title,
          pageNumber: bookmarks.pageNumber,
          label: bookmarks.label,
          createdAt: bookmarks.createdAt,
        })
        .from(bookmarks)
        .leftJoin(ebooks, eq(bookmarks.ebookId, ebooks.id))
        .where(eq(bookmarks.userId, userId))
        .orderBy(desc(bookmarks.createdAt)),
    ]);

    return res.json({ notes: noteRows, bookmarks: bmRows });
  } catch (err) {
    console.error('Notes hub error:', err);
    return res.status(500).json({ error: 'Gagal memuat catatan dan penanda.' });
  }
});
