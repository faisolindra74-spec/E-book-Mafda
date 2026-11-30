import { Router } from 'express';
import { eq, or } from 'drizzle-orm';
import { db } from '../../db/index.ts';
import { users, profiles, students, schoolSettings } from '../../db/schema.ts';
import { hashPassword, verifyPassword, signSessionToken, resignStoredFileUrl } from '../security.ts';
import { requireAuth, loadAuthUserById, AuthRequest } from '../../middleware/auth.ts';
import { logActivity, notifyRole } from '../helpers.ts';

export const authRouter = Router();

// Public school settings (for Login screen & theme)
authRouter.get('/public/settings', async (_req, res) => {
  try {
    const rows = await db.select().from(schoolSettings).limit(1);
    const raw = rows[0] || {
      schoolName: 'MA Mafatihul Huda Cipari, Cilacap',
      appName: 'E-Book MA Mafatihul Huda',
      address: 'Jl. Raya Cipari, Kec. Cipari, Kab. Cilacap, Jawa Tengah',
      logoUrl: '/src/assets/images/logo_ma_mafatihul_huda_1796047955717.jpg',
      bannerUrl: '/src/assets/images/hero_madrasah_banner_1796047956150.jpg',
      primaryColor: '#047857',
      accentColor: '#C99A3E',
      maxUploadMb: 25,
      leaderboardEnabled: true,
      demoModeEnabled: true,
      aiAssistantEnabled: true,
    };
    const settings = {
      ...raw,
      logoUrl: resignStoredFileUrl(raw.logoUrl),
      bannerUrl: resignStoredFileUrl(raw.bannerUrl),
    };
    return res.json(settings);
  } catch (err) {
    console.error('Failed to fetch public settings:', err);
    return res.status(500).json({ error: 'Gagal memuat pengaturan madrasah.' });
  }
});

// Login with username, email, NIS, or NISN + password
authRouter.post('/auth/login', async (req, res) => {
  try {
    const identifier = String(req.body?.identifier || '').trim();
    const password = String(req.body?.password || '');

    if (!identifier || !password) {
      return res.status(400).json({ error: 'Username/NIS/NISN/Email dan kata sandi wajib diisi.' });
    }

    const lower = identifier.toLowerCase();

    // Check username or email first
    let foundUser = (
      await db
        .select()
        .from(users)
        .where(or(eq(users.username, identifier), eq(users.email, lower)))
        .limit(1)
    )[0];

    // If not found, check Student NIS or NISN
    if (!foundUser) {
      const studentRow = (
        await db
          .select()
          .from(students)
          .where(or(eq(students.nis, identifier), eq(students.nisn, identifier)))
          .limit(1)
      )[0];
      if (studentRow) {
        foundUser = (await db.select().from(users).where(eq(users.id, studentRow.userId)).limit(1))[0];
      }
    }

    if (!foundUser || !verifyPassword(password, foundUser.passwordHash)) {
      return res.status(401).json({ error: 'Identitas atau kata sandi tidak sesuai.' });
    }

    if (!foundUser.isActive) {
      return res.status(403).json({
        error: 'Akun Anda sedang dinonaktifkan. Hubungi Admin MA Mafatihul Huda.',
      });
    }

    await db.update(users).set({ lastLoginAt: new Date() }).where(eq(users.id, foundUser.id));

    const ctx = await loadAuthUserById(foundUser.id);
    if (!ctx) {
      return res.status(500).json({ error: 'Gagal memuat profil pengguna.' });
    }

    const token = signSessionToken({
      userId: ctx.id,
      role: ctx.role,
      username: ctx.username,
    });

    await logActivity({
      userId: ctx.id,
      action: 'LOGIN',
      entityType: 'user',
      entityId: ctx.id,
      details: `${ctx.fullName} (${ctx.role}) masuk ke sistem.`,
      ipAddress: req.ip || '',
    });

    return res.json({ token, user: ctx });
  } catch (err) {
    console.error('Login error:', err);
    return res.status(500).json({ error: 'Terjadi kesalahan saat proses masuk.' });
  }
});

// Get current authenticated user + full profile
authRouter.get('/auth/me', requireAuth, async (req: AuthRequest, res) => {
  try {
    const userId = req.authUser!.id;
    const profileRow = (
      await db.select().from(profiles).where(eq(profiles.userId, userId)).limit(1)
    )[0];
    return res.json({
      user: req.authUser,
      profile: profileRow || null,
    });
  } catch (err) {
    console.error('Failed to fetch auth profile:', err);
    return res.status(500).json({ error: 'Gagal memuat data sesi.' });
  }
});

// Forgot password request (notifies Admin safely)
authRouter.post('/auth/forgot-password', async (req, res) => {
  try {
    const identifier = String(req.body?.identifier || '').trim();
    if (!identifier) {
      return res.status(400).json({ error: 'Masukkan username, email, NIS, atau NISN Anda.' });
    }

    await notifyRole({
      roleName: 'admin',
      type: 'info',
      title: 'Permintaan Reset Kata Sandi',
      message: `Pengguna dengan identitas "${identifier}" mengajukan bantuan reset kata sandi.`,
      linkTarget: 'students',
    });

    await logActivity({
      action: 'FORGOT_PASSWORD_REQUEST',
      entityType: 'auth',
      details: `Permintaan reset kata sandi untuk identitas: ${identifier}`,
      ipAddress: req.ip || '',
    });

    return res.json({
      message:
        'Permintaan reset kata sandi telah diteruskan ke Admin MA Mafatihul Huda Cipari. Silakan hubungi operator madrasah untuk kata sandi sementara.',
    });
  } catch (err) {
    console.error('Forgot password error:', err);
    return res.status(500).json({ error: 'Gagal memproses permintaan lupa kata sandi.' });
  }
});

// Change own password
authRouter.post('/auth/change-password', requireAuth, async (req: AuthRequest, res) => {
  try {
    const oldPassword = String(req.body?.oldPassword || '');
    const newPassword = String(req.body?.newPassword || '');
    if (!oldPassword || newPassword.length < 6) {
      return res
        .status(400)
        .json({ error: 'Kata sandi lama wajib diisi dan kata sandi baru minimal 6 karakter.' });
    }

    const [userRow] = await db
      .select()
      .from(users)
      .where(eq(users.id, req.authUser!.id))
      .limit(1);

    if (!userRow || !verifyPassword(oldPassword, userRow.passwordHash)) {
      return res.status(400).json({ error: 'Kata sandi lama tidak cocok.' });
    }

    await db
      .update(users)
      .set({ passwordHash: hashPassword(newPassword), updatedAt: new Date() })
      .where(eq(users.id, userRow.id));

    await logActivity({
      userId: userRow.id,
      action: 'CHANGE_PASSWORD',
      entityType: 'user',
      entityId: userRow.id,
      details: 'Pengguna memperbarui kata sandi akun.',
    });

    return res.json({ message: 'Kata sandi berhasil diperbarui.' });
  } catch (err) {
    console.error('Change password error:', err);
    return res.status(500).json({ error: 'Gagal memperbarui kata sandi.' });
  }
});

// Update own profile
authRouter.patch('/auth/profile', requireAuth, async (req: AuthRequest, res) => {
  try {
    const userId = req.authUser!.id;
    const fullName = String(req.body?.fullName || '').trim();
    const pseudonym = String(req.body?.pseudonym || '').trim();
    const phone = String(req.body?.phone || '').trim();
    const address = String(req.body?.address || '').trim();
    const bio = String(req.body?.bio || '').trim();
    const dailyReadGoalMinutes = Math.max(
      5,
      Math.min(180, Number(req.body?.dailyReadGoalMinutes) || 20)
    );

    if (!fullName) {
      return res.status(400).json({ error: 'Nama lengkap wajib diisi.' });
    }

    await db
      .update(profiles)
      .set({ fullName, pseudonym, phone, address, bio, dailyReadGoalMinutes })
      .where(eq(profiles.userId, userId));

    const updated = await loadAuthUserById(userId);
    return res.json({ user: updated, message: 'Profil berhasil disimpan.' });
  } catch (err) {
    console.error('Profile update error:', err);
    return res.status(500).json({ error: 'Gagal memperbarui profil.' });
  }
});
