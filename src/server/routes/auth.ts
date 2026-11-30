import { Router, type Request } from 'express';
import { and, eq, or } from 'drizzle-orm';
import { db } from '../../db/index.ts';
import { users, roles, profiles, students, schoolSettings } from '../../db/schema.ts';
import { adminAuth } from '../../lib/firebase-admin.ts';
import {
  SESSION_COOKIE_NAME,
  buildClearSessionCookie,
  buildSessionCookie,
  hashPassword,
  parseCookies,
  resignStoredFileUrl,
  signSessionToken,
  timingSafeStringEqual,
  verifyPassword,
  verifySessionToken,
} from '../security.ts';
import {
  loadAuthUserById,
  requireAuth,
  resolveFirebaseUser,
  type AuthRequest,
} from '../../middleware/auth.ts';
import { logActivity, notifyRole } from '../helpers.ts';

export const authRouter = Router();

function isSecureRequest(req: Request): boolean {
  if (req.secure) return true;
  const proto = String(req.headers['x-forwarded-proto'] || '').toLowerCase();
  return proto.split(',')[0].trim() === 'https';
}

async function checkAdminSetupStatus(): Promise<{ adminSetupRequired: boolean }> {
  const [adminRole] = await db.select().from(roles).where(eq(roles.name, 'admin')).limit(1);
  if (!adminRole) {
    return { adminSetupRequired: true };
  }

  const adminUsers = await db
    .select()
    .from(users)
    .where(eq(users.roleId, adminRole.id));

  const configuredAdminPass = String(process.env.ADMIN_INITIAL_PASSWORD || '').trim();
  const unclaimedAdmin = adminUsers.find((u) => u.passwordHash === '!UNCLAIMED!');

  if (unclaimedAdmin && configuredAdminPass.length >= 8) {
    await db
      .update(users)
      .set({
        passwordHash: hashPassword(configuredAdminPass),
        isActive: true,
        mustChangePassword: true,
        updatedAt: new Date(),
      })
      .where(eq(users.id, unclaimedAdmin.id));
    return { adminSetupRequired: false };
  }

  const hasActiveAdmin = adminUsers.some(
    (u) => u.isActive && u.passwordHash && u.passwordHash !== '!UNCLAIMED!'
  );
  return { adminSetupRequired: !hasActiveAdmin };
}

// Public school settings (for Login screen & theme)
authRouter.get('/public/settings', async (_req, res) => {
  try {
    const [{ adminSetupRequired }, rows] = await Promise.all([
      checkAdminSetupStatus(),
      db.select().from(schoolSettings).limit(1),
    ]);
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
      demoModeEnabled: false,
      aiAssistantEnabled: true,
    };
    const settings = {
      ...raw,
      logoUrl: resignStoredFileUrl(raw.logoUrl),
      bannerUrl: resignStoredFileUrl(raw.bannerUrl),
      adminSetupRequired,
    };
    return res.json(settings);
  } catch (err) {
    console.error('Failed to fetch public settings:', err);
    return res.status(500).json({ error: 'Gagal memuat pengaturan madrasah.' });
  }
});

// One-time initial Super Admin activation (permanently locked once an active admin exists)
authRouter.post('/auth/setup-admin', async (req, res) => {
  try {
    const { adminSetupRequired } = await checkAdminSetupStatus();
    if (!adminSetupRequired) {
      return res.status(403).json({
        error: 'Akun Super Admin sudah aktif. Pendaftaran admin awal telah dikunci permanen.',
      });
    }

    const fullName = String(req.body?.fullName || 'Administrator Madrasah').trim();
    const email = String(req.body?.email || 'admin@mafatihulhuda.sch.id')
      .trim()
      .toLowerCase();
    const password = String(req.body?.password || '');

    if (!fullName || !email || password.length < 8) {
      return res.status(400).json({
        error: 'Nama lengkap, email, dan kata sandi (minimal 8 karakter) wajib diisi.',
      });
    }

    const [adminRole] = await db.select().from(roles).where(eq(roles.name, 'admin')).limit(1);
    if (!adminRole) {
      return res.status(500).json({ error: 'Role admin belum tersedia di sistem.' });
    }

    const existingAdmin = (
      await db
        .select()
        .from(users)
        .where(and(eq(users.username, 'admin'), eq(users.roleId, adminRole.id)))
        .limit(1)
    )[0];

    let adminUserId: number;
    if (existingAdmin) {
      await db
        .update(users)
        .set({
          email,
          passwordHash: hashPassword(password),
          isActive: true,
          mustChangePassword: false,
          lastLoginAt: new Date(),
          updatedAt: new Date(),
        })
        .where(eq(users.id, existingAdmin.id));
      adminUserId = existingAdmin.id;

      const existingProfile = await db
        .select()
        .from(profiles)
        .where(eq(profiles.userId, adminUserId))
        .limit(1);
      if (existingProfile[0]) {
        await db.update(profiles).set({ fullName }).where(eq(profiles.userId, adminUserId));
      } else {
        await db.insert(profiles).values({
          userId: adminUserId,
          fullName,
          pseudonym: 'Admin_MH',
        });
      }
    } else {
      const [created] = await db
        .insert(users)
        .values({
          username: 'admin',
          email,
          passwordHash: hashPassword(password),
          roleId: adminRole.id,
          isActive: true,
          mustChangePassword: false,
          lastLoginAt: new Date(),
        })
        .returning();
      adminUserId = created.id;
      await db.insert(profiles).values({
        userId: adminUserId,
        fullName,
        pseudonym: 'Admin_MH',
      });
    }

    const ctx = await loadAuthUserById(adminUserId);
    if (!ctx) {
      return res.status(500).json({ error: 'Gagal memuat akun admin setelah aktivasi.' });
    }

    const token = signSessionToken({
      userId: ctx.id,
      role: ctx.role,
      username: ctx.username,
    });

    res.setHeader('Set-Cookie', buildSessionCookie(token, isSecureRequest(req)));

    await logActivity({
      userId: ctx.id,
      action: 'ACTIVATE_SUPER_ADMIN',
      entityType: 'user',
      entityId: ctx.id,
      details: 'Aktivasi akun Super Admin awal (admin) berhasil dilakukan.',
      ipAddress: req.ip || '',
    });

    return res.status(201).json({ token, user: ctx });
  } catch (err) {
    console.error('Setup admin error:', err);
    return res.status(500).json({ error: 'Gagal mengaktifkan akun Super Admin awal.' });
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

    await checkAdminSetupStatus();

    const lower = identifier.toLowerCase();

    // Check username or email first
    let foundUser = (
      await db
        .select()
        .from(users)
        .where(
          or(
            eq(users.username, identifier),
            eq(users.username, lower),
            eq(users.email, lower)
          )
        )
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
        foundUser = (
          await db.select().from(users).where(eq(users.id, studentRow.userId)).limit(1)
        )[0];
      }
    }

    let passwordMatches = false;
    if (foundUser) {
      passwordMatches = verifyPassword(password, foundUser.passwordHash);

      // Support owner-configured ADMIN_INITIAL_PASSWORD while initial password change is still pending
      const envInitialAdminPass = String(process.env.ADMIN_INITIAL_PASSWORD || '').trim();
      if (
        !passwordMatches &&
        foundUser.username === 'admin' &&
        foundUser.mustChangePassword &&
        envInitialAdminPass.length >= 8 &&
        timingSafeStringEqual(password, envInitialAdminPass)
      ) {
        passwordMatches = true;
      }
    }

    if (!foundUser || !passwordMatches) {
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

    res.setHeader('Set-Cookie', buildSessionCookie(token, isSecureRequest(req)));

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

// Exchange Firebase ID token for persistent HttpOnly session cookie
authRouter.post('/auth/firebase-session', async (req, res) => {
  try {
    const authHeader = req.headers.authorization;
    const bodyToken = String(req.body?.idToken || '').trim();
    const idToken =
      bodyToken || (authHeader?.startsWith('Bearer ') ? authHeader.slice('Bearer '.length).trim() : '');

    if (!idToken) {
      return res.status(400).json({ error: 'Token Firebase tidak ditemukan.' });
    }

    const decoded = await adminAuth.verifyIdToken(idToken);
    if (!decoded.email) {
      return res.status(401).json({ error: 'Akun Google tidak memiliki alamat email terverifikasi.' });
    }

    const ctx = await resolveFirebaseUser(decoded.uid, decoded.email, decoded.name);
    if (!ctx) {
      return res.status(403).json({
        error:
          'Akun Google Anda belum terdaftar oleh Admin Madrasah. Hubungi operator MA Mafatihul Huda.',
      });
    }

    const token = signSessionToken({
      userId: ctx.id,
      role: ctx.role,
      username: ctx.username,
    });

    res.setHeader('Set-Cookie', buildSessionCookie(token, isSecureRequest(req)));

    await logActivity({
      userId: ctx.id,
      action: 'LOGIN_GOOGLE',
      entityType: 'user',
      entityId: ctx.id,
      details: `${ctx.fullName} (${ctx.role}) masuk melalui Google Madrasah.`,
      ipAddress: req.ip || '',
    });

    return res.json({ token, user: ctx });
  } catch (err) {
    console.error('Firebase session exchange error:', err);
    return res.status(401).json({ error: 'Verifikasi akun Google gagal atau kedaluwarsa.' });
  }
});

// Logout and clear HttpOnly session cookie
authRouter.post('/auth/logout', (req, res) => {
  res.setHeader('Set-Cookie', buildClearSessionCookie(isSecureRequest(req)));
  return res.json({ message: 'Berhasil keluar dari platform.' });
});

// Check current cookie session gracefully without triggering browser 401 console errors
authRouter.get('/auth/session', async (req, res) => {
  try {
    const cookies = parseCookies(req.headers.cookie);
    const token = cookies[SESSION_COOKIE_NAME];
    if (!token || !token.startsWith('mh.')) {
      return res.json({ authenticated: false, user: null });
    }
    const payload = verifySessionToken(token);
    if (!payload) {
      return res.json({ authenticated: false, user: null });
    }
    const userCtx = await loadAuthUserById(payload.userId);
    if (!userCtx) {
      return res.json({ authenticated: false, user: null });
    }
    return res.json({ authenticated: true, user: userCtx });
  } catch (err) {
    console.error('Session check error:', err);
    return res.json({ authenticated: false, user: null });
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

// Change own password (also clears mandatory initial password change flag)
authRouter.post('/auth/change-password', requireAuth, async (req: AuthRequest, res) => {
  try {
    const oldPassword = String(req.body?.oldPassword || '');
    const newPassword = String(req.body?.newPassword || '');
    if (!oldPassword || newPassword.length < 8) {
      return res.status(400).json({
        error: 'Kata sandi lama wajib diisi dan kata sandi baru minimal 8 karakter.',
      });
    }
    if (oldPassword === newPassword) {
      return res.status(400).json({
        error: 'Kata sandi baru harus berbeda dari kata sandi sebelumnya.',
      });
    }

    const [userRow] = await db
      .select()
      .from(users)
      .where(eq(users.id, req.authUser!.id))
      .limit(1);

    if (!userRow) {
      return res.status(404).json({ error: 'Akun tidak ditemukan.' });
    }

    let oldMatches = verifyPassword(oldPassword, userRow.passwordHash);
    const envInitialAdminPass = String(process.env.ADMIN_INITIAL_PASSWORD || '').trim();
    if (
      !oldMatches &&
      userRow.username === 'admin' &&
      userRow.mustChangePassword &&
      envInitialAdminPass.length >= 8 &&
      timingSafeStringEqual(oldPassword, envInitialAdminPass)
    ) {
      oldMatches = true;
    }

    if (!oldMatches) {
      return res.status(400).json({ error: 'Kata sandi lama tidak cocok.' });
    }

    await db
      .update(users)
      .set({
        passwordHash: hashPassword(newPassword),
        mustChangePassword: false,
        updatedAt: new Date(),
      })
      .where(eq(users.id, userRow.id));

    await logActivity({
      userId: userRow.id,
      action: 'CHANGE_PASSWORD',
      entityType: 'user',
      entityId: userRow.id,
      details: 'Pengguna memperbarui kata sandi akun.',
    });

    const updatedUser = await loadAuthUserById(userRow.id);
    return res.json({ user: updatedUser, message: 'Kata sandi berhasil diperbarui.' });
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
